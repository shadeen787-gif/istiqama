
import { tr } from "../i18n";
/** دوال تحقق نصية: ترجع رسالة خطأ بالعربي، أو null لو القيمة سليمة. */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(value: string): string | null {
  const v = value.trim();
  if (!v) return tr("أدخل البريد الإلكتروني");
  if (v.length > 254 || !EMAIL_RE.test(v)) return tr("صيغة البريد الإلكتروني غير صحيحة");
  return null;
}

/** 8 خانات على الأقل، فيها حرف ورقم. (الحد الأعلى 72 لأن هذا حد Supabase/bcrypt) */
export function validatePassword(value: string): string | null {
  if (!value) return tr("أدخل كلمة المرور");
  if (value.length < 8) return tr("كلمة المرور يجب ألا تقل عن 8 خانات");
  if (value.length > 72) return tr("كلمة المرور طويلة جدًا (الحد الأقصى 72 خانة)");
  if (!/\p{L}/u.test(value)) return tr("كلمة المرور يجب أن تحتوي على حرف واحد على الأقل");
  if (!/\d/.test(value)) return tr("كلمة المرور يجب أن تحتوي على رقم واحد على الأقل");
  return null;
}

export function validateName(value: string): string | null {
  const v = value.trim();
  if (!v) return tr("أدخل اسمك");
  if (v.length > 60) return tr("الاسم طويل جدًا (الحد الأقصى 60 حرفًا)");
  return null;
}

/** العمر اختياري (فاضي = بدون عمر)، وإذا انكتب لازم يكون رقم صحيح بين 10 و 100. */
export function validateAge(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (!/^\d+$/.test(v)) return tr("العمر يجب أن يكون رقمًا صحيحًا");
  const n = Number(v);
  if (n < 10 || n > 100) return tr("العمر يجب أن يكون بين 10 و 100");
  return null;
}

/** يحوّل نص العمر إلى رقم أو null. استدعها بعد validateAge. */
export function parseAge(value: string): number | null {
  const v = value.trim();
  return v ? Number(v) : null;
}
