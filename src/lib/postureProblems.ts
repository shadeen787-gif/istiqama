import { AREA_LABELS, type ExerciseArea } from "../data/exercises";

import { lazyTr, tr } from "../i18n";
/**
 * أنواع مشاكل الوضعية التي تميّزها المراقبة، والنصوص العربية الخاصة بكل نوع.
 * (منطق نقي — لا يعتمد على React ولا على المتصفح.)
 */
export type PostureProblem =
  | "forward_head" // الرأس متقدم للأمام
  | "neck_tilt" // ميل الرقبة لجهة
  | "rounded_shoulders" // تقدّم/استدارة الكتفين
  | "uneven_shoulders" // أحد الكتفين أعلى من الآخر
  | "back_slouch"; // هبوط/انحناء الظهر

export const PROBLEMS: readonly PostureProblem[] = [
  "forward_head",
  "neck_tilt",
  "rounded_shoulders",
  "uneven_shoulders",
  "back_slouch",
];

export interface ProblemInfo {
  label: string;
  /** المنطقة في جدول التمارين التي تعالج هذه المشكلة */
  area: ExerciseArea;
  /** رسالة داخل الصفحة عند الأصفر */
  warning: string;
  /** رسالة داخل الصفحة عند الأحمر */
  danger: string;
  /** نص إشعار سطح المكتب */
  notify: string;
}

export const PROBLEM_INFO: Record<PostureProblem, ProblemInfo> = lazyTr({
  forward_head: {
    label: "الرأس متقدم للأمام",
    area: "neck",
    warning: "بدأ رأسك يتقدم للأمام قليلاً.",
    danger: "رأسك متقدم للأمام منذ فترة. رجّعه بلطف فوق كتفيك.",
    notify: "وضعية رقبتك غير صحيحة. رأسك متقدم للأمام منذ فترة، حاول تعديله.",
  },
  neck_tilt: {
    label: "ميل في الرقبة",
    area: "neck",
    warning: "رأسك بدأ يميل لجهة واحدة.",
    danger: "رقبتك مائلة منذ فترة. اعدل رأسك فوق كتفيك.",
    notify: "رقبتك مائلة لجهة واحدة منذ فترة. حاول إعادة رأسك فوق كتفيك.",
  },
  rounded_shoulders: {
    label: "تقدّم الكتفين",
    area: "shoulders",
    warning: "كتفاك بدآ يتقدمان للأمام.",
    danger: "كتفاك منحنيان للأمام منذ فترة. افتح صدرك وارجع كتفيك للخلف.",
    notify: "انتبه لوضعية جلوسك! لاحظنا أن كتفيك بدأتا بالانحناء. حاول تعديل وضعيتك.",
  },
  uneven_shoulders: {
    label: "عدم تساوي الكتفين",
    area: "shoulders",
    warning: "أحد كتفيك صار أعلى من الآخر.",
    danger: "كتفاك غير متساويين منذ فترة. عدّل جلستك وأرخِ الكتف المرتفع.",
    notify: "كتفاك غير متساويين منذ فترة، أحدهما أعلى من الآخر. حاول تعديل جلستك.",
  },
  back_slouch: {
    label: "انحناء الظهر",
    area: "back",
    warning: "بدأ ظهرك ينحني قليلاً.",
    danger: "ظهرك منحنٍ منذ فترة. اعتدل في جلستك وافتح صدرك.",
    notify: "ظهرك بدأ ينحني منذ فترة. اعتدل في جلستك وافتح صدرك.",
  },
});

export function areaOfProblem(p: PostureProblem): ExerciseArea {
  return PROBLEM_INFO[p].area;
}

/** نص الإشعار — يذكر الجزء المتأثر في العنوان. */
export function notificationContent(p: PostureProblem): { title: string; body: string } {
  const info = PROBLEM_INFO[p];
  return { title: tr("استقامة · {area}", { area: AREA_LABELS[info.area] }), body: info.notify };
}
