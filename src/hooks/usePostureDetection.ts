import { useCallback, useEffect, useRef, useState } from "react";
import type { RingState } from "../components/ProgressRing/ProgressRing";
import { playGoodChime, playInterventionChime, playWarningChime } from "../lib/audio";
import { useSettings, type Sensitivity } from "../context/SettingsContext";
import { useAuth } from "../context/AuthContext";
import { recordEvent, saveSession } from "../lib/tracking";
import { loadRulesOrDefaults } from "../lib/appData";
import { DEFAULT_RULES, holdsFromRules, shouldPlayChime, type AppRules } from "../lib/rules";
import type { AreaKey } from "../lib/adminStats";
import { CAMERA_ERROR_MESSAGE } from "../lib/poseCamera";
import type { PoseLandmark } from "../lib/poseTypes";
import {
  PostureMachine,
  computeMetrics,
  makeBaseline,
  type MachineOutput,
  type PostureMetrics,
} from "../lib/postureAnalysis";
import { PROBLEM_INFO, areaOfProblem, type PostureProblem } from "../lib/postureProblems";
import { NotificationGate } from "../lib/notificationGate";
import { sendPostureNotification } from "../lib/notifications";
import { usePoseCamera, type SkeletonTone } from "./usePoseCamera";

export type DetectionStatus = "requesting" | "loading" | "checking" | "active" | "error";

/**
 * مراقبة الوضعية.
 * الكاميرا والنموذج ورسم الهيكل من الهوك المشترك usePoseCamera (نفس مدرّب التمارين)،
 * وحساب الانحراف والحالات (أخضر/أصفر/أحمر) من lib/postureAnalysis.ts وهو منطق نقي مختبَر.
 */

const READY_CHECK_MS = 3000;
// أقصى انتظار إضافي لجلب القواعد قبل نبدأ بالافتراضية
const RULES_WAIT_MS = 2500;
const RECOVER_HOLD_MS = 1800;
// عدد التحليلات بالثانية (المؤقت داخل Worker فيستمر والتبويب بالخلفية)
const ANALYSIS_FPS = 8;

const SENSITIVITY_FACTOR: Record<Sensitivity, { score: number; hold: number }> = {
  light: { score: 1.4, hold: 1.5 },
  medium: { score: 1, hold: 1 },
  high: { score: 0.65, hold: 0.55 },
};

const SESSIONS_KEY = "istiqamah-sessions";

function freshStats() {
  return {
    sessionStart: performance.now(),
    startedAtMs: Date.now(),
    good: 0,
    warning: 0,
    danger: 0,
    alerts: 0,
    neckAlerts: 0,
    shoulderAlerts: 0,
    firstDeviationMs: null as number | null,
  };
}

export function usePostureDetection(active: boolean) {
  const { sound, sensitivity } = useSettings();
  const { user } = useAuth();

  const machineRef = useRef<PostureMachine | null>(null);
  const samplesRef = useRef<PostureMetrics[]>([]);
  const checkStartRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const stateRef = useRef<RingState>("good");
  const everActiveRef = useRef(false);
  const userIdRef = useRef<string | null>(user?.id ?? null);
  const lastAreaRef = useRef<AreaKey | null>(null);
  const persistedRef = useRef(false);
  const soundRef = useRef(sound);
  const rulesRef = useRef<AppRules>(DEFAULT_RULES);
  const rulesLoadedRef = useRef(false);
  const sensitivityRef = useRef(sensitivity);
  const gateRef = useRef(new NotificationGate());
  const statsRef = useRef(freshStats());

  const [calibrated, setCalibrated] = useState(false);
  const [personVisible, setPersonVisible] = useState(true);
  const [state, setState] = useState<RingState>("good");
  const [message, setMessage] = useState<string | null>(null);
  const [checkSecondsLeft, setCheckSecondsLeft] = useState(3);
  const [problem, setProblem] = useState<PostureProblem | null>(null);

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);
  useEffect(() => {
    sensitivityRef.current = sensitivity;
  }, [sensitivity]);
  useEffect(() => {
    userIdRef.current = user?.id ?? null;
  }, [user?.id]);

  // ---------------------------------------------------------------- تغيّر الحالة
  const handleOutput = useCallback((out: MachineOutput, now: number) => {
    const prev = stateRef.current;
    const next: RingState = out.state;
    const prob = out.problem;
    const area: AreaKey | null = prob ? areaOfProblem(prob) : null;

    if (out.stateChanged) {
      if (soundRef.current && shouldPlayChime(rulesRef.current.alertType, next)) {
        if (next === "warning") playWarningChime();
        else if (next === "danger") playInterventionChime();
        else if (next === "good") playGoodChime();
      }
      if (next === "warning" || next === "danger") {
        const s = statsRef.current;
        s.alerts += 1;
        if (area === "neck") s.neckAlerts += 1;
        else if (area === "shoulders") s.shoulderAlerts += 1;
        if (s.firstDeviationMs == null) s.firstDeviationMs = performance.now() - s.sessionStart;
        lastAreaRef.current = area;
        recordEvent(userIdRef.current, next === "danger" ? "alert" : "warning", area);
      } else if (next === "good" && (prev === "warning" || prev === "danger")) {
        recordEvent(userIdRef.current, "improved", lastAreaRef.current);
        gateRef.current.endEpisode(); // انتهت نوبة الانحراف: أي انحراف جديد يستحق إشعارًا
      }
      stateRef.current = next;
      setState(next);
    }

    if (out.stateChanged || out.problemChanged) {
      setProblem(prob);
      setMessage(prob && next !== "good" ? PROBLEM_INFO[prob][next === "danger" ? "danger" : "warning"] : null);
      // إشعار سطح المكتب: مرة لكل مشكلة في كل نوبة انحراف (وإشعار ثانٍ فقط لو تصاعد من أصفر إلى أحمر)
      if (prob && next !== "good" && gateRef.current.shouldNotify(prob, out.state, now)) {
        void sendPostureNotification(userIdRef.current, prob);
      }
    }
  }, []);

  // ---------------------------------------------------------------- حفظ الجلسة
  const persistSession = useCallback(() => {
    if (persistedRef.current) return; // تم حفظ هذه الجلسة مسبقًا (مثلًا عند إغلاق الصفحة)
    if (!everActiveRef.current) return; // المراقبة ما بدأت فعليًا — ما فيه شي نسجله
    const s = statsRef.current;
    const durationSec = (performance.now() - s.sessionStart) / 1000;
    if (durationSec < 5) return;
    persistedRef.current = true;

    const record = {
      date: new Date().toISOString(),
      durationSec: Math.round(durationSec),
      goodSec: Math.round(s.good),
      warningSec: Math.round(s.warning),
      dangerSec: Math.round(s.danger),
      alerts: s.alerts,
      neckAlerts: s.neckAlerts,
      shoulderAlerts: s.shoulderAlerts,
      firstDeviationSec: s.firstDeviationMs != null ? Math.round(s.firstDeviationMs / 1000) : null,
    };

    // نسخة محلية: صفحة «تقريري» لا تزال تقرأ منها
    try {
      const raw = localStorage.getItem(SESSIONS_KEY);
      const list = raw ? (JSON.parse(raw) as unknown[]) : [];
      list.push(record);
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(list.slice(-120)));
    } catch {
      /* ignore storage errors */
    }

    // الحفظ الحقيقي في Supabase (أرقام فقط) تحت حساب المستخدم الحالي
    const userId = userIdRef.current;
    if (userId) {
      void saveSession(userId, {
        startedAt: new Date(s.startedAtMs),
        durationSec: record.durationSec,
        goodSec: record.goodSec,
        warningSec: record.warningSec,
        dangerSec: record.dangerSec,
        alerts: record.alerts,
        neckAlerts: record.neckAlerts,
        shoulderAlerts: record.shoulderAlerts,
        firstDeviationSec: record.firstDeviationSec,
      });
    }
  }, []);

  const resetCalibration = useCallback(() => {
    machineRef.current = null;
    samplesRef.current = [];
    checkStartRef.current = null;
    setCalibrated(false);
    setCheckSecondsLeft(3);
  }, []);

  const startSession = useCallback(() => {
    resetCalibration();
    everActiveRef.current = false;
    persistedRef.current = false;
    lastAreaRef.current = null;
    lastFrameRef.current = null;
    statsRef.current = freshStats();
    stateRef.current = "good";
    gateRef.current.reset();
    setState("good");
    setMessage(null);
    setProblem(null);
  }, [resetCalibration]);

  // ---------------------------------------------------------------- كل إطار
  const onFrame = useCallback(
    (lm: PoseLandmark[] | null, now: number) => {
      const metrics = computeMetrics(lm);
      const dt = lastFrameRef.current == null ? 0 : Math.min(1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      setPersonVisible(!!metrics);

      // 1) معايرة: نتأكد إن الشخص ظاهر وثابت قبل ما نثق بالقراءات
      if (!machineRef.current) {
        if (!metrics) {
          checkStartRef.current = null;
          samplesRef.current = [];
          setCheckSecondsLeft(3);
          return;
        }
        checkStartRef.current ??= now;
        samplesRef.current.push(metrics);
        const elapsed = now - checkStartRef.current;
        setCheckSecondsLeft(Math.max(0, Math.ceil((READY_CHECK_MS - elapsed) / 1000)));
        const rulesReady = rulesLoadedRef.current || elapsed >= READY_CHECK_MS + RULES_WAIT_MS;
        if (elapsed >= READY_CHECK_MS && samplesRef.current.length >= 5 && rulesReady) {
          const baseline = makeBaseline(samplesRef.current);
          if (!baseline) {
            // قراءة غير سليمة (مثلًا الأذنان تحت الكتفين): نعيد المعايرة
            samplesRef.current = [];
            checkStartRef.current = null;
            return;
          }
          const factor = SENSITIVITY_FACTOR[sensitivityRef.current];
          const { warningMs, dangerMs } = holdsFromRules(rulesRef.current, factor.hold);
          // القواعد تثبت طوال الجلسة؛ أي تعديل من الأدمن يُطبَّق على الجلسة التالية
          machineRef.current = new PostureMachine(baseline, {
            warningMs,
            dangerMs,
            recoverMs: RECOVER_HOLD_MS * factor.hold,
            scoreFactor: factor.score,
          });
          statsRef.current.sessionStart = now;
          statsRef.current.startedAtMs = Date.now();
          everActiveRef.current = true;
          setCalibrated(true);
        }
        return;
      }

      // 2) مراقبة فعلية: الوقت المنقضي الحقيقي (مو ثابت) حتى لو تباطأ التبويب
      const s = statsRef.current;
      if (stateRef.current === "danger") s.danger += dt;
      else if (stateRef.current === "warning") s.warning += dt;
      else s.good += dt;

      handleOutput(machineRef.current.update(metrics, now), now);
    },
    [handleOutput]
  );

  const tone: SkeletonTone = !calibrated ? "neutral" : state === "good" ? "good" : "adjust";
  const cam = usePoseCamera({ enabled: active, onFrame, tone, fps: ANALYSIS_FPS, scheduler: "timer" });

  // جلب قواعد الأدمن مع بداية كل جلسة
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    rulesLoadedRef.current = false;
    rulesRef.current = DEFAULT_RULES;
    void loadRulesOrDefaults().then((r) => {
      if (cancelled || machineRef.current) return; // بعد المعايرة القواعد ثابتة
      rulesRef.current = r;
      rulesLoadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [active]);

  // دورة حياة الجلسة: تبدأ مع التفعيل، وتُحفظ عند الإغلاق أو مغادرة الصفحة
  useEffect(() => {
    if (!active) return;
    startSession();
    window.addEventListener("pagehide", persistSession);
    return () => {
      window.removeEventListener("pagehide", persistSession);
      persistSession();
    };
  }, [active, startSession, persistSession]);

  const recalibrate = useCallback(() => {
    resetCalibration();
    machineRef.current = null;
    stateRef.current = "good";
    setState("good");
    setMessage(null);
    setProblem(null);
  }, [resetCalibration]);

  const retry = useCallback(() => {
    persistSession();
    startSession();
    cam.retry();
  }, [persistSession, startSession, cam]);

  let status: DetectionStatus;
  if (cam.status === "error") status = "error";
  else if (cam.status === "running") status = calibrated ? "active" : "checking";
  else if (cam.status === "loading") status = "loading";
  else status = "requesting";

  const error = cam.status === "error" ? CAMERA_ERROR_MESSAGE[cam.errorKind ?? "unknown"] : null;
  const deviationArea: AreaKey | null = problem ? areaOfProblem(problem) : null;

  return {
    videoRef: cam.videoRef,
    canvasRef: cam.canvasRef,
    status,
    error,
    personVisible,
    state,
    message,
    checkSecondsLeft,
    recalibrate,
    retry,
    deviationArea,
    problem,
  };
}
