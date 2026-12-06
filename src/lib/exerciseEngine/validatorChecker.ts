import { lazyTr } from "../../i18n";
import type { CoachFrame, CoachStatus, ExerciseChecker, Landmarks } from "../exerciseCheckers";
import { loadPersonalAmplitude, savePersonalAmplitude } from "./amplitude";
import { EXERCISE_SPECS, ExerciseValidator, type ExerciseFeedback, type ExerciseSnapshot } from "./exerciseValidator.ts";
import { computeMetrics } from "./geometry.ts";
import type { Landmarks as EngineLandmarks } from "./types.ts";

const FEEDBACK = lazyTr({
  holdStart: "اثبت لحظة في وضع البداية…",
  begin: "ابدأ الحركة بهدوء.",
  moving: "تمام، كمّل الحركة.",
  hold: "ثبّت قليلًا…",
  good: "ممتاز، استمر.",
  returnToStart: "ارجع لوضع البداية بهدوء.",
  incomplete: "حاول تكمل الحركة بهدوء.",
  notVisible: "تأكد أنك ظاهر أمام الكاميرا.",
  wrongAngle: "هذا التمرين يحتاج أن تكون الكاميرا أمامك.",
  unverifiable: "تعذر التحقق من الحركة بدقة.",
  completed: "أحسنت! أكملت التمرين.",
  paused: "التمرين متوقف مؤقتًا.",
} satisfies Record<ExerciseFeedback, string>);

function statusOf(s: ExerciseSnapshot): CoachStatus {
  switch (s.state) {
    case "COMPLETED":
      return "done";
    case "PAUSED":
    case "CANCELLED":
      return "idle";
    case "READY":
    case "DETECTING_START":
      return s.feedback === "wrongAngle" ? "adjust" : "calibrating";
    case "LOW_CONFIDENCE":
      return s.feedback === "wrongAngle" ? "adjust" : "hidden";
    default:
      return s.feedback === "incomplete" || s.feedback === "returnToStart" ? "adjust" : "good";
  }
}

/** التمارين التي يتحقق منها محرك نوفمبر (بدل المدقّقات القديمة). */
export function hasValidator(exerciseId: string): boolean {
  return exerciseId in EXERCISE_SPECS;
}

/**
 * يلفّ ExerciseValidator بواجهة ExerciseChecker الموجودة، فلا تتغير شاشة التمرين.
 * @param getAspect عرض الفيديو ÷ ارتفاعه (لقياس الزوايا بشكل صحيح)
 */
export function createValidatorChecker(
  exerciseId: string,
  targetReps: number,
  getAspect: () => number = () => 4 / 3,
): ExerciseChecker {
  const base = EXERCISE_SPECS[exerciseId];
  const spec = { ...base, targetReps };
  let validator = new ExerciseValidator(spec, loadPersonalAmplitude(exerciseId));
  let lastReps = 0;
  let saved = false;

  const save = () => {
    if (saved) return;
    saved = true;
    savePersonalAmplitude(exerciseId, validator.peaks);
  };

  return {
    update(lm: Landmarks | null, nowMs: number): CoachFrame {
      const metrics = lm ? computeMetrics(lm as unknown as EngineLandmarks, getAspect()) : null;
      const snap = validator.update(metrics, nowMs);
      const repCounted = snap.validReps > lastReps;
      lastReps = snap.validReps;
      if (snap.state === "COMPLETED") save();
      return {
        status: statusOf(snap),
        message: FEEDBACK[snap.feedback],
        reps: snap.validReps,
        repCounted,
        progress: snap.progress,
      };
    },
    reset() {
      save();
      validator = new ExerciseValidator(spec, loadPersonalAmplitude(exerciseId));
      lastReps = 0;
      saved = false;
    },
  };
}
