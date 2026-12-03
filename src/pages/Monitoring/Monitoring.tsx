import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { FocusLayout } from "../../layouts/FocusLayout";
import { ProgressRing, type RingState } from "../../components/ProgressRing/ProgressRing";
import { Button } from "../../components/Button/Button";
import { IconCameraOff } from "../../components/Icons/Icons";
import { usePostureDetection } from "../../hooks/usePostureDetection";
import { useAdminQuery } from "../../hooks/useAdminQuery";
import { loadExercises } from "../../lib/appData";
import { recommendExercises } from "../../lib/recommendations";
import { PROBLEM_INFO } from "../../lib/postureProblems";
import { notificationsActive } from "../../lib/notifications";
import { useAuth } from "../../context/AuthContext";
import styles from "./Monitoring.module.css";

import { lazyTr, tr } from "../../i18n";
const LABEL: Record<RingState, { emoji: string; label: string }> = lazyTr({
  good: { emoji: "🟢", label: "وضعيتك جيدة" },
  warning: { emoji: "🟡", label: "انتبه" },
  danger: { emoji: "🔴", label: "وقت تصحيح بسيط" },
  neutral: { emoji: "🟢", label: "وضعيتك جيدة" },
});

export function Monitoring() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const notifyActive = notificationsActive(user?.id ?? null);
  const {
    videoRef,
    canvasRef,
    status,
    error,
    personVisible,
    state,
    message,
    checkSecondsLeft,
    recalibrate,
    retry,
    problem,
  } = usePostureDetection(true);

  // التوصيات من جدول التمارين: المفعّلة فقط ومن نفس منطقة المشكلة المكتشفة (مع سبب لكل تمرين)
  const { data: exercises } = useAdminQuery(loadExercises);
  const alerting = status === "active" && (state === "warning" || state === "danger");
  const recommendations = alerting && exercises ? recommendExercises(problem, exercises) : [];
  const noMatch = alerting && exercises != null && problem != null && recommendations.length === 0;

  const content = LABEL[state];
  const showRing = status === "active" || status === "checking";

  return (
    <FocusLayout title={tr("المراقبة")} exitTo="/">
      {/* معاينة حيّة معكوسة (مرآة) مع هيكل الجسم — نفس شكل صفحة التمرين. لا يُحفظ أي إطار أبدًا. */}
      <div className={styles.camBox} data-tone={status === "active" ? (state === "good" ? "good" : "adjust") : "neutral"} data-ready={status !== "error"}>
        <video ref={videoRef} className={styles.camVideo} muted playsInline autoPlay />
        <canvas ref={canvasRef} className={styles.camCanvas} />
        <span className={styles.liveDot} />
        {(status === "requesting" || status === "loading") && (
          <div className={styles.camOverlay}>{status === "requesting" ? tr("ننتظر إذنك لاستخدام الكاميرا…") : tr("نجهّز نموذج تتبّع الجسم…")}</div>
        )}
        {(status === "checking" || status === "active") && !personVisible && (
          <div className={styles.camOverlay}>{tr("ما أشوف كتفينك وأذنيك. اجلس بحيث يظهر رأسك وكتفاك كاملين.")}</div>
        )}
      </div>

      {status === "error" && (
        <div className={styles.errorBox}>
          <span className={styles.errorIcon}>
            <IconCameraOff size={26} />
          </span>
          <p className={styles.errorText}>{error}</p>
          <Button variant="primary" onClick={retry}>
            {tr("حاول مرة ثانية")}
          </Button>
        </div>
      )}

      {showRing && (
        <>
          <ProgressRing size={260} strokeWidth={16} state={status === "checking" ? "neutral" : state}>
            {status === "checking" ? (
              personVisible ? (
                <>
                  <span className={styles.checkCount}>{checkSecondsLeft}</span>
                  <span className={styles.calibrating}>{tr("اجلس بوضعية مريحة ومعتدلة وثبّت…")}</span>
                </>
              ) : (
                <span className={styles.calibrating}>{tr("نتأكد إن كتفيك ورأسك ظاهرين بالكامل في الكاميرا")}</span>
              )
            ) : (
              <>
                <span className={styles.emoji}>{content.emoji}</span>
                <span className={`${styles.stateLabel} ${styles[state === "neutral" ? "good" : state]}`}>
                  {content.label}
                </span>
              </>
            )}
          </ProgressRing>

          <div className={styles.message}>
            <AnimatePresence mode="wait" initial={false}>
              {status === "active" && !personVisible ? (
                <motion.p
                  key="paused"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25 }}
                >
                  {tr("بانتظار ظهورك أمام الكاميرا…")}
                </motion.p>
              ) : (
                status === "active" &&
                message && (
                  <motion.p
                    key={state}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.25 }}
                  >
                    {message}
                  </motion.p>
                )
              )}
            </AnimatePresence>
          </div>

          {alerting && problem && (
            <div className={styles.problemBox}>
              <span className={styles.problemChip} data-level={state}>
                {tr("المنطقة المتأثرة:")} {PROBLEM_INFO[problem].label}
              </span>
              {recommendations.length > 0 && (
                <>
                  <span className={styles.recTitle}>{tr("تمارين مقترحة لهذه المشكلة")}</span>
                  <ul className={styles.recList}>
                    {recommendations.map((r) => (
                      <li key={r.exercise.id} className={styles.recItem}>
                        <div className={styles.recText}>
                          <span className={styles.recName}>{r.exercise.name}</span>
                          <span className={styles.recWhy}>{r.reason}</span>
                        </div>
                        <Button
                          variant="primary"
                          onClick={() => navigate(`/exercise/${r.exercise.id}`, { state: { from: "monitoring" } })}
                        >
                          {tr("ابدأ")}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {noMatch && (
                <span className={styles.recWhy}>{tr("ما فيه تمرين مفعّل لهذا الجزء حاليًا. تواصل مع الأدمن لتفعيل تمارين")} {PROBLEM_INFO[problem].label}.</span>
              )}
            </div>
          )}

          <div className={styles.actions}>
            {alerting && (
              <div className={styles.actionRow}>
                <Button variant="ghost" onClick={recalibrate}>
                  {tr("تجاهل الآن")}
                </Button>
              </div>
            )}
            <span className={styles.notifyLine}>
              {notifyActive ? (
                tr("🔔 إشعارات سطح المكتب مفعّلة (تبقى الصفحة مفتوحة)")
              ) : (
                <button className={styles.stopLink} onClick={() => navigate("/settings")}>
                  {tr("الإشعارات مطفأة — فعّلها من الإعدادات")}
                </button>
              )}
            </span>
            <button className={styles.stopLink} onClick={() => navigate("/")}>
              {tr("إيقاف المراقبة")}
            </button>
          </div>
        </>
      )}
    </FocusLayout>
  );
}
