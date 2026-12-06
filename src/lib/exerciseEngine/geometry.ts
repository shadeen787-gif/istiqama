import type { CameraView, Landmarks, Point } from "./types.ts";

/**
 * Turns one frame of pose landmarks into scale-invariant posture measurements.
 *
 * Everything is computed in "image-height units" (x is multiplied by the aspect ratio) so
 * angles are real angles, and every length is divided by a body length measured in the same
 * frame, so moving closer to / farther from the camera doesn't read as a posture change.
 * A measurement is null whenever the landmarks it depends on aren't reliably visible —
 * callers must never treat "null" as "deviation".
 */

export const LM = {
  nose: 0,
  leftEye: 2,
  rightEye: 5,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftHip: 23,
  rightHip: 24,
} as const;

/** Minimum per-landmark visibility before we trust it. */
export const VISIBILITY_MIN = 0.6;

export type HeadRef = "ears" | "eyes";

export interface FrameMetrics {
  view: CameraView;
  /** Lowest visibility among the landmarks this frame depends on (0–1). */
  confidence: number;
  headRef: HeadRef | null;

  // ---- front / oblique measurements ----
  /** Shoulder-to-shoulder distance (image-height units). */
  shoulderWidth: number | null;
  /** Vertical head→shoulder distance ÷ shoulder width. Drops when the head moves forward/down. */
  neckRatio: number | null;
  /** Head width ÷ shoulder width. Grows when the head moves toward the camera (protrusion). */
  headScale: number | null;
  /** Nose below the ear/eye line ÷ head width. Grows when looking down (neck flexion). */
  headPitch: number | null;
  /** Head roll in degrees (positive = tilted toward the person's left). */
  headRoll: number | null;
  /** Shoulder-line roll in degrees (positive = left shoulder lower). */
  shoulderRoll: number | null;
  /** Shoulder midpoint height in the image (image-height units, grows downward). */
  shoulderMidY: number | null;
  /** Head midpoint height in the image. */
  headMidY: number | null;
  /** Nose height in the image. */
  noseY: number | null;
  /** (shoulder z − nose z) ÷ shoulder width — MediaPipe's relative depth, coarse. */
  shoulderDepth: number | null;
  /** Hip→shoulder vertical length ÷ shoulder width (only when hips are visible). */
  torsoRatio: number | null;

  // ---- side-view measurements ----
  /** Angle of the ear→shoulder line above horizontal (craniovertebral-angle proxy), degrees. */
  neckAngle: number | null;
  /** Horizontal ear-ahead-of-shoulder offset ÷ ear→shoulder length. */
  earOffset: number | null;
  /** Shoulder→hip line angle from vertical, degrees (positive = leaning forward). */
  trunkAngle: number | null;
}

function vis(p: Point | undefined): number {
  if (!p) return 0;
  return p.visibility ?? 1;
}

function ok(p: Point | undefined): p is Point {
  return vis(p) >= VISIBILITY_MIN;
}

const DEG = 180 / Math.PI;

/** Shoulder-spread boundaries between camera angles. */
export const VIEW_FRONT_MIN = 1.4;
export const VIEW_SIDE_MAX = 0.8;
/**
 * How far past a boundary the spread must go before an already-known view changes.
 * Landmark jitter moves the spread by a few hundredths per frame, so a person sitting
 * near a boundary would otherwise flip views every frame (and restart calibration).
 */
export const VIEW_HYSTERESIS = 0.15;

function viewFromSpread(spread: number, previous?: CameraView | null): CameraView {
  const raw: CameraView = spread >= VIEW_FRONT_MIN ? "front" : spread < VIEW_SIDE_MAX ? "side" : "oblique";
  if (!previous || previous === raw) return raw;
  const H = VIEW_HYSTERESIS;
  if (previous === "front" && raw === "oblique" && spread >= VIEW_FRONT_MIN - H) return "front";
  if (previous === "oblique" && raw === "front" && spread < VIEW_FRONT_MIN + H) return "oblique";
  if (previous === "oblique" && raw === "side" && spread >= VIEW_SIDE_MAX - H) return "oblique";
  if (previous === "side" && raw === "oblique" && spread < VIEW_SIDE_MAX + H) return "side";
  return raw;
}

/**
 * Classifies the camera angle from the shoulder spread relative to the neck height.
 * Facing the camera, the shoulders span ~2–3× the head→shoulder height; from the side
 * they nearly overlap.
 * @param previous the view already in use (last frame / calibration) — keeps it stable near a boundary
 */
export function classifyView(lm: Landmarks, aspect: number, previous?: CameraView | null): CameraView | null {
  const ls = lm[LM.leftShoulder];
  const rs = lm[LM.rightShoulder];
  const bothShoulders = ok(ls) && ok(rs);
  const nose = lm[LM.nose];

  if (bothShoulders) {
    const width = Math.hypot((ls.x - rs.x) * aspect, ls.y - rs.y);
    const midY = (ls.y + rs.y) / 2;
    const head = headPoint(lm);
    const neckH = head ? Math.abs(midY - head.y) : ok(nose) ? Math.abs(midY - nose.y) : 0;
    if (neckH <= 0) return null;
    return viewFromSpread(width / neckH, previous);
  }
  // only one shoulder trustworthy — side-on if that side's ear is visible too
  const side = pickSide(lm);
  return side ? "side" : null;
}

function headPoint(lm: Landmarks): { y: number } | null {
  const le = lm[LM.leftEar];
  const re = lm[LM.rightEar];
  if (ok(le) && ok(re)) return { y: (le.y + re.y) / 2 };
  const ly = lm[LM.leftEye];
  const ry = lm[LM.rightEye];
  if (ok(ly) && ok(ry)) return { y: (ly.y + ry.y) / 2 };
  return null;
}

/** For side views: the body side facing the camera (ear + shoulder both visible). */
function pickSide(lm: Landmarks): "left" | "right" | null {
  const l = Math.min(vis(lm[LM.leftEar]), vis(lm[LM.leftShoulder]));
  const r = Math.min(vis(lm[LM.rightEar]), vis(lm[LM.rightShoulder]));
  const best = Math.max(l, r);
  if (best < VISIBILITY_MIN) return null;
  return l >= r ? "left" : "right";
}

function emptyMetrics(view: CameraView): FrameMetrics {
  return {
    view,
    confidence: 0,
    headRef: null,
    shoulderWidth: null,
    neckRatio: null,
    headScale: null,
    headPitch: null,
    headRoll: null,
    shoulderRoll: null,
    shoulderMidY: null,
    headMidY: null,
    noseY: null,
    shoulderDepth: null,
    torsoRatio: null,
    neckAngle: null,
    earOffset: null,
    trunkAngle: null,
  };
}

/**
 * @param aspect video width ÷ height
 * @param preferredHeadRef keep using the same head reference chosen at calibration
 * @param previousView the view already in use, so jitter near a boundary doesn't flip it
 */
export function computeMetrics(
  lm: Landmarks | undefined,
  aspect: number,
  preferredHeadRef?: HeadRef | null,
  previousView?: CameraView | null
): FrameMetrics | null {
  if (!lm || lm.length < 25) return null;
  const view = classifyView(lm, aspect, previousView);
  if (!view) return null;
  const m = emptyMetrics(view);
  const X = (p: Point) => p.x * aspect;

  if (view === "side") {
    const side = pickSide(lm);
    if (!side) return null;
    const ear = side === "left" ? lm[LM.leftEar] : lm[LM.rightEar];
    const sh = side === "left" ? lm[LM.leftShoulder] : lm[LM.rightShoulder];
    const hip = side === "left" ? lm[LM.leftHip] : lm[LM.rightHip];
    const nose = lm[LM.nose];
    m.confidence = Math.min(vis(ear), vis(sh));
    // the nose tells us which way the person faces in the image
    const facing = ok(nose) ? Math.sign(X(nose) - X(ear)) || 1 : 1;
    const dx = (X(ear) - X(sh)) * facing; // > 0 when the ear is ahead of the shoulder
    const dy = sh.y - ear.y; // > 0 when the ear is above the shoulder
    const len = Math.hypot(dx, dy) || 1e-6;
    // ~90° with the ear straight above the shoulder; shrinks as the head drifts forward
    m.neckAngle = Math.atan2(dy, dx) * DEG;
    m.earOffset = dx / len;
    m.shoulderMidY = sh.y;
    m.headMidY = ear.y;
    m.noseY = ok(nose) ? nose.y : null;
    if (ok(hip)) {
      const tx = (X(sh) - X(hip)) * facing;
      const ty = hip.y - sh.y;
      if (ty > 0) m.trunkAngle = Math.atan2(tx, ty) * DEG;
    }
    return m;
  }

  const ls = lm[LM.leftShoulder];
  const rs = lm[LM.rightShoulder];
  if (!ok(ls) || !ok(rs)) return null;

  const le = lm[LM.leftEar];
  const re = lm[LM.rightEar];
  const ly = lm[LM.leftEye];
  const ry = lm[LM.rightEye];
  const earsOk = ok(le) && ok(re);
  const eyesOk = ok(ly) && ok(ry);
  let headRef: HeadRef | null = null;
  if (preferredHeadRef === "ears") headRef = earsOk ? "ears" : null;
  else if (preferredHeadRef === "eyes") headRef = eyesOk ? "eyes" : null;
  else headRef = earsOk ? "ears" : eyesOk ? "eyes" : null;
  if (!headRef) return null;

  const hl = headRef === "ears" ? le : ly;
  const hr = headRef === "ears" ? re : ry;
  const nose = lm[LM.nose];

  const shoulderWidth = Math.hypot(X(ls) - X(rs), ls.y - rs.y);
  const headWidth = Math.hypot(X(hl) - X(hr), hl.y - hr.y);
  if (shoulderWidth < 1e-4 || headWidth < 1e-4) return null;

  const shoulderMidY = (ls.y + rs.y) / 2;
  const headMidY = (hl.y + hr.y) / 2;

  m.headRef = headRef;
  m.confidence = Math.min(vis(ls), vis(rs), vis(hl), vis(hr));
  m.shoulderWidth = shoulderWidth;
  m.shoulderMidY = shoulderMidY;
  m.headMidY = headMidY;
  m.neckRatio = (shoulderMidY - headMidY) / shoulderWidth;
  m.headScale = headWidth / shoulderWidth;

  // In raw (unmirrored) camera coordinates the person's left side appears on the image right,
  // so the vector right→left points in +x. Positive roll = left side lower.
  m.headRoll = Math.atan2(hl.y - hr.y, X(hl) - X(hr)) * DEG;
  m.shoulderRoll = Math.atan2(ls.y - rs.y, X(ls) - X(rs)) * DEG;

  if (ok(nose)) {
    m.noseY = nose.y;
    m.headPitch = (nose.y - headMidY) / headWidth;
    m.shoulderDepth = ((ls.z + rs.z) / 2 - nose.z) / shoulderWidth;
  }

  const lh = lm[LM.leftHip];
  const rh = lm[LM.rightHip];
  if (ok(lh) && ok(rh)) {
    const hipMidY = (lh.y + rh.y) / 2;
    if (hipMidY > shoulderMidY) m.torsoRatio = (hipMidY - shoulderMidY) / shoulderWidth;
  }

  return m;
}
