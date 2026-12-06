import { VISIBILITY_MIN, type PoseLandmark } from "./poseTypes";

import { lazyTr, tr } from "../i18n";
import { createValidatorChecker, hasValidator } from "./exerciseEngine/validatorChecker";
/**
 * مدقّقات التمارين — قواعد هندسية بسيطة على نقاط الجسم التي يستخرجها MediaPipe PoseLandmarker.
 *
 * مهم: لا يوجد هنا أي نموذج ذكاء اصطناعي لتصنيف الحركات. الذكاء الاصطناعي الوحيد هو نموذج
 * تحديد المفاصل (PoseLandmarker). أما الحكم «صح / عدّل» فهو حساب زوايا ومسافات ومقارنتها
 * بحدود (thresholds) مكتوبة أدناه، مع آلة حالات (state machine) لعدّ التكرارات.
 * الحدود تقديرية (heuristics) وتحتاج معايرة بالتجربة العملية، وليست قيمًا طبية مثبتة.
 *
 * الملف كله دوال نقية بدون أي اعتماد على المتصفح أو المكتبات، فيمكن اختباره بنقاط مصطنعة.
 *
 * فهارس نقاط MediaPipe Pose المستخدمة: 0 الأنف · 7 الأذن اليسرى · 8 الأذن اليمنى ·
 * 11 الكتف الأيسر · 12 الكتف الأيمن · 15 الرسغ الأيسر · 16 الرسغ الأيمن
 * (يسار/يمين = جهة الشخص نفسه، والصورة قبل القلب المرآتي).
 */

export type Landmarks = (PoseLandmark | undefined)[];

export type CoachStatus = "calibrating" | "hidden" | "adjust" | "good" | "idle" | "done";

export interface CoachFrame {
  status: CoachStatus;
  /** رسالة التوجيه المباشر بالعربي */
  message: string;
  /** عدد التكرارات الصحيحة حتى الآن */
  reps: number;
  /** true في الإطار الذي اكتمل فيه تكرار جديد (مرة واحدة لكل تكرار) */
  repCounted: boolean;
  /** تقدّم التكرار الحالي 0..1 (معايرة / ثبات / دوران) */
  progress: number;
}

export interface ExerciseChecker {
  update(lm: Landmarks | null, nowMs: number): CoachFrame;
  /** يعيد المعايرة والعدّاد من الصفر */
  reset(): void;
}

/** الحدود التقديرية — معرّفة في مكان واحد لتسهل معايرتها وتوثيقها. */
export const THRESHOLDS = {
  calibrationMs: 1200,
  calibrationMinSamples: 6,
  /** أقصى انقطاع في الشرط أثناء الثبات قبل اعتبار الثبات مكسورًا */
  holdGraceMs: 300,
  /** المدة اللازمة للعودة للوضع الطبيعي قبل السماح بتكرار جديد */
  relaxMs: 300,
  neckSide: { reachDeg: 20, relaxDeg: 8, shoulderDriftDeg: 8, holdMs: 2000 },
  chinTuck: { reach: 0.12, relax: 0.04, maxFrontalRatio: 1.6, holdMs: 1000 },
  shoulderRolls: { scale: 0.05, minRadius: 1, loopDeg: 330, maxStepDeg: 120, stuckMs: 3000, smoothing: 0.5 },
  microCirc: { holdMs: 2000, headTopFactor: 0.8 },
  scapular: { reach: 0.1, relax: 0.04, shrug: 0.06, holdMs: 1200 },
  thoracic: { reach: 0.09, relax: 0.03, slouch: 0.06, holdMs: 1500 },
  /** أقصى التفاف للرأس (نسبة إلى المسافة بين الأذنين) قبل ما تصير القياسات غير موثوقة */
  yaw: { maxChange: 0.35 },
  /** أقصى تذبذب مسموح أثناء المعايرة (من 10% إلى 90% من القراءات) — وإلا نطلب الثبات ونعيد المعايرة */
  calibrationSpread: { tiltDeg: 4, ratio: 0.05, yaw: 0.15 },
  catCow: { cat: 0.12, cow: 0.08, relax: 0.04, holdMs: 800 },
  legs: { heel: 0.15, toe: 0.12, relax: 0.05, holdMs: 800 },
} as const;

const NOSE = 0;
const L_EAR = 7;
const R_EAR = 8;
const L_SH = 11;
const R_SH = 12;
const L_WR = 15;
const R_WR = 16;

// ------------------------------------------------------------------ دوال هندسية

function seen(p: PoseLandmark | undefined, minVis = VISIBILITY_MIN): p is PoseLandmark {
  if (!p) return false;
  if ((p.visibility ?? 1) < minVis) return false;
  return p.x > -0.03 && p.x < 1.03 && p.y > -0.03 && p.y < 1.03;
}

function dist(a: PoseLandmark, b: PoseLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** زاوية المتجه a→b بالدرجات (محور y للأسفل في الصورة). */
export function angleDeg(a: PoseLandmark, b: PoseLandmark): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

export function wrap180(d: number): number {
  let x = d;
  while (x > 180) x -= 360;
  while (x <= -180) x += 360;
  return x;
}

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** تذبذب القراءات: الفرق بين المئين 90 و10 (يتجاهل القراءات الشاذة). */
export function spread(values: number[]): number {
  if (values.length < 2) return 0;
  const v = [...values].sort((a, b) => a - b);
  const at = (q: number) => v[Math.min(v.length - 1, Math.max(0, Math.round(q * (v.length - 1))))];
  return at(0.9) - at(0.1);
}

// ------------------------------------------------------------------ رسائل مشتركة

const MSG = lazyTr({
  noBody: "ما أشوفك. اجلس أمام الكاميرا وخلّ رأسك وكتفيك داخل الإطار.",
  poor: "الرؤية ضعيفة. زد الإضاءة أو ابعد عن الكاميرا قليلًا.",
  noHead: "ما أشوف وجهك. ارفع الكاميرا أو عدّل جلستك ليظهر رأسك.",
  noShoulders: "ما أشوف كتفينك. ابعد عن الكاميرا قليلًا حتى يظهرا كاملين.",
  calibrating: "ثبّت وضعك باستقامة لحظة… نعاير وضعك الطبيعي.",
  done: "أحسنت! أكملت كل التكرارات.",
} as const);

function missingMessage(lm: Landmarks, required: number[]): string | null {
  const vis = required.map((i) => lm[i]?.visibility ?? (lm[i] ? 1 : 0));
  const allSeen = required.every((i) => seen(lm[i]));
  if (allSeen) return null;
  // رؤية ضعيفة (أكبر من ربع) لكن أقل من الحد → إضاءة/مسافة، وإلا فالجزء غير ظاهر أصلًا
  if (Math.min(...vis) >= 0.25) return MSG.poor;
  const lost = required.filter((i) => !seen(lm[i]));
  if (lost.some((i) => i === L_EAR || i === R_EAR || i === NOSE)) return MSG.noHead;
  if (lost.some((i) => i === L_SH || i === R_SH)) return MSG.noShoulders;
  return MSG.noBody;
}

// ------------------------------------------------------------------ محرّك التكرارات بالثبات

interface EvalResult {
  /** الحركة المطلوبة وصلت للحد */
  reached: boolean;
  /** رجع المستخدم للوضع الطبيعي */
  relaxed: boolean;
  /** خطأ واضح يُصحَّح (يمنع العدّ) */
  problem?: string;
  /** توجيه عام عندما لا يوجد خطأ */
  hint: string;
  /** وسم يُحفظ عند العدّ (مثل الجهة) لاستخدامه في التوجيه التالي */
  tag?: string;
}

interface HoldConfig<M extends object, B extends object> {
  holdMs: number;
  /** النقاط المطلوب ظهورها حتى نحكم */
  required(lm: Landmarks): number[];
  /** قياسات الإطار الحالي، أو شرط مسبق غير محقق (مثل زاوية الكاميرا) */
  measure(lm: Landmarks): M | { problem: string };
  baseline(samples: M[]): B;
  /** هل قراءات المعايرة ثابتة بما يكفي؟ (وإلا نعيد المعايرة بدل ما نعتمد على وضع متحرك) */
  stable?(samples: M[]): boolean;
  /** رسالة خاصة بدل الرسالة العامة لما النقاط المطلوبة غير ظاهرة */
  missingHint?: string;
  evaluate(m: M, base: B, ctx: { lastTag: string | null }): EvalResult;
  holdMessage: string;
}

type Phase = "calibrating" | "ready" | "holding" | "return" | "done";

function createHoldChecker<M extends object, B extends object>(cfg: HoldConfig<M, B>, target: number): ExerciseChecker {
  const T = THRESHOLDS;
  let phase: Phase = "calibrating";
  let samples: M[] = [];
  let calStart: number | null = null;
  let base: B | null = null;
  let holdStart = 0;
  let lastReached = 0;
  let relaxedSince: number | null = null;
  let hiddenSince: number | null = null;
  let reps = 0;
  let lastTag: string | null = null;
  let pendingTag: string | undefined;

  const frame = (status: CoachStatus, message: string, progress = 0, repCounted = false): CoachFrame => ({
    status,
    message,
    reps,
    repCounted,
    progress: Math.min(1, Math.max(0, progress)),
  });

  function reset() {
    phase = "calibrating";
    samples = [];
    calStart = null;
    base = null;
    relaxedSince = null;
    hiddenSince = null;
    lastTag = null;
    pendingTag = undefined;
    reps = 0;
  }

  function breakHold() {
    if (phase === "holding") phase = "ready";
  }

  function update(lm: Landmarks | null, now: number): CoachFrame {
    if (phase === "done") return frame("done", MSG.done, 1);

    // 1) لا يوجد جسم
    if (!lm) {
      hiddenSince ??= now;
      breakHold();
      if (phase === "calibrating" && now - hiddenSince > 1500) {
        samples = [];
        calStart = null;
      }
      return frame("hidden", MSG.noBody);
    }

    // 2) نقاط مطلوبة غير ظاهرة / ضعيفة
    const miss = missingMessage(lm, cfg.required(lm));
    if (miss) {
      hiddenSince ??= now;
      breakHold();
      if (phase === "calibrating" && now - hiddenSince > 1500) {
        samples = [];
        calStart = null;
      }
      return frame("hidden", cfg.missingHint ?? miss);
    }
    hiddenSince = null;

    // 3) القياس (وقد يرجع شرطًا مسبقًا غير محقق)
    const m = cfg.measure(lm);
    if ("problem" in m) {
      breakHold();
      return frame("adjust", m.problem);
    }

    // 4) المعايرة
    if (phase === "calibrating") {
      calStart ??= now;
      samples.push(m);
      const progress = (now - calStart) / T.calibrationMs;
      if (progress >= 1 && samples.length >= T.calibrationMinSamples) {
        if (cfg.stable && !cfg.stable(samples)) {
          // كنت تتحرك أثناء المعايرة: وضعك «الطبيعي» غير صالح مرجعًا، نعيدها
          samples = [];
          calStart = null;
          return frame("calibrating", tr("ثبّت وضعك بدون حركة لحظة حتى نعاير."), 0);
        }
        base = cfg.baseline(samples);
        phase = "ready";
        return frame("idle", tr("جاهز! ابدأ التمرين."));
      }
      return frame("calibrating", MSG.calibrating, progress);
    }
    if (!base) return frame("calibrating", MSG.calibrating);

    const ev = cfg.evaluate(m, base as B, { lastTag });

    if (phase === "ready") {
      if (ev.problem) return frame("adjust", ev.problem);
      if (ev.reached) {
        phase = "holding";
        holdStart = now;
        lastReached = now;
        pendingTag = ev.tag;
        return frame("good", cfg.holdMessage, 0);
      }
      return frame("idle", ev.hint);
    }

    if (phase === "holding") {
      if (ev.problem) {
        phase = "ready";
        return frame("adjust", ev.problem);
      }
      if (ev.reached) {
        lastReached = now;
        pendingTag = ev.tag ?? pendingTag;
        const progress = (now - holdStart) / cfg.holdMs;
        if (progress >= 1) {
          reps += 1;
          lastTag = pendingTag ?? null;
          relaxedSince = null;
          if (reps >= target) {
            phase = "done";
            return frame("done", MSG.done, 1, true);
          }
          phase = "return";
          return frame("good", tr("صح! ارجع لوضعك الطبيعي."), 1, true);
        }
        return frame("good", cfg.holdMessage, progress);
      }
      if (now - lastReached > T.holdGraceMs) {
        phase = "ready";
        return frame("adjust", tr("ثبّت وضعك أكثر لين يكتمل التكرار."));
      }
      return frame("good", cfg.holdMessage, (now - holdStart) / cfg.holdMs);
    }

    // phase === "return": لا تكرار جديد قبل العودة للوضع الطبيعي (يمنع عدّ الحركة الواحدة مرتين)
    if (ev.relaxed) {
      relaxedSince ??= now;
      if (now - relaxedSince >= T.relaxMs) {
        phase = "ready";
        relaxedSince = null;
        return frame("idle", ev.hint);
      }
    } else {
      relaxedSince = null;
    }
    return frame("good", tr("صح! ارجع لوضعك الطبيعي."), 1);
  }

  return { update, reset };
}

// ------------------------------------------------------------------ 1) تمديد الرقبة الجانبي

interface NeckM {
  tilt: number;
  shoulderAngle: number;
}

function neckSideStretch(target: number): ExerciseChecker {
  const C = THRESHOLDS.neckSide;
  return createHoldChecker<NeckM, NeckM>(
    {
      holdMs: C.holdMs,
      required: () => [L_EAR, R_EAR, L_SH, R_SH],
      measure: (lm) => {
        const lEar = lm[L_EAR] as PoseLandmark;
        const rEar = lm[R_EAR] as PoseLandmark;
        const lSh = lm[L_SH] as PoseLandmark;
        const rSh = lm[R_SH] as PoseLandmark;
        // الاتجاه من اليمين إلى اليسار (في الصورة x يزيد) فتكون الزاوية قريبة من الصفر وقت الاستقامة
        const head = angleDeg(rEar, lEar);
        const shoulders = angleDeg(rSh, lSh);
        return { tilt: wrap180(head - shoulders), shoulderAngle: shoulders };
      },
      baseline: (s) => ({ tilt: median(s.map((x) => x.tilt)), shoulderAngle: median(s.map((x) => x.shoulderAngle)) }),
      stable: (s) =>
        spread(s.map((x) => x.tilt)) <= THRESHOLDS.calibrationSpread.tiltDeg &&
        spread(s.map((x) => x.shoulderAngle)) <= THRESHOLDS.calibrationSpread.tiltDeg,
      evaluate: (m, b, ctx) => {
        const delta = wrap180(m.tilt - b.tilt); // سالب = ميل نحو الكتف الأيمن، موجب = نحو الأيسر
        const side = delta < 0 ? "right" : "left";
        const sideName = side === "right" ? tr("الأيمن") : tr("الأيسر");
        const next = ctx.lastTag === "right" ? "left" : "right";
        const nextName = next === "right" ? tr("الأيمن") : tr("الأيسر");
        const drift = Math.abs(wrap180(m.shoulderAngle - b.shoulderAngle));
        const hint = tr("مِل راسك بهدوء نحو كتفك {side}.", { side: nextName });
        const relaxed = Math.abs(delta) <= C.relaxDeg;
        if (drift > C.shoulderDriftDeg && Math.abs(delta) > C.relaxDeg) {
          return { reached: false, relaxed, problem: tr("ثبّت كتفيك مستقيمين، حرّك رأسك بس."), hint };
        }
        if (Math.abs(delta) >= C.reachDeg) return { reached: true, relaxed: false, hint, tag: side };
        if (Math.abs(delta) > C.relaxDeg) {
          return { reached: false, relaxed: false, hint: tr("زد الميلان شوي نحو كتفك {side}.", { side: sideName }) };
        }
        return { reached: false, relaxed, hint };
      },
      holdMessage: tr("صح! ثبّت الميلان…"),
    },
    target,
  );
}

// ------------------------------------------------------------------ 2) سحب الذقن (يحتاج عرضًا جانبيًا)

interface ChinM {
  offset: number;
}

/** الجهة الأوضح للكاميرا: (أذن، كتف) */
function nearSide(lm: Landmarks): { ear: number; sh: number } {
  const l = (lm[L_EAR]?.visibility ?? 0) + (lm[L_SH]?.visibility ?? 0);
  const r = (lm[R_EAR]?.visibility ?? 0) + (lm[R_SH]?.visibility ?? 0);
  return l >= r ? { ear: L_EAR, sh: L_SH } : { ear: R_EAR, sh: R_SH };
}

function chinTuck(target: number): ExerciseChecker {
  const C = THRESHOLDS.chinTuck;
  return createHoldChecker<ChinM, ChinM>(
    {
      holdMs: C.holdMs,
      required: (lm) => {
        const s = nearSide(lm);
        return [NOSE, s.ear, s.sh];
      },
      measure: (lm) => {
        const s = nearSide(lm);
        const nose = lm[NOSE] as PoseLandmark;
        const ear = lm[s.ear] as PoseLandmark;
        const sh = lm[s.sh] as PoseLandmark;
        const neck = Math.abs(sh.y - ear.y);
        if (neck < 0.02) return { problem: tr("ما أقدر أقيس رقبتك. ارجع للخلف شوي وخلّ كتفك وأذنك ظاهرين.") };
        // لو الكتفين ظاهرين وعريضين فالشخص مواجه الكاميرا: الإزاحة الأفقية ما تُقاس من الأمام
        const otherSh = lm[s.sh === L_SH ? R_SH : L_SH];
        if (seen(otherSh) && dist(sh, otherSh as PoseLandmark) / neck > C.maxFrontalRatio) {
          return { problem: tr("لهذا التمرين ادر بجسمك للجانب بحيث تصوّرك الكاميرا من الجانب (الكاميرا الأمامية ما تقيس سحب الذقن).") };
        }
        const dir = Math.sign(nose.x - ear.x) || 1; // اتجاه نظر الشخص في الصورة
        return { offset: (dir * (ear.x - sh.x)) / neck };
      },
      baseline: (s) => ({ offset: median(s.map((x) => x.offset)) }),
      stable: (s) => spread(s.map((x) => x.offset)) <= THRESHOLDS.calibrationSpread.ratio,
      evaluate: (m, b) => {
        const pulled = b.offset - m.offset; // كم رجعت الأذن للخلف نسبة إلى الكتف
        const hint = tr("ارجع رأسك للخلف أفقيًا، كأنك تسوي ذقنًا مزدوجًا، بدون ما تنزّل راسك.");
        if (pulled >= C.reach) return { reached: true, relaxed: false, hint };
        if (pulled > C.relax) return { reached: false, relaxed: false, hint: tr("زد سحب الرأس للخلف شوي.") };
        return { reached: false, relaxed: pulled <= C.relax, hint };
      },
      holdMessage: tr("صح! ثبّت رأسك للخلف…"),
    },
    target,
  );
}

// ------------------------------------------------------------------ 3) رفع اليدين فوق الرأس (تنشيط الدورة)

interface ArmsM {
  headTopY: number;
  earY: number;
  lWrist: PoseLandmark | undefined;
  rWrist: PoseLandmark | undefined;
}

function microCirculation(target: number): ExerciseChecker {
  const C = THRESHOLDS.microCirc;
  const wristOk = (w: PoseLandmark | undefined) => !!w && (w.visibility ?? 1) >= VISIBILITY_MIN && w.y > -0.2 && w.y < 1.05;
  return createHoldChecker<ArmsM, object>(
    {
      holdMs: C.holdMs,
      required: () => [L_EAR, R_EAR, L_SH, R_SH],
      measure: (lm) => {
        const lEar = lm[L_EAR] as PoseLandmark;
        const rEar = lm[R_EAR] as PoseLandmark;
        const lSh = lm[L_SH] as PoseLandmark;
        const rSh = lm[R_SH] as PoseLandmark;
        const earY = (lEar.y + rEar.y) / 2;
        const shY = (lSh.y + rSh.y) / 2;
        const headTopY = earY - C.headTopFactor * Math.max(0, shY - earY);
        return { headTopY, earY, lWrist: lm[L_WR], rWrist: lm[R_WR] };
      },
      baseline: () => ({}),
      evaluate: (m) => {
        const hint = tr("ارفع ذراعيك لفوق راسك وشبّك يديك، وخلّ يديك ظاهرة في الكاميرا.");
        const lUp = wristOk(m.lWrist) && (m.lWrist as PoseLandmark).y < m.headTopY;
        const rUp = wristOk(m.rWrist) && (m.rWrist as PoseLandmark).y < m.headTopY;
        const below = (w: PoseLandmark | undefined) => !wristOk(w) || (w as PoseLandmark).y > m.earY;
        const relaxed = below(m.lWrist) && below(m.rWrist);
        if (lUp && rUp) return { reached: true, relaxed: false, hint };
        if (lUp !== rUp) return { reached: false, relaxed: false, hint: tr("ارفع ذراعك الثانية فوق راسك.") };
        return { reached: false, relaxed, hint };
      },
      holdMessage: tr("صح! ثبّت يديك فوق راسك…"),
    },
    target,
  );
}

// ------------------------------------------------------------------ 4) ضم لوحي الكتف (تغيّر عرض الكتفين)

interface ShoulderM {
  /** عرض الكتفين نسبة إلى المسافة بين الأذنين (يلغي أثر الاقتراب/الابتعاد عن الكاميرا) */
  widthRatio: number;
  /** طول الرقبة (كتف↔أذن) نسبة إلى المسافة بين الأذنين */
  neckRatio: number;
  /** التفاف الرأس: إزاحة الأنف عن منتصف الأذنين ÷ المسافة بين الأذنين (0 = يواجه الكاميرا) */
  yaw: number;
}

function shoulderMeasure(lm: Landmarks): ShoulderM | { problem: string } {
  const lEar = lm[L_EAR] as PoseLandmark;
  const rEar = lm[R_EAR] as PoseLandmark;
  const lSh = lm[L_SH] as PoseLandmark;
  const rSh = lm[R_SH] as PoseLandmark;
  const nose = lm[NOSE] as PoseLandmark;
  const ears = dist(lEar, rEar);
  if (ears < 0.02) return { problem: tr("ما أقدر أقيس وضعك. واجه الكاميرا وخلّ أذنيك ظاهرتين.") };
  const shY = (lSh.y + rSh.y) / 2;
  const earY = (lEar.y + rEar.y) / 2;
  const yaw = (nose.x - (lEar.x + rEar.x) / 2) / ears;
  return { widthRatio: dist(lSh, rSh) / ears, neckRatio: (shY - earY) / ears, yaw };
}

const shoulderBaseline = (s: ShoulderM[]): ShoulderM => ({
  widthRatio: median(s.map((x) => x.widthRatio)),
  neckRatio: median(s.map((x) => x.neckRatio)),
  yaw: median(s.map((x) => x.yaw)),
});

const shoulderStable = (s: ShoulderM[]): boolean => {
  const C = THRESHOLDS.calibrationSpread;
  const w = median(s.map((x) => x.widthRatio));
  const n = median(s.map((x) => x.neckRatio));
  return (
    spread(s.map((x) => x.widthRatio)) <= C.ratio * Math.max(w, 1) &&
    spread(s.map((x) => x.neckRatio)) <= C.ratio * Math.max(n, 0.5) &&
    spread(s.map((x) => x.yaw)) <= C.yaw
  );
};

/** لو لفّ رأسه يمين أو يسار فنسبة الأذنين تتغير ويصير الحكم خاطئًا؛ نطلب مواجهة الكاميرا. */
const YAW_PROBLEM = "وجّه وجهك للكاميرا وما تلف راسك، حتى أقدر أقيس حركتك.";
const turned = (m: ShoulderM, b: ShoulderM) => Math.abs(m.yaw - b.yaw) > THRESHOLDS.yaw.maxChange;

function scapularRetraction(target: number): ExerciseChecker {
  const C = THRESHOLDS.scapular;
  return createHoldChecker<ShoulderM, ShoulderM>(
    {
      holdMs: C.holdMs,
      required: () => [NOSE, L_EAR, R_EAR, L_SH, R_SH],
      measure: shoulderMeasure,
      baseline: shoulderBaseline,
      stable: shoulderStable,
      evaluate: (m, b) => {
        const width = m.widthRatio / b.widthRatio - 1; // الضم للخلف يوسّع الكتفين في الصورة
        const shrug = b.neckRatio / m.neckRatio - 1; // اقتراب الكتفين من الأذنين = رفع كتف
        const hint = tr("ارجع كتفيك للخلف واضمّ لوحي الكتف بخفة، بدون ما ترفع كتفيك.");
        const relaxed = Math.abs(width) <= C.relax;
        if (turned(m, b)) return { reached: false, relaxed: false, problem: tr(YAW_PROBLEM), hint };
        if (shrug > C.shrug) return { reached: false, relaxed, problem: tr("نزّل كتفيك، لا ترفعهم للأذنين."), hint };
        if (width >= C.reach) return { reached: true, relaxed: false, hint };
        if (width <= -C.relax * 2) return { reached: false, relaxed: false, hint: tr("كتفيك رايحين للأمام. ارجعهم للخلف مو للأمام.") };
        if (width > C.relax) return { reached: false, relaxed: false, hint: tr("زد ضم الكتفين للخلف شوي.") };
        return { reached: false, relaxed, hint };
      },
      holdMessage: tr("صح! ثبّت كتفيك…"),
    },
    target,
  );
}

// ------------------------------------------------------------------ 5) فتح الصدر (امتداد أعلى الظهر)

function thoracicExtension(target: number): ExerciseChecker {
  const C = THRESHOLDS.thoracic;
  return createHoldChecker<ShoulderM, ShoulderM>(
    {
      holdMs: C.holdMs,
      required: () => [NOSE, L_EAR, R_EAR, L_SH, R_SH],
      measure: shoulderMeasure,
      baseline: shoulderBaseline,
      stable: shoulderStable,
      evaluate: (m, b) => {
        const tall = m.neckRatio / b.neckRatio - 1; // الجلوس أطول وفتح الصدر يبعد الكتفين عن الأذنين
        const hint = tr("خذ نفس عميق، وافتح صدرك وارفع ظهرك لفوق براحة.");
        const relaxed = tall <= C.relax;
        if (turned(m, b)) return { reached: false, relaxed: false, problem: tr(YAW_PROBLEM), hint };
        if (tall <= -C.slouch) return { reached: false, relaxed, problem: tr("اجلس أطول: ارفع صدرك لفوق ولا تنحني."), hint };
        if (tall >= C.reach) return { reached: true, relaxed: false, hint };
        if (tall > C.relax) return { reached: false, relaxed: false, hint: tr("افتح صدرك شوي أكثر.") };
        return { reached: false, relaxed, hint };
      },
      holdMessage: tr("صح! ثبّت وضع الصدر المفتوح…"),
    },
    target,
  );
}

// ------------------------------------------------------------------ 6) تدوير الكتفين (حركة دائرية)

function shoulderRolls(target: number): ExerciseChecker {
  const C = THRESHOLDS.shoulderRolls;
  const T = THRESHOLDS;
  const required = [NOSE, L_EAR, R_EAR, L_SH, R_SH];

  let calStart: number | null = null;
  let samples: ShoulderM[] = [];
  let base: ShoulderM | null = null;
  let sx = 0;
  let sy = 0;
  let smoothed = false;
  let prevTheta: number | null = null;
  let accum = 0;
  let activeSince: number | null = null;
  let hiddenSince: number | null = null;
  let reps = 0;

  const frame = (status: CoachStatus, message: string, progress = 0, repCounted = false): CoachFrame => ({
    status,
    message,
    reps,
    repCounted,
    progress: Math.min(1, Math.max(0, progress)),
  });

  function resetMotion() {
    prevTheta = null;
    accum = 0;
    activeSince = null;
  }

  function reset() {
    calStart = null;
    samples = [];
    base = null;
    smoothed = false;
    reps = 0;
    hiddenSince = null;
    resetMotion();
  }

  function update(lm: Landmarks | null, now: number): CoachFrame {
    if (reps >= target) return frame("done", MSG.done, 1);
    const miss = lm ? missingMessage(lm, required) : MSG.noBody;
    if (!lm || miss) {
      hiddenSince ??= now;
      resetMotion();
      if (!base && now - hiddenSince > 1500) {
        samples = [];
        calStart = null;
      }
      return frame("hidden", miss ?? MSG.noBody);
    }
    hiddenSince = null;

    const m = shoulderMeasure(lm);
    if ("problem" in m) return frame("adjust", m.problem);
    if (base && turned(m, base)) {
      resetMotion();
      return frame("adjust", tr(YAW_PROBLEM));
    }

    if (!base) {
      calStart ??= now;
      samples.push(m);
      const progress = (now - calStart) / T.calibrationMs;
      if (progress >= 1 && samples.length >= T.calibrationMinSamples) {
        if (!shoulderStable(samples)) {
          samples = [];
          calStart = null;
          return frame("calibrating", tr("ثبّت وضعك بدون حركة لحظة حتى نعاير."), 0);
        }
        base = shoulderBaseline(samples);
        return frame("idle", tr("جاهز! ارفع كتفيك للأعلى ثم للخلف ثم للأسفل بحركة دائرية بطيئة."));
      }
      return frame("calibrating", MSG.calibrating, progress);
    }

    // موضع الكتفين المقاس: x = تغيّر العرض، y = ارتفاع الكتفين (كلاهما نسبة إلى الوضع الطبيعي)
    const x = m.widthRatio / base.widthRatio - 1;
    const y = base.neckRatio / m.neckRatio - 1;
    if (!smoothed) {
      sx = x;
      sy = y;
      smoothed = true;
    } else {
      sx += C.smoothing * (x - sx);
      sy += C.smoothing * (y - sy);
    }
    const r = Math.hypot(sx / C.scale, sy / C.scale);

    if (r < C.minRadius) {
      // حركة صغيرة جدًا: نوقف التتبع ونطلب حركة أكبر
      resetMotion();
      return frame("idle", tr("حرّك كتفيك بحركة دائرية أكبر شوي."), 0);
    }

    const theta = (Math.atan2(sy, sx) * 180) / Math.PI;
    if (prevTheta !== null) {
      const step = wrap180(theta - prevTheta);
      if (Math.abs(step) <= C.maxStepDeg) accum += step;
      else accum = 0; // قفزة مفاجئة = قياس غير موثوق، نبدأ الدورة من جديد
    }
    prevTheta = theta;
    activeSince ??= now;

    if (Math.abs(accum) >= C.loopDeg) {
      reps += 1; // دورة كاملة واحدة؛ نصفّر المجموع فلا تُعدّ نفس الدورة مرتين
      resetMotion();
      if (reps >= target) return frame("done", MSG.done, 1, true);
      return frame("good", tr("صح! دورة كاملة. كمّل."), 1, true);
    }
    if (now - activeSince > C.stuckMs && Math.abs(accum) < 90) {
      return frame("adjust", tr("حرّك كتفيك بشكل دائري (للأعلى ثم للخلف ثم للأسفل)، مو رفع فقط."), 0);
    }
    return frame("good", tr("صح، كمّل الدوران بهدوء…"), Math.abs(accum) / C.loopDeg);
  }

  return { update, reset };
}

// ------------------------------------------------------------------ تمارين من مرحلتين (تتناوب)

/**
 * التمرين المكوّن من حركتين متعاكستين (قط ثم بقرة، رفع كعب ثم رفع أصابع): المحرّك الداخلي يعدّ كل مرحلة
 * بالتناوب، والتكرار الكامل = مرحلتان. نخفي العدّ الداخلي ونعرض عدد التكرارات الكاملة فقط.
 */
function pairedReps(make: (internalTarget: number) => ExerciseChecker, target: number): ExerciseChecker {
  const inner = make(target * 2);
  const wrap = (f: CoachFrame): CoachFrame => ({
    ...f,
    reps: Math.floor(f.reps / 2),
    repCounted: f.repCounted && f.reps % 2 === 0,
    // أول مرحلة منتهية بدون اكتمال الزوج: ما نقول «صح! ارجع لوضعك» كأنه انتهى التكرار
    message: f.repCounted && f.reps % 2 === 1 && f.status === "good" ? tr("صح! الحين الحركة العكسية.") : f.message,
  });
  return {
    update: (lm, now) => wrap(inner.update(lm, now)),
    reset: () => inner.reset(),
  };
}

// ------------------------------------------------------------------ 7) تنشيط الظهر (قط وبقرة) — بالتقريب من الأمام

interface CatM {
  /** (ارتفاع الكتفين − ارتفاع الأذنين) ÷ عرض الكتفين: ينقص لما ينزل الرأس ويدوّر الظهر، ويزيد لما يُرفع الصدر والرأس */
  neck: number;
  yaw: number;
}

function seatedCatCow(target: number): ExerciseChecker {
  const C = THRESHOLDS.catCow;
  return pairedReps(
    (internal) =>
      createHoldChecker<CatM, CatM>(
        {
          holdMs: C.holdMs,
          required: () => [NOSE, L_EAR, R_EAR, L_SH, R_SH],
          measure: (lm) => {
            const lEar = lm[L_EAR] as PoseLandmark;
            const rEar = lm[R_EAR] as PoseLandmark;
            const lSh = lm[L_SH] as PoseLandmark;
            const rSh = lm[R_SH] as PoseLandmark;
            const nose = lm[NOSE] as PoseLandmark;
            const w = dist(lSh, rSh);
            const ears = dist(lEar, rEar);
            if (w < 0.05 || ears < 0.02) return { problem: tr("ما أقدر أقيس وضعك. واجه الكاميرا وخلّ رأسك وكتفيك ظاهرين.") };
            return {
              neck: ((lSh.y + rSh.y) / 2 - (lEar.y + rEar.y) / 2) / w,
              yaw: (nose.x - (lEar.x + rEar.x) / 2) / ears,
            };
          },
          baseline: (s) => ({ neck: median(s.map((x) => x.neck)), yaw: median(s.map((x) => x.yaw)) }),
          stable: (s) =>
            spread(s.map((x) => x.neck)) <= THRESHOLDS.calibrationSpread.ratio &&
            spread(s.map((x) => x.yaw)) <= THRESHOLDS.calibrationSpread.yaw,
          evaluate: (m, b, ctx) => {
            const change = m.neck / b.neck - 1;
            const next = ctx.lastTag === "cat" ? "cow" : "cat";
            const hintCat = tr("دوّر ظهرك للخلف وانزل راسك لتحت (القط).");
            const hintCow = tr("افتح صدرك وارفع راسك لفوق (البقرة).");
            const hint = next === "cat" ? hintCat : hintCow;
            const relaxed = Math.abs(change) <= C.relax;
            if (Math.abs(m.yaw - b.yaw) > THRESHOLDS.yaw.maxChange) {
              return { reached: false, relaxed: false, problem: tr(YAW_PROBLEM), hint };
            }
            const side = change <= -C.cat ? "cat" : change >= C.cow ? "cow" : null;
            if (side) {
              if (side !== next) return { reached: false, relaxed: false, problem: tr("الحين المطلوب: {hint}", { hint }), hint };
              return { reached: true, relaxed: false, hint, tag: side };
            }
            if (!relaxed) return { reached: false, relaxed: false, hint: next === "cat" ? tr("زد تدوير ظهرك ونزول راسك شوي.") : tr("زد فتح صدرك ورفع راسك شوي.") };
            return { reached: false, relaxed, hint };
          },
          holdMessage: tr("صح! ثبّت الوضع لحظة…"),
        },
        internal,
      ),
    target,
  );
}

// ------------------------------------------------------------------ 8) تنشيط الساقين — يحتاج أن تظهر القدمان في الكاميرا

interface LegM {
  /** (ارتفاع الأصابع − ارتفاع الكعب) ÷ طول الساق السفلى: موجب = الكعب مرفوع، سالب = الأصابع مرفوعة */
  lift: number;
}

const LEG_SIDES = [
  { knee: 25, ankle: 27, heel: 29, toe: 31 },
  { knee: 26, ankle: 28, heel: 30, toe: 32 },
] as const;

function legSide(lm: Landmarks) {
  const score = (s: (typeof LEG_SIDES)[number]) => [s.knee, s.ankle, s.heel, s.toe].reduce((a, i) => a + (lm[i]?.visibility ?? 0), 0);
  return score(LEG_SIDES[0]) >= score(LEG_SIDES[1]) ? LEG_SIDES[0] : LEG_SIDES[1];
}

function legActivation(target: number): ExerciseChecker {
  const C = THRESHOLDS.legs;
  return pairedReps(
    (internal) =>
      createHoldChecker<LegM, LegM>(
        {
          holdMs: C.holdMs,
          required: (lm) => {
            const s = legSide(lm);
            return [s.knee, s.ankle, s.heel, s.toe];
          },
          missingHint: tr("ما أشوف قدميك. ابعد الكاميرا أو وجّهها نحو ساقيك حتى تظهر الركبة والقدم، أو أوقف الكاميرا وكمّل بدون تحقق."),
          measure: (lm) => {
            const s = legSide(lm);
            const knee = lm[s.knee] as PoseLandmark;
            const ankle = lm[s.ankle] as PoseLandmark;
            const heel = lm[s.heel] as PoseLandmark;
            const toe = lm[s.toe] as PoseLandmark;
            const shin = dist(knee, ankle);
            if (shin < 0.04) return { problem: tr("ما أقدر أقيس ساقك. ابعد الكاميرا شوي حتى تظهر ساقك كاملة.") };
            return { lift: (toe.y - heel.y) / shin };
          },
          baseline: (s) => ({ lift: median(s.map((x) => x.lift)) }),
          stable: (s) => spread(s.map((x) => x.lift)) <= THRESHOLDS.calibrationSpread.ratio * 2,
          evaluate: (m, b, ctx) => {
            const d = m.lift - b.lift;
            const next = ctx.lastTag === "heel" ? "toe" : "heel";
            const hint = next === "heel" ? tr("ارفع كعبك عن الأرض وخلّ أصابعك على الأرض.") : tr("ارفع أصابع رجلك وخلّ كعبك على الأرض.");
            const relaxed = Math.abs(d) <= C.relax;
            const side = d >= C.heel ? "heel" : d <= -C.toe ? "toe" : null;
            if (side) {
              if (side !== next) return { reached: false, relaxed: false, problem: tr("الحين المطلوب: {hint}", { hint }), hint };
              return { reached: true, relaxed: false, hint, tag: side };
            }
            if (!relaxed) return { reached: false, relaxed: false, hint: tr("زد الرفع شوي.") };
            return { reached: false, relaxed, hint };
          },
          holdMessage: tr("صح! ثبّت لحظة…"),
        },
        internal,
      ),
    target,
  );
}

// ------------------------------------------------------------------ واجهة الملف

export type CoachMode = "camera" | "manual";

/** التمارين التي تتحقق منها الكاميرا. التمرين المخصص من الأدمن = مؤقت + تأكيد يدوي (غير متحقق منه). */
const FACTORIES: Record<string, (target: number) => ExerciseChecker> = {
  "neck-side-stretch": neckSideStretch,
  "chin-tuck": chinTuck,
  "shoulder-rolls": shoulderRolls,
  "micro-circulation": microCirculation,
  "scapular-retraction": scapularRetraction,
  "thoracic-extension": thoracicExtension,
  "seated-cat-cow": seatedCatCow,
  "leg-activation": legActivation,
};

export function coachModeFor(exerciseId: string): CoachMode {
  return hasValidator(exerciseId) || exerciseId in FACTORIES ? "camera" : "manual";
}

/**
 * التمارين الستة الأساسية يتحقق منها محرك التحقق الجديد (lib/exerciseEngine)،
 * والباقي (micro-circulation, leg-activation) يبقى على مدقّقاته القديمة.
 * @param getAspect عرض الفيديو ÷ ارتفاعه
 */
export function createChecker(
  exerciseId: string,
  targetReps: number,
  getAspect?: () => number,
): ExerciseChecker | null {
  const target = Math.max(1, Math.round(targetReps));
  if (hasValidator(exerciseId)) return createValidatorChecker(exerciseId, target, getAspect);
  const make = FACTORIES[exerciseId];
  return make ? make(target) : null;
}

/** وصف كل قاعدة (للتوثيق وللشاشة). */
export const EXERCISE_RULES: Record<string, { landmarks: number[]; rule: string; setup?: string }> = {
  "neck-side-stretch": {
    landmarks: [L_EAR, R_EAR, L_SH, R_SH],
    rule: "زاوية خط الأذنين ناقص زاوية خط الكتفين، مقارنة بالوضع الطبيعي: ≥ 20° وثبات ثانيتين = تكرار، ثم العودة ≤ 8°. إن مال الكتفان أكثر من 8° يُرفض.",
  },
  "chin-tuck": {
    landmarks: [NOSE, L_EAR, R_EAR, L_SH, R_SH],
    rule: "الإزاحة الأفقية بين الأذن والكتف مقسومة على طول الرقبة (كتف↔أذن): نقصانها ≥ 0.12 عن الوضع الطبيعي مع ثبات ثانية = تكرار.",
    setup: "تحتاج وقوفًا أو جلوسًا بحيث تصوّرك الكاميرا من الجانب.",
  },
  "shoulder-rolls": {
    landmarks: [L_EAR, R_EAR, L_SH, R_SH],
    rule: "موضع الكتفين في مستوى (تغيّر العرض، الارتفاع) يدور؛ نجمع زاوية الدوران، وكل 330° = تكرار. لا يميّز اتجاه الدوران.",
  },
  "micro-circulation": {
    landmarks: [L_EAR, R_EAR, L_SH, R_SH, L_WR, R_WR],
    rule: "الرسغان معًا أعلى من قمة الرأس (تقدير: ارتفاع الأذن − 0.8 × المسافة أذن↔كتف) مع ثبات ثانيتين = تكرار.",
  },
  "scapular-retraction": {
    landmarks: [NOSE, L_EAR, R_EAR, L_SH, R_SH],
    rule: "زيادة نسبة (عرض الكتفين ÷ المسافة بين الأذنين) ≥ 10% عن الوضع الطبيعي مع ثبات 1.2 ثانية، ويُرفض لو ارتفع الكتفان أو لفّ الرأس.",
  },
  "thoracic-extension": {
    landmarks: [NOSE, L_EAR, R_EAR, L_SH, R_SH],
    rule: "زيادة نسبة (المسافة كتف↔أذن ÷ المسافة بين الأذنين) ≥ 9% مع ثبات ثانية ونصف (جلوس أطول وصدر مفتوح)، ويُرفض لو لفّ الرأس.",
  },
  "seated-cat-cow": {
    landmarks: [NOSE, L_EAR, R_EAR, L_SH, R_SH],
    rule: "تقريب من الأمام: نسبة (كتف↔أذن ÷ عرض الكتفين). نزولها ≥ 12% (تدوير الظهر ونزول الرأس) ثم صعودها ≥ 8% (فتح الصدر ورفع الرأس) بالتناوب، كل مرحلة تثبت 0.8 ثانية؛ التكرار = المرحلتان معًا.",
  },
  "leg-activation": {
    landmarks: [25, 26, 27, 28, 29, 30, 31, 32],
    rule: "(ارتفاع الأصابع − ارتفاع الكعب) ÷ طول الساق السفلى: ≥ 0.15 رفع كعب ثم ≤ −0.12 رفع أصابع بالتناوب. يحتاج أن تظهر الركبة والقدم في الكاميرا.",
    setup: "الكاميرا الأمامية للابتوب غالبًا ما ترى القدمين؛ لو ما ظهرتا أوقف الكاميرا وكمّل بدون تحقق.",
  },
};
