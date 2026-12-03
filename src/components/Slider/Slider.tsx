import styles from "./Slider.module.css";

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  minLabel?: string;
  maxLabel?: string;
}

export function Slider({ label, value, min, max, step = 1, unit = "", onChange, minLabel, maxLabel }: SliderProps) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <span className={styles.label}>{label}</span>
        <span className={`${styles.value} numeral`}>
          {value}
          {unit}
        </span>
      </div>
      <div className={styles.trackWrap}>
        <span className={styles.track} />
        <span className={styles.fill} style={{ inlineSize: `${pct}%` }} />
        <input
          className={styles.input}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
        />
      </div>
      {(minLabel || maxLabel) && (
        <div className={styles.scaleLabels}>
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  );
}
