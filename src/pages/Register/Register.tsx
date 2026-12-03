import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Input } from "../../components/Input/Input";
import { Button } from "../../components/Button/Button";
import { Alert } from "../../components/Alert/Alert";
import { IconMail } from "../../components/Icons/Icons";
import { useAuth } from "../../context/AuthContext";
import { parseAge, validateAge, validateEmail, validateName, validatePassword } from "../../lib/validation";
import logo from "../../assets/logo.png";
import styles from "../../layouts/AuthLayout.module.css";

import { tr } from "../../i18n";
type Errors = Partial<Record<"name" | "email" | "password" | "confirm" | "age", string>>;

export function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [age, setAge] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const { register, user, loading } = useAuth();
  const navigate = useNavigate();

  if (!loading && user && !confirmationSent) {
    return <Navigate to={user.role === "admin" ? "/admin" : "/"} replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const next: Errors = {
      name: validateName(name) ?? undefined,
      email: validateEmail(email) ?? undefined,
      password: validatePassword(password) ?? undefined,
      confirm: !confirm ? tr("أكّد كلمة المرور") : password !== confirm ? tr("كلمتا المرور غير متطابقتين") : undefined,
      age: validateAge(age) ?? undefined,
    };
    setErrors(next);
    setFormError("");
    if (Object.values(next).some(Boolean)) return;

    setSubmitting(true);
    const result = await register({ name, email, password, age: parseAge(age) });
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    if (result.needsEmailConfirmation) {
      setConfirmationSent(true);
      return;
    }
    navigate(result.role === "admin" ? "/admin" : "/", { replace: true });
  }

  if (confirmationSent) {
    return (
      <AuthLayout>
        <img src={logo} alt={tr("استقامة")} className={styles.logo} />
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
          <h1 className={styles.title}>{tr("تفقّد بريدك لتأكيد الحساب")}</h1>
          <p className={styles.subtitle}>
            {tr("أرسلنا رابط التأكيد إلى")} <b style={{ color: "var(--color-text)" }}>{email.trim()}</b>{tr(". افتحه ثم سجّل دخولك.")}
          </p>
        </motion.div>
        <p className={styles.footerNote}>
          <Link to="/login" className={styles.link}>{tr("الذهاب لتسجيل الدخول")}</Link>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <img src={logo} alt={tr("استقامة")} className={styles.logo} />
      <h1 className={styles.title}>{tr("إنشاء حساب جديد")}</h1>
      <p className={styles.subtitle}>{tr("دقيقتان، ولا نطلب منك أكثر من اللازم.")}</p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <Input
          label={tr("الاسم")}
          placeholder={tr("اسمك")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          error={errors.name}
          required
        />
        <Input
          label={tr("البريد الإلكتروني")}
          type="email"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          error={errors.email}
          required
        />
        <Input
          label={tr("كلمة المرور")}
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          hint={tr("8 خانات على الأقل، وتحتوي على حرف ورقم")}
          error={errors.password}
          required
        />
        <Input
          label={tr("تأكيد كلمة المرور")}
          type="password"
          placeholder="••••••••"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          error={errors.confirm}
          required
        />
        <Input
          label={tr("العمر (اختياري)")}
          type="number"
          placeholder={tr("مثال: 29")}
          value={age}
          onChange={(e) => setAge(e.target.value)}
          min={10}
          max={100}
          error={errors.age}
        />
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Button type="submit" fullWidth size="lg" disabled={submitting}>
          {submitting ? tr("جارٍ إنشاء الحساب...") : tr("إنشاء الحساب")}
        </Button>
      </form>

      <p className={styles.footerNote}>
        {tr("عندك حساب بالفعل؟")} <Link to="/login" className={styles.link}>{tr("تسجيل الدخول")}</Link>
      </p>
    </AuthLayout>
  );
}
