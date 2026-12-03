import type { ReactNode } from "react";
import { Card } from "../Card/Card";
import { Button } from "../Button/Button";
import { IconChevron } from "../Icons/Icons";
import styles from "./ExerciseCard.module.css";

import { tr } from "../../i18n";
interface ExerciseCardProps {
  icon: ReactNode;
  name: string;
  area: string;
  duration: string;
  onStart: () => void;
}

export function ExerciseCard({ icon, name, area, duration, onStart }: ExerciseCardProps) {
  return (
    <Card interactive className={styles.card} onClick={onStart}>
      <div className={styles.top}>
        <span className={styles.badge}>{icon}</span>
        <span className={styles.duration}>{duration}</span>
      </div>
      <div>
        <div className={styles.area}>{area}</div>
        <div className={styles.name}>{name}</div>
      </div>
      <Button variant="ghost" size="sm" className={styles.start} iconEnd={<IconChevron size={16} className="dir-flip" />}>
        {tr("ابدأ")}
      </Button>
    </Card>
  );
}
