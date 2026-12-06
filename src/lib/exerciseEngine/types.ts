/** Shared, framework-free types for the posture + exercise engines. */

export interface Point {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

/** MediaPipe Pose's 33 landmarks, normalized image coordinates. */
export type Landmarks = Point[];

export type CameraView = "front" | "oblique" | "side";
