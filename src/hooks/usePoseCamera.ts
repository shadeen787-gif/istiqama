import { useCallback, useEffect, useRef, useState } from "react";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { classifyCameraError, createPoseLandmarker, openCamera, type CameraErrorKind } from "../lib/poseCamera";
import { landmarkOk, type PoseLandmark } from "../lib/poseTypes";
import { startTicker } from "../lib/backgroundTicker";

/**
 * هوك مشترك: يشغّل الكاميرا + نموذج PoseLandmarker، ويرسم الهيكل فوق الفيديو على canvas،
 * ويستدعي onFrame بنقاط الجسم (أو null لو ما ظهر أحد) مع كل إطار يُحلَّل.
 *
 * العرض مقلوب أفقيًا (مثل المرآة) بالـ CSS فقط؛ النقاط نفسها تبقى بإحداثيات الصورة الأصلية،
 * وكلا الـ video والـ canvas ينقلبان معًا فيتطابق الرسم مع الصورة.
 */

export type PoseCameraStatus = "off" | "requesting" | "loading" | "running" | "error";

export type SkeletonTone = "neutral" | "good" | "adjust";

interface Options {
  enabled: boolean;
  /** يُستدعى مع كل إطار جديد. landmarks = 33 نقطة بإحداثيات 0..1، أو null لو ما انكشف جسم. */
  onFrame?: (landmarks: PoseLandmark[] | null, nowMs: number, aspect?: number) => void;
  /** لون الهيكل حسب حالة التمرين. */
  tone?: SkeletonTone;
  /** أقصى عدد إطارات تحليل بالثانية. */
  fps?: number;
  /**
   * "raf" (الافتراضي): يتوقف لما التبويب يختفي — يناسب صفحة التمرين.
   * "timer": مؤقت داخل Worker يستمر والتبويب بالخلفية — تحتاجه المراقبة عشان التنبيهات والإشعارات.
   */
  scheduler?: "raf" | "timer";
}

// وصلات الجسم المرسومة (فهارس نقاط MediaPipe Pose): الوجه، الكتفين، الذراعين، الجذع، الرجلين
const CONNECTIONS: [number, number][] = [
  [7, 0], [0, 8], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];
const DRAW_POINTS = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

function cssColor(name: string, fallback: string): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  } catch {
    return fallback;
  }
}

function toneColor(tone: SkeletonTone): string {
  if (tone === "good") return cssColor("--color-success", "#2fa36b");
  if (tone === "adjust") return cssColor("--color-warning", "#e0a030");
  return cssColor("--color-primary", "#0a8f8f");
}

export function usePoseCamera({ enabled, onFrame, tone = "neutral", fps = 15, scheduler = "raf" }: Options) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onFrameRef = useRef(onFrame);
  const toneRef = useRef(tone);
  const [status, setStatus] = useState<PoseCameraStatus>("off");
  const [errorKind, setErrorKind] = useState<CameraErrorKind | null>(null);
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);
  useEffect(() => {
    toneRef.current = tone;
  }, [tone]);

  useEffect(() => {
    if (!enabled) {
      setStatus("off");
      setErrorKind(null);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let landmarker: PoseLandmarker | null = null;
    let raf = 0;
    let stopTicker: (() => void) | null = null;
    let lastRun = 0;
    let lastVideoTime = -1;
    const minGap = 1000 / fps;

    function fail(kind: CameraErrorKind) {
      if (cancelled) return;
      setErrorKind(kind);
      setStatus("error");
    }

    function draw(lm: PoseLandmark[] | null) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video || !video.videoWidth) return;
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!lm) return;

      const color = toneColor(toneRef.current);
      const w = canvas.width;
      const h = canvas.height;
      ctx.lineWidth = Math.max(2, w / 160);
      ctx.strokeStyle = color;
      ctx.lineCap = "round";
      for (const [a, b] of CONNECTIONS) {
        const p = lm[a];
        const q = lm[b];
        if (!landmarkOk(p) || !landmarkOk(q)) continue;
        ctx.beginPath();
        ctx.moveTo(p.x * w, p.y * h);
        ctx.lineTo(q.x * w, q.y * h);
        ctx.stroke();
      }
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = color;
      const r = Math.max(3, w / 110);
      for (const i of DRAW_POINTS) {
        const p = lm[i];
        if (!landmarkOk(p)) continue;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    function loop(now: number) {
      raf = requestAnimationFrame(loop);
      step(now);
    }

    function step(now: number) {
      const video = videoRef.current;
      if (!video || !landmarker || video.readyState < 2) return;
      if (scheduler === "raf" && now - lastRun < minGap) return;
      if (video.currentTime === lastVideoTime) return; // نفس الإطار السابق
      lastRun = now;
      lastVideoTime = video.currentTime;
      let lm: PoseLandmark[] | null = null;
      try {
        const result = landmarker.detectForVideo(video, now);
        lm = (result.landmarks?.[0] as PoseLandmark[] | undefined) ?? null;
      } catch (e) {
        console.warn("[pose] فشل تحليل الإطار", e);
        return;
      }
      if (!document.hidden) draw(lm); // لا نرسم والتبويب مخفي
      onFrameRef.current?.(lm, now, video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : undefined);
    }

    async function start() {
      setStatus("requesting");
      setErrorKind(null);
      try {
        stream = await openCamera();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        // انقطاع الكاميرا أثناء التمرين (فصلها أو سحب الإذن)
        stream.getVideoTracks().forEach((t) => t.addEventListener("ended", () => fail("lost")));
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        if (cancelled) return;
        setStatus("loading");
        try {
          landmarker = await createPoseLandmarker();
        } catch (e) {
          console.error("[pose] تعذّر تحميل النموذج", e);
          fail("model");
          return;
        }
        if (cancelled) {
          landmarker.close();
          landmarker = null;
          return;
        }
        setStatus("running");
        if (scheduler === "timer") stopTicker = startTicker(() => step(performance.now()), minGap);
        else raf = requestAnimationFrame(loop);
      } catch (e) {
        if (cancelled) return;
        fail(classifyCameraError(e));
      }
    }

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stopTicker?.();
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
      landmarker = null;
      const video = videoRef.current;
      if (video) video.srcObject = null;
      const canvas = canvasRef.current;
      canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [enabled, fps, scheduler, tick]);

  return { videoRef, canvasRef, status, errorKind, retry };
}
