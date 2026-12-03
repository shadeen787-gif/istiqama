import type { ReactNode } from "react";
import { Card } from "../Card/Card";
import styles from "./StatCard.module.css";

interface StatCardProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  delta?: { text: string; positive: boolean };
}

export function StatCard({ icon, label, value, delta }: StatCardProps) {
  return (
    <Card className={styles.card}>
      <div className={styles.top}>
        <span className={styles.icon}>{icon}</span>
        {delta && (
          <span className={styles.delta} data-positive={delta.positive}>
            {delta.text}
          </span>
        )}
      </div>
      <div>
        <div className={styles.label}>{label}</div>
        <div className={`${styles.value} numeral`}>{value}</div>
      </div>
    </Card>
  );
}
