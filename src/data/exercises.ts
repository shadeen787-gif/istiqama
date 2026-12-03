
import { lazyTr } from "../i18n";
/**
 * شكل التمرين في التطبيق + أسماء المناطق.
 * قائمة التمارين نفسها صارت في قاعدة البيانات (جدول exercises) — شوف supabase/04_rules_exercises.sql.
 */
export type ExerciseArea = "neck" | "shoulders" | "back" | "activation";

export interface Exercise {
  id: string;
  name: string;
  area: ExerciseArea;
  areaLabel: string;
  duration: number; // seconds
  reps: string;
  cue: string;
  /** متى يظهر التمرين (يعرضه الأدمن) */
  trigger: string;
  /** معيار النجاح (يعرضه الأدمن) */
  successThreshold: string;
  enabled: boolean;
  /** true = أضافه الأدمن يدويًا، false = من التمارين الأساسية */
  isCustom: boolean;
  /** رابط صورة التمرين المخصص (اختياري). التمارين الأساسية صورها داخل التطبيق. */
  imageUrl: string | null;
}

export const AREA_LABELS: Record<ExerciseArea, string> = lazyTr({
  neck: "الرقبة",
  shoulders: "الكتفين",
  back: "الظهر",
  activation: "التنشيط",
});

export const AREA_ORDER: ExerciseArea[] = ["neck", "shoulders", "back", "activation"];
