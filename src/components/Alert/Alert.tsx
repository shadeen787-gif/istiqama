import type { ReactNode } from "react";
import styles from "./Alert.module.css";

interface AlertProps {
  tone?: "info" | "success" | "warning" | "danger";
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Alert({ tone = "info", icon, children, className }: AlertProps) {
  return (
    <div className={[styles.alert, styles[tone], className].filter(Boolean).join(" ")}>
      {icon && <span className={styles.icon}>{icon}</span>}
      <span>{children}</span>
    </div>
  );
}
