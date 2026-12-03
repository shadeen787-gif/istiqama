import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Input } from "../../components/Input/Input";
import { Button } from "../../components/Button/Button";
import { Alert } from "../../components/Alert/Alert";
import { PageLoader } from "../../components/PageLoader/PageLoader";
import { useAuth } from "../../context/AuthContext";
import { validatePassword } from "../../lib/validation";
import logo from "../../assets/logo.png";
import styles from "../../layouts/AuthLayout.module.css";

import { tr } from "../../i18n";
/**
 * الصفحة اللي يفتحها المستخدم من رابط الإيميل (resetPasswordForEmail).
 * Supabase يقرأ التوكن من الرابط ويفتح جلسة مؤقتة، وبعدها نسمح له يحدد كلمة مرور جديدة.
 */
export function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { hasSession, loading, updatePassword, logout } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const pErr = validatePassword(password) ?? "";
    const cErr = !confirm ? tr("أكّد كلمة المرور") : password !== confirm ? tr("كلمتا المرور غير متطابقتين") : "";
    setPasswordError(pErr);
    setConfirmError(cErr);
    setFormError("");
    if (pErr || cErr) return;

    setSubmitting(true);
    const result = await updatePassword(password);
    if (!result.ok) {
      setSubmitting(false);
      setFormError(result.error);
      return;
    }

    // نطلّعه من جلسة الاسترجاع ونرجعه لتسجيل الدخول بكلمة المرور الجديدة
    await logout();
    navigate("/login", { replace: true, state: { notice: tr("تم تغيير كلمة المرور بنجاح. سجّل دخولك بكلمة المرور الجديدة") } });
  }

  if (loading) return <PageLoader label={tr("جارٍ التحقق من الرابط...")} />;

  if (!hasSession) {
    return (
      <AuthLayout>
        <img src={logo} alt={tr("استقامة")} className={styles.logo} />
        <h1 className={styles.title}>{tr("الرابط غير صالح")}</h1>
        <p className={styles.subtitle}>{tr("انتهت صلاحية رابط إعادة التعيين أو تم استخدامه من قبل. اطلب رابطًا جديدًا.")}</p>
        <Button type="button" fullWidth size="lg" onClick={() => navigate("/forgot-password")}>
          {tr("طلب رابط جديد")}
        </Button>
        <p className={styles.footerNote}>
          <Link to="/login" className={styles.link}>{tr("العودة لتسجيل الدخول")}</Link>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <img src={logo} alt={tr("استقامة")} className={styles.logo} />
      <h1 className={styles.title}>{tr("تعيين كلمة مرور جديدة")}</h1>
      <p className={styles.subtitle}>{tr("اختر كلمة مرور قوية: 8 خانات على الأقل، وتحتوي على حرف ورقم.")}</p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <Input
          label={tr("كلمة المرور الجديدة")}
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          error={passwordError}
          required
        />
        <Input
          label={tr("تأكيد كلمة المرور")}
          type="password"
          placeholder="••••••••"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          error={confirmError}
          required
        />
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Button type="submit" fullWidth size="lg" disabled={submitting}>
          {submitting ? tr("جارٍ الحفظ...") : tr("حفظ كلمة المرور")}
        </Button>
      </form>
    </AuthLayout>
  );
}
