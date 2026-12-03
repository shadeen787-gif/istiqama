import { useId, useState, type InputHTMLAttributes } from "react";
import styles from "./Input.module.css";
import { IconEye, IconEyeOff } from "../Icons/Icons";

import { tr } from "../../i18n";
interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  /** رسالة خطأ تحت الحقل (اختياري — بدونها الشكل يبقى كما هو). */
  error?: string;
}

export function Input({ label, hint, error, id, className, type, ...rest }: InputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const isPassword = type === "password";
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={fieldId}>
        {label}
      </label>
      <div className={styles.inputWrap}>
        <input
          id={fieldId}
          type={isPassword ? (visible ? "text" : "password") : type}
          className={[styles.input, isPassword ? styles.hasIconEnd : "", error ? styles.invalid : "", className]
            .filter(Boolean)
            .join(" ")}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? tr("إخفاء كلمة المرور") : tr("إظهار كلمة المرور")}
          >
            {visible ? <IconEyeOff size={19} /> : <IconEye size={19} />}
          </button>
        )}
      </div>
      {error ? (
        <span id={`${fieldId}-error`} className={styles.error} role="alert">
          {error}
        </span>
      ) : (
        hint && <span className={styles.hint}>{hint}</span>
      )}
    </div>
  );
}
