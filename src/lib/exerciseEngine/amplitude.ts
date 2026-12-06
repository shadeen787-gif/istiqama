/** مدى حركة المستخدم الشخصي لكل تمرين (يُحفظ على جهازه فقط) — يتكيّف الهدف معه بعد أول تكرارات صحيحة. */
const RANGES_KEY = "istiqamah-exercise-ranges";

/** وسيط آخر قمم تكرارات صحيحة للمستخدم (يحتاج 3 قمم على الأقل). */
export function loadPersonalAmplitude(exerciseId: string): number | null {
  try {
    const all = JSON.parse(localStorage.getItem(RANGES_KEY) ?? "{}") as Record<string, number[]>;
    const peaks = all[exerciseId];
    if (!Array.isArray(peaks) || peaks.length < 3) return null;
    const s = [...peaks].sort((a, b) => a - b);
    return s[s.length >> 1];
  } catch {
    return null;
  }
}

export function savePersonalAmplitude(exerciseId: string, peaks: number[]) {
  if (!peaks.length) return;
  try {
    const all = JSON.parse(localStorage.getItem(RANGES_KEY) ?? "{}") as Record<string, number[]>;
    all[exerciseId] = [...(all[exerciseId] ?? []), ...peaks].slice(-10);
    localStorage.setItem(RANGES_KEY, JSON.stringify(all));
  } catch {
    /* التخزين غير متاح — نتجاهل */
  }
}
