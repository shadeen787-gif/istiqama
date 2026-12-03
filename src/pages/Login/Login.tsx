import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Input } from "../../components/Input/Input";
import { Button } from "../../components/Button/Button";
import { Alert } from "../../components/Alert/Alert";
import { useAuth } from "../../context/AuthContext";
import { validateEmail } from "../../lib/validation";
import logo from "../../assets/logo.png";
import styles from "../../layouts/AuthLayout.module.css";

import { tr } from "../../i18n";
export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;

  // لو المستخدم مسجّل دخول أصلًا، ما فيه داعي يشوف صفحة الدخول
  if (!loading && user) {
    return <Navigate to={user.role === "admin" ? "/admin" : "/"} replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const eErr = validateEmail(email) ?? "";
    const pErr = password ? "" : tr("أدخل كلمة المرور");
    setEmailError(eErr);
    setPasswordError(pErr);
    setFormError("");
    if (eErr || pErr) return;

    setSubmitting(true);
    const result = await login(email, password);
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    navigate(result.role === "admin" ? "/admin" : "/", { replace: true });
  }

  return (
    <AuthLayout>
      <img src={logo} alt={tr("استقامة")} className={styles.logo} />
      <h1 className={styles.title}>{tr("مرحبًا بك في استقامة")}</h1>
      <p className={styles.subtitle}>{tr("نساعدك تحافظ على وضعية أفضل قبل ما يتحول التعب إلى عادة.")}</p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {notice && <Alert tone="success">{notice}</Alert>}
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
        <Input
          label={tr("كلمة المرور")}
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          error={passwordError}
          required
        />
        <div className={styles.rowBetween}>
          <span />
          <Link to="/forgot-password" className={styles.link}>
            {tr("نسيت كلمة المرور؟")}
          </Link>
        </div>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Button type="submit" fullWidth size="lg" disabled={submitting}>
          {submitting ? tr("جارٍ تسجيل الدخول...") : tr("تسجيل الدخول")}
        </Button>
      </form>

      <p className={styles.footerNote}>
        {tr("ما عندك حساب؟")} <Link to="/register" className={styles.link}>{tr("إنشاء حساب")}</Link>
      </p>
    </AuthLayout>
  );
}
