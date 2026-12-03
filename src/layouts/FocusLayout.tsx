import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { IconBack, IconClose } from "../components/Icons/Icons";
import styles from "./FocusLayout.module.css";

import { tr } from "../i18n";
interface FocusLayoutProps {
  title?: string;
  exitTo?: string;
  exitIcon?: "back" | "close";
  headerEnd?: ReactNode;
  children: ReactNode;
}

export function FocusLayout({ title, exitTo = "/", exitIcon = "close", headerEnd, children }: FocusLayoutProps) {
  const navigate = useNavigate();
  return (
    <div className={styles.screen}>
      <div className={styles.topBar}>
        <button className={styles.iconBtn} onClick={() => navigate(exitTo)} aria-label={tr("خروج")}>
          {exitIcon === "back" ? <IconBack size={19} className="dir-flip" /> : <IconClose size={19} />}
        </button>
        <span className={styles.title}>{title}</span>
        {headerEnd ?? <span style={{ width: 42 }} />}
      </div>
      <div className={styles.body}>{children}</div>
    </div>
  );
}
