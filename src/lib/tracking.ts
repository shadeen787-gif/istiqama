import { supabase } from "./supabase";
import type { AreaKey, EventType } from "./adminStats";

import { tr } from "../i18n";
/**
 * كتابة بيانات الاستخدام في Supabase — أرقام ونصوص قصيرة فقط، لا صور ولا فيديو أبدًا.
 * أي فشل (انقطاع نت مثلًا) يُسجَّل في الكونسول فقط ولا يوقف المراقبة أو التمرين.
 */

export interface SessionPayload {
  startedAt: Date;
  durationSec: number;
  goodSec: number;
  warningSec: number;
  dangerSec: number;
  alerts: number;
  neckAlerts: number;
  shoulderAlerts: number;
  firstDeviationSec: number | null;
}

function warn(what: string, error: unknown) {
  console.warn(`[tracking] تعذّر حفظ ${what}`, error);
}

export async function saveSession(userId: string, s: SessionPayload): Promise<void> {
  try {
    const { error } = await supabase.from("sessions").insert({
      user_id: userId,
      started_at: s.startedAt.toISOString(),
      duration_sec: s.durationSec,
      good_sec: s.goodSec,
      warning_sec: s.warningSec,
      danger_sec: s.dangerSec,
      alerts: s.alerts,
      neck_alerts: s.neckAlerts,
      shoulder_alerts: s.shoulderAlerts,
      first_deviation_sec: s.firstDeviationSec,
    });
    if (error) warn(tr("الجلسة"), error);
  } catch (e) {
    warn(tr("الجلسة"), e);
  }
}

export function recordEvent(userId: string | null, type: EventType, area: AreaKey | null): void {
  if (!userId) return;
  void (async () => {
    try {
      const { error } = await supabase.from("events").insert({ user_id: userId, type, area });
      if (error) warn(tr("الحدث"), error);
    } catch (e) {
      warn(tr("الحدث"), e);
    }
  })();
}

export async function saveExerciseCompletion(
  userId: string,
  c: { exerciseId: string; completedCorrectly: boolean; repsDone: number },
): Promise<void> {
  try {
    const { error } = await supabase.from("exercise_completions").insert({
      user_id: userId,
      exercise_id: c.exerciseId,
      completed_correctly: c.completedCorrectly,
      reps_done: c.repsDone,
    });
    if (error) warn(tr("التمرين"), error);
  } catch (e) {
    warn(tr("التمرين"), e);
  }
}

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** يستخرج عدد التكرارات من نص مثل «٦ تكرارات» أو «دورة واحدة» (الافتراضي 1). */
export function parseReps(reps: string): number {
  const latin = reps.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
  const m = latin.match(/\d+/);
  const n = m ? Number(m[0]) : 1;
  return Math.min(Math.max(n, 0), 1000);
}
