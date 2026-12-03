import type { ReactNode } from "react";
import styles from "./Badge.module.css";

type Tone = "success" | "warning" | "danger" | "neutral" | "info";

interface BadgeProps {
  tone?: Tone;
  dot?: boolean;
  children: ReactNode;
}

export function Badge({ tone = "neutral", dot = true, children }: BadgeProps) {
  return (
    <span className={`${styles.badge} ${styles[tone]}`}>
      {dot && <span className={styles.dot} />}
      {children}
    </span>
  );
}
