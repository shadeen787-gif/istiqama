import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

import { lazyTr } from "../i18n";
/**
 * الجزء المشترك بين «المراقبة» و«مدرّب التمارين»: إعداد الكاميرا ونموذج MediaPipe PoseLandmarker.
 * كان مكتوبًا داخل usePostureDetection، ونقلناه هنا حتى لا يتكرر.
 *
 * النموذج: MediaPipe PoseLandmarker (نسخة lite، float16) — يستخرج 33 نقطة للجسم من الصورة.
 * هذا نموذج لتحديد المفاصل فقط، وليس نموذج تصنيف: صحة الحركة نفسها تُحسب بقواعد هندسية في exerciseCheckers.ts.
 */

export const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
export const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task";

export { VISIBILITY_MIN, landmarkOk, type PoseLandmark } from "./poseTypes";

export type CameraErrorKind = "denied" | "not-found" | "in-use" | "unsupported" | "model" | "lost" | "unknown";

export const CAMERA_ERROR_MESSAGE: Record<CameraErrorKind, string> = lazyTr({
  denied: "تحتاج تسمح للكاميرا: اضغط على أيقونة القفل بجانب رابط الموقع واختر «السماح»، ثم أعد المحاولة.",
  "not-found": "ما لقينا كاميرا متصلة بجهازك. وصّل كاميرا أو كمّل بالمؤقت.",
  "in-use": "الكاميرا مستخدمة من برنامج آخر. أغلقه ثم أعد المحاولة.",
  unsupported: "متصفحك ما يدعم الكاميرا هنا (تحتاج اتصال آمن HTTPS). كمّل بالمؤقت.",
  model: "تعذّر تحميل نموذج تتبّع الجسم. تأكد من الإنترنت ثم أعد المحاولة.",
  lost: "انقطع اتصال الكاميرا أثناء التمرين. تأكد أنها متصلة ثم أعد المحاولة.",
  unknown: "ما قدرنا نشغّل الكاميرا. جرّب مرة ثانية أو كمّل بالمؤقت.",
});

export function classifyCameraError(err: unknown): CameraErrorKind {
  const name = (err as { name?: string } | null)?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") return "not-found";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "in-use";
  if (name === "TypeError") return "unsupported";
  return "unknown";
}

/** يفتح كاميرا المستخدم (الأمامية) بدقة منخفضة تكفي لتتبّع الجسم. بدون صوت. */
export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    const e = new Error("unsupported");
    e.name = "TypeError";
    throw e;
  }
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 360 } },
    audio: false,
  });
}

/** يحمّل نموذج PoseLandmarker. نجرّب المعالج الرسومي (GPU) أولًا ثم المعالج العادي (CPU) لو فشل. */
export async function createPoseLandmarker(): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(WASM_BASE);
  const make = (delegate: "GPU" | "CPU") =>
    PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO",
      numPoses: 1,
    });
  try {
    return await make("GPU");
  } catch {
    return await make("CPU");
  }
}
