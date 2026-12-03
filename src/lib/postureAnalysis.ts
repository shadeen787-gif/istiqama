import { landmarkOk, type PoseLandmark } from "./poseTypes";
import { angleDeg, median, wrap180 } from "./exerciseCheckers";
import { PROBLEMS, type PostureProblem } from "./postureProblems";

/**
 * تحليل وضعية الجلوس من نقاط MediaPipe (منطق نقي قابل للاختبار بدون كاميرا).
 *
 * مهم: هذه قواعد هندسية تقريبية من كاميرا أمامية، وليست نموذج تصنيف مدرَّب ولا تشخيصًا طبيًا.
 * النقاط المستخدمة: الأذنان (7، 8) والكتفان (11، 12).
 */

export type PostureLevel = "good" | "warning" | "danger";

export interface PostureMetrics {
  /** (ارتفاع الكتفين − ارتفاع الأذنين) ÷ عرض الكتفين */
  earShoulderRatio: number;
  /** (y الكتف الأيسر − y الأيمن) ÷ عرض الكتفين. 0 = الكتفان بنفس المستوى */
  shoulderTilt: number;
  /** المسافة بين الأذنين (إحداثيات الصورة 0..1) */
  earDist: number;
  /** المسافة بين الكتفين */
  shoulderWidth: number;
  /** زاوية خط الأذنين ناقص زاوية خط الكتفين بالدرجات. 0 = الرأس معتدل فوق الكتفين */
  neckTiltDeg: number;
}

export const POSTURE_THRESHOLDS = {
  /** تغيّر لوغاريتمي في (مسافة الأذنين ÷ عرض الكتفين): 0.12 ≈ 13% */
  forwardHead: 0.12,
  roundedShoulders: 0.12,
  /** نقص نسبي في (أذن↔كتف) عن وضع المعايرة */
  slouch: 0.16,
  /** ميل الكتفين نسبة إلى عرضهما (0.12 ≈ 7 درجات) */
  unevenShoulders: 0.12,
  /** ميل الرقبة بالدرجات */
  neckTiltDeg: 10,
  /** الأحمر الشديد = ضعف حد الأصفر */
  severeMultiple: 2,
  /** نعتبره تعافيًا عندما تنزل أعلى درجة تحت هذه النسبة من حد الأصفر */
  recoverFraction: 0.7,
  /** أقصى انقطاع/ارتداد مسموح قبل ما نعتبر الانحراف انتهى */
  graceMs: 2500,
  /** عدد القراءات للتنعيم بالوسيط */
  smoothing: 5,
  /** أقصى ميل طبيعي (ميل الكاميرا/عدم التماثل الطبيعي) نقبله من وضع المعايرة */
  tiltReferenceMax: 0.06,
  neckTiltReferenceMax: 5,
} as const;

const T = POSTURE_THRESHOLDS;

export function computeMetrics(lm: PoseLandmark[] | null | undefined): PostureMetrics | null {
  if (!lm) return null;
  const lSh = lm[11];
  const rSh = lm[12];
  const lEar = lm[7];
  const rEar = lm[8];
  if (!landmarkOk(lSh) || !landmarkOk(rSh) || !landmarkOk(lEar) || !landmarkOk(rEar)) return null;

  const shoulderWidth = Math.hypot(lSh.x - rSh.x, lSh.y - rSh.y);
  const earDist = Math.hypot(lEar.x - rEar.x, lEar.y - rEar.y);
  if (shoulderWidth < 0.02 || earDist < 0.005) return null; // نقاط متلاصقة = قراءة غير موثوقة

  const shoulderMidY = (lSh.y + rSh.y) / 2;
  const earMidY = (lEar.y + rEar.y) / 2;
  return {
    earShoulderRatio: (shoulderMidY - earMidY) / shoulderWidth,
    shoulderTilt: (lSh.y - rSh.y) / shoulderWidth,
    earDist,
    shoulderWidth,
    neckTiltDeg: wrap180(angleDeg(rEar, lEar) - angleDeg(rSh, lSh)),
  };
}

/** وضع الجلوس المرجعي الذي تُقارن به القراءات (يُحسب في أول ثوانٍ من الجلسة). */
export interface Baseline {
  earShoulderRatio: number;
  earDist: number;
  shoulderWidth: number;
  shoulderTilt: number;
  neckTiltDeg: number;
}

export function makeBaseline(samples: PostureMetrics[]): Baseline | null {
  if (samples.length < 5) return null;
  const med = (f: (m: PostureMetrics) => number) => median(samples.map(f));
  const b: Baseline = {
    earShoulderRatio: med((m) => m.earShoulderRatio),
    earDist: med((m) => m.earDist),
    shoulderWidth: med((m) => m.shoulderWidth),
    shoulderTilt: med((m) => m.shoulderTilt),
    neckTiltDeg: med((m) => m.neckTiltDeg),
  };
  // نسبة أذن↔كتف لازم تكون موجبة (الأذن فوق الكتف) وإلا المعايرة غير سليمة
  if (!(b.earShoulderRatio > 0.05) || !(b.earDist > 0) || !(b.shoulderWidth > 0)) return null;
  return b;
}

export type Scores = Record<PostureProblem, number>;

function zeroScores(): Scores {
  return { forward_head: 0, neck_tilt: 0, rounded_shoulders: 0, uneven_shoulders: 0, back_slouch: 0 };
}

const clamp = (v: number, lim: number) => Math.min(Math.max(v, -lim), lim);

/**
 * درجة كل مشكلة = الانحراف ÷ حد الأصفر.
 *   ≥ 1  يعني تجاوز حد الأصفر، و≥ 2 يعني انحراف شديد.
 *
 * - تقدّم الرأس / تقدّم الكتفين: كلاهما يرفع نسبة (مسافة الأذنين ÷ عرض الكتفين).
 *   نفرّق بينهما بمن تغيّر أكثر عن وضع المعايرة: الأذنان اتسعتا (الرأس اقترب من الكاميرا) أم الكتفان ضاقا.
 * - انحناء الظهر: نقص ارتفاع الأذنين عن الكتفين دون اقتراب الرأس.
 * - عدم تساوي الكتفين وميل الرقبة: ميل مطلق (المرجع صفر، مع قبول ميل طبيعي صغير من المعايرة).
 */
export function scoreMetrics(m: PostureMetrics, b: Baseline, scoreFactor = 1): Scores {
  const s = zeroScores();
  const a = Math.log(m.earDist / b.earDist); // تغيّر اتساع الأذنين
  const sh = Math.log(m.shoulderWidth / b.shoulderWidth); // تغيّر اتساع الكتفين
  const inc = Math.max(0, a - sh);
  const headDominated = Math.abs(a) >= Math.abs(sh);
  if (headDominated) s.forward_head = inc / (T.forwardHead * scoreFactor);
  else s.rounded_shoulders = inc / (T.roundedShoulders * scoreFactor);

  const drop = Math.max(0, (b.earShoulderRatio - m.earShoulderRatio) / b.earShoulderRatio);
  s.back_slouch = drop / (T.slouch * scoreFactor);

  const tiltRef = clamp(b.shoulderTilt, T.tiltReferenceMax);
  s.uneven_shoulders = Math.abs(m.shoulderTilt - tiltRef) / (T.unevenShoulders * scoreFactor);

  const neckRef = clamp(b.neckTiltDeg, T.neckTiltReferenceMax);
  s.neck_tilt = Math.abs(m.neckTiltDeg - neckRef) / (T.neckTiltDeg * scoreFactor);
  return s;
}

export function topProblem(scores: Scores): { problem: PostureProblem; score: number } {
  let best: PostureProblem = PROBLEMS[0];
  for (const p of PROBLEMS) if (scores[p] > scores[best]) best = p;
  return { problem: best, score: scores[best] };
}

// ------------------------------------------------------------------ آلة الحالات

export interface MachineOptions {
  /** مدة الانحراف المتواصل قبل الأصفر (من قواعد الأدمن × حساسية المستخدم) */
  warningMs: number;
  /** مدة الانحراف المتواصل قبل الأحمر */
  dangerMs: number;
  /** مدة الاستقامة المتواصلة قبل العودة للأخضر */
  recoverMs: number;
  /** عامل حساسية الحدود (أقل = أكثر حساسية) */
  scoreFactor: number;
}

export interface MachineOutput {
  state: PostureLevel;
  problem: PostureProblem | null;
  stateChanged: boolean;
  problemChanged: boolean;
  /** أعلى درجة بعد التنعيم (≥1 تعني تجاوز حد الأصفر). null لو ما فيه قراءة بعد */
  maxScore: number | null;
}

/**
 * أخضر ← أصفر ← أحمر حسب (حجم الانحراف × مدة بقائه):
 *  - أصفر: الانحراف فوق حد الأصفر متواصلًا مدة warningMs.
 *  - أحمر: الانحراف متواصل مدة dangerMs، أو انحراف شديد (ضعف الحد) مدة max(warningMs, dangerMs/2).
 *  - أخضر: تحت 70% من الحد متواصلًا مدة recoverMs.
 * ارتداد القراءة تحت الحد (ضجيج الكشف) أو اختفاء الجسم أقل من graceMs لا يقطع العدّاد.
 * القراءات تُنعَّم بالوسيط حتى لا يكفي إطار واحد شاذ.
 */
export class PostureMachine {
  private readonly baseline: Baseline;
  private readonly opts: MachineOptions;
  private state: PostureLevel = "good";
  private problem: PostureProblem | null = null;
  private buf: PostureMetrics[] = [];
  private acc: Scores = zeroScores();
  private warnSince: number | null = null;
  private warnLast = 0;
  private severeSince: number | null = null;
  private severeLast = 0;
  private recoverSince: number | null = null;
  private lastScore: number | null = null;

  constructor(baseline: Baseline, opts: MachineOptions) {
    this.baseline = baseline;
    this.opts = opts;
  }

  get current(): PostureLevel {
    return this.state;
  }

  /** نرجع للأخضر ونصفّر العدّادات (مثل «تجاهل الآن»). */
  reset(): void {
    this.state = "good";
    this.problem = null;
    this.buf = [];
    this.acc = zeroScores();
    this.warnSince = this.severeSince = this.recoverSince = null;
    this.lastScore = null;
  }

  private smooth(m: PostureMetrics): PostureMetrics {
    this.buf.push(m);
    if (this.buf.length > T.smoothing) this.buf.shift();
    const med = (f: (x: PostureMetrics) => number) => median(this.buf.map(f));
    return {
      earShoulderRatio: med((x) => x.earShoulderRatio),
      shoulderTilt: med((x) => x.shoulderTilt),
      earDist: med((x) => x.earDist),
      shoulderWidth: med((x) => x.shoulderWidth),
      neckTiltDeg: med((x) => x.neckTiltDeg),
    };
  }

  update(raw: PostureMetrics | null, now: number): MachineOutput {
    const prevState = this.state;
    const prevProblem = this.problem;

    if (raw) {
      const scores = scoreMetrics(this.smooth(raw), this.baseline, this.opts.scoreFactor);
      for (const p of PROBLEMS) this.acc[p] = this.acc[p] * 0.85 + scores[p] * 0.15;
      const { score } = topProblem(scores);
      this.lastScore = score;

      // عدّاد الانحراف (≥ حد الأصفر) — يتحمل ارتداد أقل من graceMs
      if (score >= 1) {
        if (this.warnSince != null && now - this.warnLast > T.graceMs) this.warnSince = null; // انقطع طويلًا: عدّ جديد
        this.warnLast = now;
        this.warnSince ??= now;
      } else if (this.warnSince != null && now - this.warnLast > T.graceMs) {
        this.warnSince = null;
      }
      // عدّاد الانحراف الشديد
      if (score >= T.severeMultiple) {
        if (this.severeSince != null && now - this.severeLast > T.graceMs) this.severeSince = null;
        this.severeLast = now;
        this.severeSince ??= now;
      } else if (this.severeSince != null && now - this.severeLast > T.graceMs) {
        this.severeSince = null;
      }
      // عدّاد التعافي (صارم: لازم تحت الحد باستمرار)
      if (score < T.recoverFraction) this.recoverSince ??= now;
      else this.recoverSince = null;
    } else {
      // الجسم غير ظاهر: ما نحسب تعافيًا، والانحراف ينتهي لو طال الغياب (يُفحص بالقراءة التالية)
      this.recoverSince = null;
    }

    const warnHeld = this.warnSince != null && now - this.warnSince >= this.opts.warningMs;
    const dangerHeld =
      (this.warnSince != null && now - this.warnSince >= this.opts.dangerMs) ||
      (this.severeSince != null && now - this.severeSince >= Math.max(this.opts.warningMs, this.opts.dangerMs / 2));
    // لو الغياب طال فالعدّادات القديمة ما تحسب
    const stale = (last: number) => now - last > T.graceMs;
    const warnOk = warnHeld && !stale(this.warnLast);
    const dangerOk = dangerHeld && !stale(this.warnLast);

    let next: PostureLevel = this.state;
    if (dangerOk) next = "danger";
    else if (warnOk) next = "warning";
    else if (this.state !== "good" && this.recoverSince != null && now - this.recoverSince >= this.opts.recoverMs) {
      next = "good";
    }

    if (next === "good" && this.state !== "good") {
      this.warnSince = this.severeSince = null;
      this.acc = zeroScores();
    }
    this.state = next;

    if (next === "good") this.problem = null;
    else this.problem = topProblem(this.acc).problem;

    return {
      state: this.state,
      problem: this.problem,
      stateChanged: this.state !== prevState,
      problemChanged: this.problem !== prevProblem,
      maxScore: this.lastScore,
    };
  }
}
