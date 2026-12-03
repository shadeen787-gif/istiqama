import { supabase } from "./supabase";
import { DEFAULT_RULES, normalizeRules, rulesToRow, type AppRules } from "./rules";
import {
  IMAGE_TYPES,
  newCustomId,
  rowToExercise,
  storagePathFromUrl,
  validateImageFile,
  type ExerciseRow,
} from "./exerciseLogic";
import type { Exercise, ExerciseArea } from "../data/exercises";

import { tr } from "../i18n";
/** قراءة/كتابة قواعد التدخل والتمارين في Supabase. الـ RLS يحدد من يقدر يقرأ ومن يعدّل. */

const EXERCISE_COLS =
  "id, name, area, duration_sec, reps, cue, trigger_text, success_text, enabled, is_custom, image_url, sort_order";
const BUCKET = "exercise-images";

// ------------------------------------------------------------ القواعد

/** يرمي خطأ لو فشل (تستخدمه صفحة الأدمن). */
export async function loadRules(): Promise<AppRules> {
  const { data, error } = await supabase
    .from("app_rules")
    .select("warning_sec, alert_sec, repeat_count, idle_min, alert_type")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("rules-missing");
  return normalizeRules(data);
}

/** للمراقبة: لا يرمي أبدًا — لو فشل نستخدم القيم الافتراضية حتى ما تتوقف الجلسة. */
export async function loadRulesOrDefaults(): Promise<AppRules> {
  try {
    return await loadRules();
  } catch (e) {
    console.warn("[rules] تعذّر جلب القواعد، نستخدم الافتراضية", e);
    return DEFAULT_RULES;
  }
}

export async function saveRules(rules: AppRules): Promise<void> {
  const { data, error } = await supabase.from("app_rules").update(rulesToRow(rules)).eq("id", 1).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("no-row-updated");
}

// ------------------------------------------------------------ التمارين

/**
 * يرجّع التمارين مرتبة. المستخدم العادي يرجع له المفعّل فقط (الـ RLS)،
 * والأدمن يرجع له الكل (المعطّل يظهر عنده بـ enabled = false).
 */
export async function loadExercises(): Promise<Exercise[]> {
  const { data, error } = await supabase
    .from("exercises")
    .select(EXERCISE_COLS)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as ExerciseRow[]).map(rowToExercise);
}

export async function setExerciseEnabled(id: string, enabled: boolean): Promise<void> {
  const { data, error } = await supabase.from("exercises").update({ enabled }).eq("id", id).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("no-row-updated");
}

export interface NewExerciseInput {
  name: string;
  area: ExerciseArea;
  durationSec: number;
  reps: string;
  trigger: string;
  successThreshold: string;
  image: File | null;
}

/** يرفع الصورة (لو فيه) ثم يضيف التمرين. لو فشلت الإضافة نحذف الصورة المرفوعة. */
export async function createCustomExercise(input: NewExerciseInput): Promise<void> {
  const id = newCustomId();
  let imageUrl: string | null = null;
  let uploadedPath: string | null = null;

  if (input.image) {
    const problem = validateImageFile(input.image);
    if (problem) throw new Error(`bad-image:${problem}`);
    uploadedPath = `${id}.${IMAGE_TYPES[input.image.type]}`;
    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(uploadedPath, input.image, { contentType: input.image.type, upsert: false });
    if (upErr) throw upErr;
    imageUrl = supabase.storage.from(BUCKET).getPublicUrl(uploadedPath).data.publicUrl;
  }

  const { error } = await supabase.from("exercises").insert({
    id,
    name: input.name.trim(),
    area: input.area,
    duration_sec: input.durationSec,
    reps: input.reps.trim() || tr("٦ تكرارات"),
    cue: input.trigger.trim(),
    trigger_text: input.trigger.trim() || tr("يُحدَّد لاحقًا"),
    success_text: input.successThreshold.trim() || tr("يُحدَّد لاحقًا"),
    is_custom: true,
    enabled: true,
    image_url: imageUrl,
  });
  if (error) {
    if (uploadedPath) await supabase.storage.from(BUCKET).remove([uploadedPath]).catch(() => undefined);
    throw error;
  }
}

export async function deleteCustomExercise(ex: Pick<Exercise, "id" | "imageUrl">): Promise<void> {
  const { data, error } = await supabase.from("exercises").delete().eq("id", ex.id).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("no-row-updated");
  const path = storagePathFromUrl(ex.imageUrl);
  if (path) await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
}
