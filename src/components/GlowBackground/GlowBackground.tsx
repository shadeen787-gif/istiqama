import styles from "./GlowBackground.module.css";

export function GlowBackground() {
  return (
    <div className={styles.bg} aria-hidden="true">
      <span className={`${styles.blob} ${styles.blob1}`} />
      <span className={`${styles.blob} ${styles.blob2}`} />
      <span className={`${styles.blob} ${styles.blob3}`} />
      <span className={styles.grain} />
    </div>
  );
}
