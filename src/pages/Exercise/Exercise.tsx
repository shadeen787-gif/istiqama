import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { FocusLayout } from "../../layouts/FocusLayout";
import { ProgressRing } from "../../components/ProgressRing/ProgressRing";
import { Button } from "../../components/Button/Button";
import { IconCheck, IconNeck, IconShoulders, IconBackBody, IconSpark, IconCamera, IconCameraOff } from "../../components/Icons/Icons";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { LoadError } from "../../components/LoadError/LoadError";
import type { Exercise as ExerciseData } from "../../data/exercises";
import { EXERCISE_PHOTOS } from "../../data/exercisePhotos";
import { useAdminQuery } from "../../hooks/useAdminQuery";
import { loadExercises } from "../../lib/appData";
import { Alert } from "../../components/Alert/Alert";
import { useAuth } from "../../context/AuthContext";
import { usePoseCamera } from "../../hooks/usePoseCamera";
import { CAMERA_ERROR_MESSAGE } from "../../lib/poseCamera";
import { coachModeFor, createChecker, type CoachFrame, type ExerciseChecker } from "../../lib/exerciseCheckers";
import { parseReps, recordEvent, saveExerciseCompletion } from "../../lib/tracking";
import styles from "./Exercise.module.css";

import { num, tr } from "../../i18n";
function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const AREA_ICON: Record<ExerciseData["area"], React.ComponentType<{ size?: number }>> = {
  neck: IconNeck,
  shoulders: IconShoulders,
  back: IconBackBody,
  activation: IconSpark,
};

/** صفحة التمرين: تجلب التمرين من الجدول. المعطّل أو المحذوف لا يُشغَّل. */
export function Exercise() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAdminQuery(loadExercises);
  const from = (location.state as { from?: string } | null)?.from ?? "exercises";
  const backTo = from === "monitoring" ? "/monitoring" : "/exercises";

  if (loading) {
    return (
      <FocusLayout title={tr("تمرين")} exitTo={backTo} exitIcon="close">
        <Skeleton width={220} height={28} />
        <Skeleton width={300} height={300} radius="50%" />
      </FocusLayout>
    );
  }
  if (error) {
    return (
      <FocusLayout title={tr("تمرين")} exitTo={backTo} exitIcon="close">
        <LoadError message={error} onRetry={reload} />
      </FocusLayout>
    );
  }

  const found = data?.find((e) => e.id === id && e.enabled);
  if (!found) {
    return (
      <FocusLayout title={tr("تمرين")} exitTo={backTo} exitIcon="close">
        <h1 className={styles.name}>{tr("هذا التمرين غير متاح الآن")}</h1>
        <p className={styles.area}>{tr("ممكن يكون تعطّل أو انحذف من الإدارة.")}</p>
        <Button size="lg" onClick={() => navigate(backTo)}>
          {from === "monitoring" ? tr("استمرار المراقبة") : tr("الرجوع للتمارين")}
        </Button>
      </FocusLayout>
    );
  }
  // key: كل تمرين يبدأ بحالة نظيفة (مؤقت وعدّاد ونتيجة)
  return <ExerciseRun key={found.id} exercise={found} from={from} />;
}

const CAMERA_PREF_KEY = "istiqamah-coach-camera";

function readCameraPref(): boolean {
  try {
    return localStorage.getItem(CAMERA_PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

function saveCameraPref(on: boolean) {
  try {
    localStorage.setItem(CAMERA_PREF_KEY, on ? "on" : "off");
  } catch {
    /* ignore storage errors */
  }
}

function sameFrame(a: CoachFrame | null, b: CoachFrame): boolean {
  return (
    !!a &&
    a.status === b.status &&
    a.message === b.message &&
    a.reps === b.reps &&
    Math.round(a.progress * 20) === Math.round(b.progress * 20)
  );
}

interface Result {
  /** true فقط لو الكاميرا تحققت من التكرارات الصحيحة وبلغت الهدف */
  correct: boolean;
  reps: number;
  /** انتهى بالمؤقت أو بتأكيد المستخدم بدون تحقق من الكاميرا */
  unverified: boolean;
}

function ExerciseRun({ exercise, from }: { exercise: ExerciseData; from: string }) {
  const navigate = useNavigate();
  const photo = EXERCISE_PHOTOS[exercise.id] ?? exercise.imageUrl;
  const AreaIcon = AREA_ICON[exercise.area];
  const target = Math.max(1, parseReps(exercise.reps));
  // الكاميرا تتحقق من التمارين الثمانية الأساسية؛ التمرين المخصص من الأدمن مؤقت + تأكيد منك (غير متحقق منه)
  const kind = coachModeFor(exercise.id);

  const { user } = useAuth();
  const [cameraOn, setCameraOn] = useState(readCameraPref);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [coach, setCoach] = useState<CoachFrame | null>(null);
  const savedRef = useRef(false);
  const checkerRef = useRef<ExerciseChecker | null>(null);
  const aspectRef = useRef(4 / 3);

  const done = result !== null;
  const cameraMode = kind === "camera" && cameraOn;

  // ينهي التمرين ويسجّله مرة واحدة فقط في exercise_completions
  const finish = useCallback(
    (completedCorrectly: boolean, repsDone: number, unverified = false) => {
      if (savedRef.current) return;
      savedRef.current = true;
      setResult({ correct: completedCorrectly, reps: repsDone, unverified });
      if (!user) return;
      void saveExerciseCompletion(user.id, { exerciseId: exercise.id, completedCorrectly, repsDone });
      if (completedCorrectly) recordEvent(user.id, "exercise", exercise.area);
    },
    [user, exercise.id, exercise.area],
  );

  // مدقّق جديد (معايرة جديدة وعدّاد من الصفر) كلما شغّلنا الكاميرا
  useEffect(() => {
    checkerRef.current = cameraMode ? createChecker(exercise.id, target, () => aspectRef.current) : null;
  }, [exercise.id, target, cameraMode]);

  const onFrame = useCallback((lm: Parameters<ExerciseChecker["update"]>[0], now: number, aspect?: number) => {
    const checker = checkerRef.current;
    if (!checker) return;
    if (aspect) aspectRef.current = aspect;
    const frame = checker.update(lm, now);
    setCoach((prev) => (sameFrame(prev, frame) ? prev : frame));
  }, []);

  const tone = coach?.status === "good" || coach?.status === "done" ? "good" : coach?.status === "adjust" || coach?.status === "hidden" ? "adjust" : "neutral";
  const pose = usePoseCamera({ enabled: cameraMode && !done, onFrame, tone });

  // الإكمال في وضع الكاميرا = وصول عدد التكرارات الصحيحة للهدف (وليس انتهاء المؤقت)
  useEffect(() => {
    if (cameraMode && !done && coach && coach.reps >= target) finish(true, coach.reps);
  }, [cameraMode, done, coach, target, finish]);

  // المؤقت: عدّ تنازلي في وضع المؤقت، وعدّ تصاعدي (للعرض فقط) في وضع الكاميرا
  const timerFinished = !cameraMode && elapsed >= exercise.duration;
  useEffect(() => {
    if (done) return;
    if (timerFinished) {
      // الكاميرا مطفأة: انتهاء الوقت لا يعني أن حركتك صحيحة، فنسجّله «غير متحقق منه» ولا نعدّه نجاحًا
      if (kind === "camera") finish(false, 0, true);
      return; // التمارين المخصصة تنتظر ضغطة التأكيد (وتُسجَّل أيضًا غير متحقق منها)
    }
    const t = window.setTimeout(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearTimeout(t);
  }, [elapsed, done, timerFinished, kind, target, finish]);

  // التبديل يصفّر المؤقت والعدّاد في نفس اللحظة (حتى لا يُحسب وقت الوضع السابق)
  function switchMode(on: boolean, remember = true) {
    if (remember) saveCameraPref(on);
    setElapsed(0);
    setCoach(null);
    setCameraOn(on);
  }
  const toggleCamera = (on: boolean) => switchMode(on);

  function skip() {
    if (cameraMode) finish(false, coach?.reps ?? 0);
    else finish(false, 0, true); // بدون كاميرا ما نخمّن عدد التكرارات
  }

  const remaining = Math.max(0, exercise.duration - elapsed);
  const timerProgress = (elapsed / exercise.duration) * 100;
  const midpoint = elapsed >= exercise.duration / 2;
  const repsProgress = coach ? (Math.min(coach.reps, target) / target) * 100 : 0;
  const cameraError = pose.status === "error" ? CAMERA_ERROR_MESSAGE[pose.errorKind ?? "unknown"] : null;
  const cameraStarting = pose.status === "requesting" || pose.status === "loading";

  const continueTo = from === "monitoring" ? "/monitoring" : "/exercises";
  const continueLabel = from === "monitoring" ? tr("استمرار المراقبة") : tr("الرجوع للتمارين");

  const photoNode = useMemo(
    () =>
      photo ? (
        <img src={photo} alt={exercise.name} className={styles.photo} />
      ) : (
        <span className={styles.photoFallback}>
          <AreaIcon size={72} />
        </span>
      ),
    [photo, exercise.name, AreaIcon],
  );

  return (
    <FocusLayout
      title={exercise.areaLabel}
      exitTo={continueTo}
      exitIcon="close"
      headerEnd={
        !done ? (
          <span className={`${styles.timerChip} numeral`}>{formatTime(cameraMode ? elapsed : remaining)}</span>
        ) : undefined
      }
    >
      {!done ? (
        cameraMode ? (
          <>
            <h1 className={styles.name}>{exercise.name}</h1>
            <p className={styles.area}>
              <span className="numeral">
                {coach?.reps ?? 0} / {target}
              </span>{" "}
              {tr("تكرارات صحيحة")}
            </p>

            <div className={styles.coachGrid}>
              <div className={styles.refPanel}>
                <ProgressRing size={250} strokeWidth={14} state="neutral" value={repsProgress}>
                  <div className={styles.photoBoxSm}>{photoNode}</div>
                </ProgressRing>
                <span className={styles.panelLabel}>{tr("الوضع المطلوب")}</span>
              </div>

              <div className={styles.camPanel}>
                <div className={styles.camBox} data-tone={tone}>
                  <video ref={pose.videoRef} className={styles.camVideo} muted playsInline autoPlay />
                  <canvas ref={pose.canvasRef} className={styles.camCanvas} />
                  {cameraStarting && (
                    <div className={styles.camOverlay}>
                      {pose.status === "requesting" ? tr("ننتظر إذنك لاستخدام الكاميرا…") : tr("نجهّز تتبّع الجسم…")}
                    </div>
                  )}
                  {cameraError && <div className={styles.camOverlay}>{tr("الكاميرا غير متاحة")}</div>}
                </div>
                <span className={styles.panelLabel}>{tr("كاميرتك (معكوسة كالمرآة)")}</span>
              </div>
            </div>

            {cameraError ? (
              <div className={styles.errorBlock} role="alert">
                <Alert tone="danger">{cameraError}</Alert>
                <div className={styles.controls}>
                  <Button variant="primary" onClick={pose.retry}>
                    {tr("إعادة المحاولة")}
                  </Button>
                  <Button variant="ghost" onClick={() => switchMode(false, false)}>
                    {tr("كمّل بالمؤقت")}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {exercise.cue && <p className={styles.cueSmall}>{exercise.cue}</p>}
                <motion.div
                  key={coach?.message ?? "wait"}
                  className={styles.feedback}
                  data-tone={coach?.status ?? "idle"}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  role="status"
                >
                  {coach?.message ?? tr("نجهّز الكاميرا…")}
                </motion.div>
                <div className={styles.holdTrack} aria-hidden="true">
                  <span className={styles.holdFill} style={{ width: `${Math.round((coach?.progress ?? 0) * 100)}%` }} />
                </div>
              </>
            )}

            <div className={styles.controls}>
              <Button variant="ghost" size="sm" icon={<IconCameraOff size={16} />} onClick={() => toggleCamera(false)}>
                {tr("إيقاف الكاميرا")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => checkerRef.current?.reset()} disabled={!!cameraError}>
                {tr("إعادة المعايرة")}
              </Button>
            </div>
            <button className={styles.skip} onClick={skip}>
              {tr("إنهاء التمرين")}
            </button>
          </>
        ) : (
          <>
            <h1 className={styles.name}>{exercise.name}</h1>
            <p className={styles.area}>
              {exercise.reps} · {exercise.duration} {tr("ثانية")}
            </p>

            <div className={styles.ringWrap}>
              <ProgressRing size={340} strokeWidth={16} state="neutral" value={timerProgress}>
                <div className={styles.photoBox}>{photoNode}</div>
              </ProgressRing>
            </div>

            <motion.p
              key={midpoint ? "cheer" : "cue"}
              className={styles.cue}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              {midpoint ? tr("ممتاز، كمل.") : exercise.cue}
            </motion.p>

            {kind === "manual" ? (
              <p className={styles.modeNote}>{tr("هذا تمرين مضاف من الإدارة وما له قاعدة تحقق بالكاميرا، فيُسجَّل «غير متحقق منه».")}</p>
            ) : (
              <p className={styles.modeNote}>{tr("الكاميرا مطفأة، فما نقدر نتحقق من حركتك. راح يُسجَّل التمرين «غير متحقق منه» ولا يُحسب نجاحًا.")}</p>
            )}

            {kind === "manual" && timerFinished ? (
              <Button size="lg" onClick={() => finish(false, 0, true)}>
                {tr("أنهيت التمرين (بدون تحقق)")}
              </Button>
            ) : null}

            {kind === "camera" && (
              <div className={styles.controls}>
                <Button variant="ghost" size="sm" icon={<IconCamera size={16} />} onClick={() => toggleCamera(true)}>
                  {tr("تشغيل الكاميرا والمدرّب")}
                </Button>
              </div>
            )}

            <button className={styles.skip} onClick={skip}>
              {tr("إنهاء التمرين")}
            </button>
          </>
        )
      ) : (
        <motion.div
          className={styles.successWrap}
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        >
          <motion.span
            className={styles.successIcon}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          >
            <IconCheck size={40} />
          </motion.span>
          <h2 className={styles.successTitle}>
            {result?.correct ? tr("ممتاز 👏") : result?.unverified ? tr("انتهى الوقت") : tr("تم إنهاء التمرين")}
          </h2>
          <p className={styles.successSub}>
            {result?.correct
              ? tr("الكاميرا تأكدت من {n} تكرارات صحيحة.", { n: num(target) })
              : result?.unverified
                ? tr("ما تحققنا من حركتك (بدون كاميرا)، فما سجّلناه كتمرين صحيح. شغّل الكاميرا لنعدّ تكراراتك الصحيحة فعلًا.")
                : tr("الكاميرا عدّت {done} من {n} تكرارات صحيحة فقط. تقدر تعيده وقت ما تحب.", { done: num(result?.reps ?? 0), n: num(target) })}
          </p>
          <Button size="lg" onClick={() => navigate(continueTo)}>
            {continueLabel}
          </Button>
        </motion.div>
      )}
    </FocusLayout>
  );
}
