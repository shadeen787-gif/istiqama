import { GlowBackground } from "../GlowBackground/GlowBackground";
import styles from "./PageLoader.module.css";

import { tr } from "../../i18n";
/** شاشة تحميل بنفس خلفية صفحات الدخول، تظهر أثناء التحقق من الجلسة والصلاحيات. */
export function PageLoader({ label = tr("جارٍ التحميل...") }: { label?: string }) {
  return (
    <div className={styles.screen} role="status" aria-live="polite">
      <GlowBackground />
      <div className={styles.box}>
        <span className={styles.spinner} aria-hidden="true" />
        <p className={styles.label}>{label}</p>
      </div>
    </div>
  );
}
