import { motion } from "framer-motion";
import styles from "./SegmentedControl.module.css";

interface Option {
  value: string;
  label: string;
}

interface SegmentedControlProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  name: string;
}

export function SegmentedControl({ options, value, onChange, name }: SegmentedControlProps) {
  return (
    <div className={styles.group} role="radiogroup">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            className={styles.option}
            data-active={active}
            onClick={() => onChange(opt.value)}
          >
            {active && (
              <motion.span
                layoutId={`segmented-pill-${name}`}
                className={styles.pill}
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className={styles.label}>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
