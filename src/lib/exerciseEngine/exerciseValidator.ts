import { VISIBILITY_MIN, type FrameMetrics } from "./geometry.ts";
import type { CameraView } from "./types.ts";

/**
 * Camera validation of exercise repetitions.
 *
 * Each exercise defines ONE movement signal computed against the user's own start pose
 * (captured when they hold still), so nothing depends on fixed joint angles. A repetition
 * only counts after the signal (1) leaves the start pose in the right direction, (2) reaches
 * the target range, (3) holds there when the exercise requires it and (4) returns to the start.
 * The target range is personal: after the first valid reps it adapts to ~70 % of the user's
 * own typical range, never below the minimum movement the camera can tell apart from noise.
 */

export type ExerciseState =
  | "READY"
  | "DETECTING_START"
  | "MOVEMENT_IN_PROGRESS"
  | "VALID_REPETITION"
  | "RETURN_TO_START"
  | "NEXT_REPETITION"
  | "COMPLETED"
  | "LOW_CONFIDENCE"
  | "PAUSED"
  | "CANCELLED";

export type ExerciseFeedback =
  | "holdStart"
  | "begin"
  | "moving"
  | "hold"
  | "good"
  | "returnToStart"
  | "incomplete"
  | "notVisible"
  | "wrongAngle"
  | "unverifiable"
  | "completed"
  | "paused";

export interface ExerciseSpec {
  id: string;
  targetReps: number;
  /** Minimum detectable movement per camera angle; views missing here can't validate this exercise. */
  minAmplitude: Partial<Record<CameraView, number>>;
  /** How long the target position must be held (ms). */
  holdMs: number;
  /** Movement must reach both +target and −target (e.g. cat-cow). */
  twoPhase?: boolean;
  /** Positive = moving the right way. null = not measurable in this frame. */
  signal: (m: FrameMetrics, ref: FrameMetrics) => number | null;
}

function rel(a: number | null, b: number | null) {
  return a != null && b != null && b !== 0 ? (a - b) / b : null;
}

function diff(a: number | null, b: number | null) {
  return a != null && b != null ? a - b : null;
}

export const EXERCISE_SPECS: Record<string, ExerciseSpec> = {
  "chin-tuck": {
    id: "chin-tuck",
    targetReps: 6,
    minAmplitude: { front: 0.035, oblique: 0.045, side: 0.08 },
    holdMs: 1000,
    signal(m, ref) {
      if (m.view === "side") return diff(ref.earOffset, m.earOffset);
      // head moves back → it looks smaller next to the shoulders
      const shrink = rel(ref.headScale, m.headScale);
      if (shrink == null) return null;
      // just looking down is not a chin tuck
      const nod = diff(m.headPitch, ref.headPitch) ?? 0;
      return nod > 0.3 ? 0 : shrink;
    },
  },
  "neck-side-stretch": {
    id: "neck-side-stretch",
    targetReps: 6,
    minAmplitude: { front: 10 },
    holdMs: 2000,
    signal(m, ref) {
      const head = diff(m.headRoll, ref.headRoll);
      if (head == null) return null;
      // leaning the whole upper body sideways is not a neck stretch
      const shoulders = diff(m.shoulderRoll, ref.shoulderRoll) ?? 0;
      return Math.abs(head - shoulders);
    },
  },
  "shoulder-rolls": {
    id: "shoulder-rolls",
    targetReps: 8,
    minAmplitude: { front: 0.05, oblique: 0.06 },
    holdMs: 0,
    signal(m, ref) {
      if (m.shoulderMidY == null || ref.shoulderMidY == null || !ref.shoulderWidth) return null;
      const shoulderRise = (ref.shoulderMidY - m.shoulderMidY) / ref.shoulderWidth;
      // sitting up straighter raises the head too — only the shoulders' own lift counts
      const headRise = m.headMidY != null && ref.headMidY != null ? (ref.headMidY - m.headMidY) / ref.shoulderWidth : 0;
      return shoulderRise - Math.max(0, headRise);
    },
  },
  "scapular-retraction": {
    id: "scapular-retraction",
    targetReps: 8,
    minAmplitude: { front: 0.05 },
    holdMs: 1000,
    signal(m, ref) {
      // shoulders travel away from the camera: they look narrower next to the head and
      // MediaPipe's relative depth increases
      const narrower = rel(m.headScale, ref.headScale);
      const deeper = diff(m.shoulderDepth, ref.shoulderDepth);
      if (narrower == null) return null;
      // pushing the head forward fakes both cues — reject it
      const neckDrop = rel(ref.neckRatio, m.neckRatio) ?? 0;
      const pitch = diff(m.headPitch, ref.headPitch) ?? 0;
      if (neckDrop > 0.08 || pitch > 0.15) return 0;
      return deeper == null ? narrower : (narrower + deeper) / 2;
    },
  },
  "thoracic-extension": {
    id: "thoracic-extension",
    targetReps: 6,
    minAmplitude: { front: 0.05, oblique: 0.06, side: 6 },
    holdMs: 1500,
    signal(m, ref) {
      if (m.view === "side") return diff(ref.trunkAngle, m.trunkAngle);
      if (m.headMidY == null || ref.headMidY == null || !ref.shoulderWidth) return null;
      const headRise = (ref.headMidY - m.headMidY) / ref.shoulderWidth;
      const headBack = rel(ref.headScale, m.headScale) ?? 0;
      return headRise + 0.5 * Math.max(0, headBack);
    },
  },
  "seated-cat-cow": {
    id: "seated-cat-cow",
    targetReps: 6,
    minAmplitude: { front: 0.06, oblique: 0.07, side: 5 },
    holdMs: 0,
    twoPhase: true,
    signal(m, ref) {
      if (m.view === "side") return diff(ref.trunkAngle, m.trunkAngle) ?? diff(m.neckAngle, ref.neckAngle);
      if (m.noseY == null || ref.noseY == null || m.shoulderMidY == null || ref.shoulderMidY == null || !ref.shoulderWidth) {
        return null;
      }
      // extension lifts the head away from the shoulder line, flexion brings it down toward it
      return (m.shoulderMidY - m.noseY - (ref.shoulderMidY - ref.noseY)) / ref.shoulderWidth;
    },
  },
};

export function isCameraVerifiable(id: string) {
  return id in EXERCISE_SPECS;
}

export interface ExerciseSnapshot {
  state: ExerciseState;
  feedback: ExerciseFeedback;
  validReps: number;
  targetReps: number;
  incompleteAttempts: number;
  /** 0–1: how far the current movement is toward the target range. */
  progress: number;
  /** The camera could not tell this movement apart from noise / never saw a usable start pose. */
  unverifiable: boolean;
  lowConfidenceMs: number;
  elapsedMs: number;
}

const START_WINDOW_MS = 1200;
const LOW_CONFIDENCE_AFTER_MS = 600;
const UNVERIFIABLE_AFTER_MS = 20000;
const REP_TIMEOUT_MS = 15000;
const STICKY_MS = 2200;
const AVG_KEYS = [
  "shoulderWidth",
  "neckRatio",
  "headScale",
  "headPitch",
  "headRoll",
  "shoulderRoll",
  "shoulderMidY",
  "headMidY",
  "noseY",
  "shoulderDepth",
  "torsoRatio",
  "neckAngle",
  "earOffset",
  "trunkAngle",
] as const;

function averageMetrics(list: FrameMetrics[]): FrameMetrics {
  const out: FrameMetrics = { ...list[list.length - 1] };
  for (const key of AVG_KEYS) {
    const values = list.map((m) => m[key]).filter((v): v is number => typeof v === "number");
    out[key] = values.length === list.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  }
  return out;
}

function blendMetrics(a: FrameMetrics, b: FrameMetrics, w: number): FrameMetrics {
  const out: FrameMetrics = { ...a };
  for (const key of AVG_KEYS) {
    const va = a[key];
    const vb = b[key];
    if (va != null && vb != null) out[key] = va + w * (vb - va);
  }
  return out;
}

export class ExerciseValidator {
  readonly spec: ExerciseSpec;
  private state: ExerciseState = "READY";
  private stateBeforePause: ExerciseState = "READY";
  private ref: FrameMetrics | null = null;
  private startBuffer: { m: FrameMetrics; t: number }[] = [];
  private detectingSince: number | null = null;
  private startedAt: number | null = null;
  private lastAt: number | null = null;
  private lowSince: number | null = null;
  private lowConfidenceMs = 0;
  private pausedMs = 0;
  private pausedAt: number | null = null;
  private everHadRef = false;
  private unverifiable = false;
  private validReps = 0;
  private incompleteAttempts = 0;
  private repPeak = 0;
  private repStart = 0;
  private holdSince: number | null = null;
  private reachedPos = false;
  private reachedNeg = false;
  private progress = 0;
  private sticky: { key: ExerciseFeedback; until: number } | null = null;
  private feedback: ExerciseFeedback = "holdStart";
  private readonly personalAmplitude: number | null;
  readonly peaks: number[] = [];

  constructor(spec: ExerciseSpec, personalAmplitude: number | null = null) {
    this.spec = spec;
    this.personalAmplitude = personalAmplitude;
  }

  private target(view: CameraView) {
    const min = this.spec.minAmplitude[view] ?? Infinity;
    if (this.personalAmplitude == null) return min;
    return Math.min(min * 2.5, Math.max(min, this.personalAmplitude * 0.7));
  }

  pause(now: number) {
    if (this.isFinished() || this.state === "PAUSED") return;
    this.stateBeforePause = this.state;
    this.state = "PAUSED";
    this.pausedAt = now;
    this.feedback = "paused";
  }

  resume(now: number) {
    if (this.state !== "PAUSED") return;
    if (this.pausedAt != null) this.pausedMs += now - this.pausedAt;
    this.pausedAt = null;
    // the user may have moved — re-read the start pose before counting again
    this.state = this.stateBeforePause === "READY" ? "READY" : "DETECTING_START";
    this.startBuffer = [];
    this.detectingSince = now;
    this.resetRep();
  }

  cancel() {
    if (!this.isFinished()) this.state = "CANCELLED";
  }

  isFinished() {
    return this.state === "COMPLETED" || this.state === "CANCELLED";
  }

  private resetRep() {
    this.repPeak = 0;
    this.holdSince = null;
    this.reachedPos = false;
    this.reachedNeg = false;
    this.progress = 0;
  }

  private say(key: ExerciseFeedback, now: number, sticky = false) {
    if (sticky) this.sticky = { key, until: now + STICKY_MS };
    this.feedback = key;
  }

  update(m: FrameMetrics | null, now: number): ExerciseSnapshot {
    this.startedAt ??= now;
    const dt = this.lastAt == null ? 0 : now - this.lastAt;
    this.lastAt = now;
    if (this.isFinished() || this.state === "PAUSED") return this.snapshot(now);

    const usable = !!m && m.confidence >= VISIBILITY_MIN && this.spec.minAmplitude[m.view] != null;
    if (!usable) {
      this.lowSince ??= now;
      this.lowConfidenceMs += dt;
      if (now - this.lowSince >= LOW_CONFIDENCE_AFTER_MS && this.state !== "LOW_CONFIDENCE") {
        // a partially done repetition is discarded, never counted
        this.state = "LOW_CONFIDENCE";
        this.resetRep();
      }
      if (this.state === "LOW_CONFIDENCE" || this.state === "READY") {
        this.say(m && this.spec.minAmplitude[m.view] == null ? "wrongAngle" : "notVisible", now);
      }
      if (!this.everHadRef && now - this.startedAt - this.pausedMs > UNVERIFIABLE_AFTER_MS) this.unverifiable = true;
      return this.snapshot(now);
    }
    this.lowSince = null;
    const frame = m!;

    if (this.state === "READY" || this.state === "LOW_CONFIDENCE") {
      this.state = "DETECTING_START";
      this.startBuffer = [];
      this.detectingSince = now;
    }

    if (this.state === "DETECTING_START") {
      this.startBuffer.push({ m: frame, t: now });
      while (this.startBuffer.length && now - this.startBuffer[0].t > START_WINDOW_MS) this.startBuffer.shift();
      this.say("holdStart", now);
      const span = this.startBuffer.length ? now - this.startBuffer[0].t : 0;
      if (span >= START_WINDOW_MS * 0.9 && this.startBuffer.length >= 4) {
        const candidate = averageMetrics(this.startBuffer.map((b) => b.m));
        const values = this.startBuffer.map((b) => this.spec.signal(b.m, candidate)).filter((v): v is number => v != null);
        const target = this.target(frame.view);
        const mean = values.reduce((a, b) => a + b, 0) / (values.length || 1);
        const noise = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length || 1));
        if (values.length >= 4 && noise * 3 < target * 0.8) {
          this.ref = candidate;
          this.everHadRef = true;
          this.state = "NEXT_REPETITION";
          this.say("begin", now);
        } else if (now - (this.detectingSince ?? now) > 8000) {
          // the reading jitters as much as the movement itself — we can't validate it honestly
          this.unverifiable = !this.everHadRef;
        }
      }
      if (!this.everHadRef && now - this.startedAt - this.pausedMs > UNVERIFIABLE_AFTER_MS) this.unverifiable = true;
      return this.snapshot(now);
    }

    const raw = this.spec.signal(frame, this.ref!);
    if (raw == null) {
      this.say("notVisible", now);
      return this.snapshot(now);
    }
    const target = this.target(frame.view);
    const startThr = target * 0.35;
    const returnThr = target * 0.3;
    const mag = this.spec.twoPhase ? Math.abs(raw) : raw;
    this.progress = Math.max(0, Math.min(1, mag / target));

    switch (this.state) {
      case "NEXT_REPETITION": {
        if (Math.abs(raw) < returnThr) this.ref = blendMetrics(this.ref!, frame, 0.02); // follow slow drift at rest
        if (mag >= startThr) {
          this.state = "MOVEMENT_IN_PROGRESS";
          this.resetRep();
          this.repStart = now;
          this.say("moving", now);
        } else if (!this.sticky || now > this.sticky.until) {
          this.say("begin", now);
        }
        break;
      }
      case "MOVEMENT_IN_PROGRESS": {
        this.repPeak = Math.max(this.repPeak, mag);
        let valid = false;
        if (this.spec.twoPhase) {
          if (raw >= target) this.reachedPos = true;
          if (raw <= -target) this.reachedNeg = true;
          valid = this.reachedPos && this.reachedNeg;
          this.say("moving", now);
        } else if (raw >= target) {
          this.holdSince ??= now;
          if (now - this.holdSince >= this.spec.holdMs) valid = true;
          else this.say("hold", now);
        } else {
          if (raw < target * 0.9) this.holdSince = null;
          this.say("moving", now);
        }

        if (valid) {
          this.state = "VALID_REPETITION";
          this.say("returnToStart", now);
        } else if (mag < returnThr || now - this.repStart > REP_TIMEOUT_MS) {
          // went back without finishing — not counted
          this.incompleteAttempts += 1;
          this.state = mag < returnThr ? "NEXT_REPETITION" : "RETURN_TO_START";
          this.repPeak = 0;
          this.say("incomplete", now, true);
        }
        break;
      }
      case "VALID_REPETITION":
      case "RETURN_TO_START": {
        const counted = this.state === "VALID_REPETITION";
        if (counted) this.state = "RETURN_TO_START";
        if (this.repPeak > 0) this.say("returnToStart", now);
        if (mag < returnThr) {
          if (this.repPeak > 0) {
            this.validReps += 1;
            this.peaks.push(this.repPeak);
            if (this.validReps >= this.spec.targetReps) {
              this.state = "COMPLETED";
              this.say("completed", now);
              break;
            }
            this.say("good", now, true);
          }
          this.resetRep();
          this.state = "NEXT_REPETITION";
        }
        break;
      }
    }
    return this.snapshot(now);
  }

  snapshot(now: number): ExerciseSnapshot {
    let feedback = this.feedback;
    if (this.sticky && now <= this.sticky.until && (feedback === "begin" || feedback === "moving")) feedback = this.sticky.key;
    if (this.unverifiable && this.validReps === 0 && this.state !== "PAUSED" && !this.isFinished()) feedback = "unverifiable";
    if (this.state === "COMPLETED") feedback = "completed";
    return {
      state: this.state,
      feedback,
      validReps: this.validReps,
      targetReps: this.spec.targetReps,
      incompleteAttempts: this.incompleteAttempts,
      progress: this.progress,
      unverifiable: this.unverifiable,
      lowConfidenceMs: this.lowConfidenceMs,
      elapsedMs: this.startedAt == null ? 0 : now - this.startedAt - this.pausedMs - (this.pausedAt != null ? now - this.pausedAt : 0),
    };
  }
}
