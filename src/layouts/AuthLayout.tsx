import type { ReactNode } from "react";
import { GlowBackground } from "../components/GlowBackground/GlowBackground";
import styles from "./AuthLayout.module.css";

import { tr } from "../i18n";
interface AuthLayoutProps {
  children: ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className={styles.screen}>
      <GlowBackground />
      <div className={styles.card}>{children}</div>
      <p className={styles.caption}>{tr("الاستقامة ليست ثباتًا، بل تصحيح مستمر وهادئ.")}</p>
    </div>
  );
}
