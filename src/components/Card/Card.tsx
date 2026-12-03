import type { HTMLAttributes } from "react";
import styles from "./Card.module.css";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  flat?: boolean;
}

export function Card({ interactive, flat, className, children, ...rest }: CardProps) {
  const classes = [styles.card, interactive ? styles.interactive : "", flat ? styles.flat : "", className]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
