import { AREA_LABELS, type Exercise, type ExerciseArea } from "../data/exercises";

import { tr } from "../i18n";
/** صف التمرين كما يجي من جدول exercises. */
export interface ExerciseRow {
  id: string;
  name: string;
  area: string;
  duration_sec: number;
  reps: string;
  cue: string;
  trigger_text: string;
  success_text: string;
  enabled: boolean;
  is_custom: boolean;
  image_url: string | null;
  sort_order: number;
}

const AREAS = Object.keys(AREA_LABELS) as ExerciseArea[];

export function rowToExercise(r: ExerciseRow): Exercise {
  const area: ExerciseArea = AREAS.includes(r.area as ExerciseArea) ? (r.area as ExerciseArea) : "activation";
  return {
    id: r.id,
    name: tr(r.name), // التمارين الأساسية لها ترجمة، والمخصصة تظهر كما كتبها الأدمن
    area,
    areaLabel: AREA_LABELS[area],
    duration: Math.max(1, r.duration_sec),
    reps: tr(r.reps),
    cue: tr(r.cue),
    trigger: tr(r.trigger_text),
    successThreshold: tr(r.success_text),
    enabled: r.enabled,
    isCustom: r.is_custom,
    imageUrl: r.image_url,
  };
}

/** التمارين المتاحة للمستخدم = المفعّلة فقط. */
export function enabledOnly(list: Exercise[]): Exercise[] {
  return list.filter((e) => e.enabled);
}

/** معرّف جديد للتمرين المخصص (حروف إنجليزية صغيرة وأرقام وشرطة). */
export function newCustomId(now: number = Date.now(), rand: number = Math.random()): string {
  return `custom-${now.toString(36)}${Math.floor(rand * 36 ** 3)
    .toString(36)
    .padStart(3, "0")}`;
}

export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

/** رسالة خطأ لو الملف مو صورة مقبولة، أو null لو سليم. */
export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES[file.type]) return tr("الصورة لازم تكون JPG أو PNG أو WebP أو GIF");
  if (file.size > IMAGE_MAX_BYTES) return tr("حجم الصورة أكبر من 2 ميجا");
  return null;
}

const BUCKET = "exercise-images";

/** اسم الملف داخل المخزن من الرابط العام (أو null لو الرابط مو من مخزننا). */
export function storagePathFromUrl(url: string | null): string | null {
  if (!url) return null;
  const marker = `/${BUCKET}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  const path = decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
  return path || null;
}
