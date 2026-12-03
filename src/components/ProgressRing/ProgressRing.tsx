import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { motion } from "framer-motion";
import styles from "./ProgressRing.module.css";

export type RingState = "good" | "warning" | "danger" | "neutral";

interface ProgressRingProps {
  size?: number;
  strokeWidth?: number;
  state?: RingState;
  /** 0–100. Omit for ambient "breathing" mode (monitoring). Provide for determinate countdowns (exercise). */
  value?: number;
  children?: ReactNode;
  className?: string;
}

const STATE_COLOR: Record<RingState, string> = {
  good: "var(--color-success)",
  warning: "var(--color-warning)",
  danger: "var(--color-danger)",
  neutral: "var(--color-primary)",
};

const BREATHE_SCALE: Record<RingState, number[]> = {
  good: [1, 1.025, 1],
  warning: [1, 1.02, 1],
  danger: [1, 1.015, 1],
  neutral: [1, 1, 1],
};

const BREATHE_DURATION: Record<RingState, number> = {
  good: 4.2,
  warning: 3.2,
  danger: 2.6,
  neutral: 4,
};

export function ProgressRing({
  size = 220,
  strokeWidth = 14,
  state = "neutral",
  value,
  children,
  className,
}: ProgressRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const isDeterminate = typeof value === "number";
  const offset = isDeterminate ? circumference - (Math.min(100, Math.max(0, value!)) / 100) * circumference : 0;

  const [pingKey, setPingKey] = useState(0);
  const prevState = useRef(state);
  useEffect(() => {
    if (prevState.current !== "danger" && state === "danger") {
      setPingKey((k) => k + 1);
    }
    prevState.current = state;
  }, [state]);

  const style = { "--ring-color": STATE_COLOR[state] } as CSSProperties;

  return (
    <div className={[styles.wrapper, className].filter(Boolean).join(" ")} style={{ ...style, width: size, height: size }}>
      <div className={styles.glow} />
      {pingKey > 0 && <span key={pingKey} className={styles.ping} />}
      <motion.svg
        className={styles.svg}
        width={size}
        height={size}
        animate={isDeterminate ? undefined : { scale: BREATHE_SCALE[state] }}
        transition={
          isDeterminate
            ? undefined
            : { duration: BREATHE_DURATION[state], repeat: Infinity, ease: "easeInOut" }
        }
      >
        <circle className={styles.track} cx={size / 2} cy={size / 2} r={radius} strokeWidth={strokeWidth} />
        <circle
          className={styles.indicator}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={isDeterminate ? offset : circumference * 0.06}
        />
      </motion.svg>
      <div className={styles.center}>{children}</div>
    </div>
  );
}
