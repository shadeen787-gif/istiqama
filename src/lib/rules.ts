
import { tr } from "../i18n";
/**
 * قواعد التدخل — منطق نقي (بدون اتصال بقاعدة البيانات) يستخدمه الأدمن والمراقبة.
 * القيم الافتراضية هنا = نفس الافتراضيات في supabase/04_rules_exercises.sql.
 * تُستخدم فقط لو تعذّر جلب القواعد من القاعدة (حتى لا تتوقف المراقبة).
 */

export type AlertType = "silent" | "light" | "sound";

export interface AppRules {
  /** كم ثانية انحراف متواصل قبل المؤشر الأصفر */
  warningSec: number;
  /** كم ثانية انحراف متواصل قبل التنبيه الأحمر */
  alertSec: number;
  repeatCount: number;
  idleMin: number;
  alertType: AlertType;
}

export const DEFAULT_RULES: AppRules = {
  warningSec: 20,
  alertSec: 60,
  repeatCount: 3,
  idleMin: 45,
  alertType: "sound",
};

/** حدود كل قاعدة — نفس حدود الـ Slider في صفحة الأدمن ونفس check في القاعدة. */
export const RULE_LIMITS = {
  warningSec: { min: 5, max: 90 },
  alertSec: { min: 20, max: 180 },
  repeatCount: { min: 1, max: 10 },
  idleMin: { min: 15, max: 90 },
} as const;

const ALERT_TYPES: readonly AlertType[] = ["silent", "light", "sound"];

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), min), max);
}

/** يحوّل أي صف جاي من القاعدة (snake_case، قد يكون ناقص أو غريب) إلى قواعد سليمة. */
export function normalizeRules(raw: unknown): AppRules {
  const r = (raw ?? {}) as Record<string, unknown>;
  const L = RULE_LIMITS;
  const warningSec = clampInt(r.warning_sec, L.warningSec.min, L.warningSec.max, DEFAULT_RULES.warningSec);
  const alertSec = clampInt(r.alert_sec, L.alertSec.min, L.alertSec.max, DEFAULT_RULES.alertSec);
  const type = r.alert_type;
  return {
    warningSec,
    // المؤشر الأصفر ما يتأخر عن التنبيه الأحمر
    alertSec: Math.max(alertSec, warningSec),
    repeatCount: clampInt(r.repeat_count, L.repeatCount.min, L.repeatCount.max, DEFAULT_RULES.repeatCount),
    idleMin: clampInt(r.idle_min, L.idleMin.min, L.idleMin.max, DEFAULT_RULES.idleMin),
    alertType: ALERT_TYPES.includes(type as AlertType) ? (type as AlertType) : DEFAULT_RULES.alertType,
  };
}

/** رسالة خطأ بالعربي لو القواعد غير صالحة، أو null لو سليمة. */
export function validateRules(r: AppRules): string | null {
  if (r.warningSec > r.alertSec) return tr("مدة المؤشر الأصفر لازم تكون أقل من أو تساوي مدة التنبيه");
  return null;
}

/** صف القاعدة بصيغة أعمدة القاعدة. */
export function rulesToRow(r: AppRules) {
  return {
    warning_sec: r.warningSec,
    alert_sec: r.alertSec,
    repeat_count: r.repeatCount,
    idle_min: r.idleMin,
    alert_type: r.alertType,
  };
}

/** مدد الانتظار (بالمللي ثانية) قبل الأصفر والأحمر، بعد تطبيق حساسية المستخدم (hold factor). */
export function holdsFromRules(rules: AppRules, holdFactor: number): { warningMs: number; dangerMs: number } {
  return {
    warningMs: rules.warningSec * 1000 * holdFactor,
    dangerMs: rules.alertSec * 1000 * holdFactor,
  };
}

/**
 * هل نشغّل النغمة لهذه الحالة؟
 *  - صامت: لا نغمات أبدًا
 *  - خفيف: النغمتين الخفيفتين فقط (الأصفر + العودة للوضع الجيد)
 *  - صوت: كل النغمات
 * (وكل هذا بعد تفعيل المستخدم لزر «الصوت» في إعداداته.)
 */
export function shouldPlayChime(type: AlertType, next: "good" | "warning" | "danger" | "neutral"): boolean {
  if (type === "silent") return false;
  if (type === "light") return next === "warning" || next === "good";
  return next === "warning" || next === "danger" || next === "good";
}
