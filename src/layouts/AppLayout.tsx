import type { ReactNode } from "react";
import { Navigation } from "../components/Navigation/Navigation";
import styles from "./AppLayout.module.css";

export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.wrap}>
      <Navigation />
      <main className={styles.content}>{children}</main>
    </div>
  );
}
