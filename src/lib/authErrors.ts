
import { tr } from "../i18n";
/** يحوّل أخطاء Supabase Auth إلى رسائل عربية واضحة. */

interface AuthLikeError {
  message?: string;
  code?: string;
  name?: string;
  status?: number;
}

export const GENERIC_ERROR = "حدث خطأ غير متوقع، حاول مرة أخرى";
export const NETWORK_ERROR = "تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى";
export const NOT_CONFIGURED_ERROR = "لم يتم ضبط الاتصال بقاعدة البيانات (ملف .env). تواصل مع مسؤول النظام";

export function translateAuthError(error: unknown): string {
  const e = (error ?? {}) as AuthLikeError;
  const code = (e.code ?? "").toLowerCase();
  const msg = (e.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) {
    return tr("البريد الإلكتروني أو كلمة المرور غير صحيحة");
  }
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
    return tr("لم يتم تأكيد بريدك الإلكتروني بعد. افتح رابط التأكيد المرسل إلى بريدك ثم سجّل دخولك");
  }
  if (code === "user_already_exists" || code === "email_exists" || msg.includes("already registered")) {
    return tr("هذا البريد الإلكتروني مسجّل مسبقًا. جرّب تسجيل الدخول");
  }
  if (code === "weak_password" || msg.includes("password should be")) {
    return tr("كلمة المرور ضعيفة. استخدم 8 خانات على الأقل تحتوي على حروف وأرقام");
  }
  if (code === "same_password" || msg.includes("different from the old password")) {
    return tr("كلمة المرور الجديدة يجب أن تختلف عن القديمة");
  }
  if (code === "user_banned") {
    return tr("تم إيقاف هذا الحساب. تواصل مع مسؤول النظام");
  }
  if (code === "signup_disabled") {
    return tr("التسجيل غير متاح حاليًا");
  }
  if (
    code === "over_request_rate_limit" ||
    code === "over_email_send_rate_limit" ||
    e.status === 429 ||
    msg.includes("rate limit") ||
    msg.includes("security purposes")
  ) {
    return tr("محاولات كثيرة خلال وقت قصير. انتظر دقيقة ثم حاول مرة أخرى");
  }
  if (
    code === "session_not_found" ||
    code === "otp_expired" ||
    e.name === "AuthSessionMissingError" ||
    msg.includes("auth session missing") ||
    msg.includes("expired")
  ) {
    return tr("انتهت صلاحية الرابط أو الجلسة. اطلب رابطًا جديدًا");
  }
  if (e.name === "AuthRetryableFetchError" || msg.includes("failed to fetch") || msg.includes("network")) {
    return tr(NETWORK_ERROR);
  }
  return tr(GENERIC_ERROR);
}
