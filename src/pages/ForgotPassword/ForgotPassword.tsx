import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Input } from "../../components/Input/Input";
import { Button } from "../../components/Button/Button";
import { Alert } from "../../components/Alert/Alert";
import { useAuth } from "../../context/AuthContext";
import { validateEmail } from "../../lib/validation";
import { IconMail } from "../../components/Icons/Icons";
import logo from "../../assets/logo.png";
import styles from "../../layouts/AuthLayout.module.css";

import { tr } from "../../i18n";
export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { requestPasswordReset } = useAuth();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const eErr = validateEmail(email) ?? "";
    setEmailError(eErr);
    setFormError("");
    if (eErr) return;

    setSubmitting(true);
    const result = await requestPasswordReset(email);
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSent(true);
  }

  return (
    <AuthLayout>
      <img src={logo} alt={tr("استقامة")} className={styles.logo} />

      {!sent ? (
        <>
          <h1 className={styles.title}>{tr("نسيت كلمة المرور؟")}</h1>
          <p className={styles.subtitle}>{tr("أدخل بريدك الإلكتروني وبنرسل لك رابط لإعادة تعيين كلمة المرور.")}</p>

          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <Input
              label={tr("البريد الإلكتروني")}
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              error={emailError}
              required
            />
            {formError && <Alert tone="danger">{formError}</Alert>}
            <Button type="submit" fullWidth size="lg" disabled={submitting}>
              {submitting ? tr("جارٍ الإرسال...") : tr("إرسال رابط إعادة التعيين")}
            </Button>
          </form>
        </>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          style={{ textAlign: "center" }}
        >
          <span
            style={{
              display: "inline-flex",
              width: 56,
              height: 56,
              borderRadius: "50%",
              background: "var(--color-success-bg)",
              color: "var(--color-success)",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "var(--space-6)",
            }}
          >
            <IconMail size={24} />
          </span>
          <h1 className={styles.title}>{tr("تفقّد بريدك")}</h1>
          <p className={styles.subtitle}>
            {tr("أرسلنا رابط إعادة التعيين إلى")} <b style={{ color: "var(--color-text)" }}>{email.trim() || tr("بريدك")}</b>{tr(". افتحه خلال الدقائق القادمة. (إن لم يصلك، تأكد من مجلد الرسائل غير المرغوبة.)")}
          </p>
        </motion.div>
      )}

      <p className={styles.footerNote}>
        {tr("تذكّرت كلمة المرور؟")} <Link to="/login" className={styles.link}>{tr("تسجيل الدخول")}</Link>
      </p>
    </AuthLayout>
  );
}
