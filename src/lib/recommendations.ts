import type { Exercise } from "../data/exercises";
import { AREA_LABELS } from "../data/exercises";
import { PROBLEM_INFO, type PostureProblem } from "./postureProblems";

import { lazyTr, tr } from "../i18n";
/**
 * ربط مشكلة الوضعية بتمارين من جدول exercises (المفعّلة فقط).
 * القاعدة: ما نعرض إلا تمارين من نفس منطقة المشكلة (رقبة ↔ رقبة، كتفين ↔ كتفين، ظهر ↔ ظهر).
 * الترتيب والسبب مكتوبان هنا، والتمرين نفسه (الاسم، المدة، الصورة) يجي من القاعدة.
 */

export interface Recommendation {
  exercise: Exercise;
  reason: string;
}

interface Pick {
  id: string;
  reason: string;
}

const PICKS: Record<PostureProblem, Pick[]> = lazyTr({
  forward_head: [
    { id: "chin-tuck", reason: "يعلّمك إرجاع الرأس للخلف فوق الكتفين، وهذا عكس وضعية الرأس المتقدم." },
    { id: "neck-side-stretch", reason: "يرخي عضلات الرقبة الجانبية اللي تتشد لما يبقى الرأس متقدم مدة طويلة." },
  ],
  neck_tilt: [
    { id: "neck-side-stretch", reason: "يمدّد جانبي الرقبة بالتساوي، وهو الأنسب لما يميل الرأس لجهة واحدة." },
    { id: "chin-tuck", reason: "يساعدك تعيد الرأس لمنتصفه فوق الكتفين." },
  ],
  rounded_shoulders: [
    { id: "scapular-retraction", reason: "يرجّع الكتفين للخلف ويقابل تقدّمهما للأمام." },
    { id: "shoulder-rolls", reason: "يرخي الكتفين المشدودين ويحرّكهما لموضع أخف." },
  ],
  uneven_shoulders: [
    { id: "shoulder-rolls", reason: "يرخي الكتف المرتفع ويحرّك الكتفين معًا فيرجعان لمستوى أقرب." },
    { id: "scapular-retraction", reason: "يوازن شد الكتفين ويقلل الميل لجهة واحدة." },
  ],
  back_slouch: [
    { id: "thoracic-extension", reason: "يفتح الصدر ويرفع أعلى الظهر، وهو عكس الانحناء للأمام." },
    { id: "seated-cat-cow", reason: "يحرّك الظهر بلطف بعد جلوس ثابت طويل." },
  ],
});

const MAX_RECOMMENDATIONS = 3;

export function recommendExercises(problem: PostureProblem | null, exercises: Exercise[]): Recommendation[] {
  if (!problem) return [];
  const area = PROBLEM_INFO[problem].area;
  // تمارين مفعّلة من نفس المنطقة فقط — لا نقترح شيئًا من منطقة ثانية أبدًا
  const pool = exercises.filter((e) => e.enabled && e.area === area);
  const out: Recommendation[] = [];

  for (const pick of PICKS[problem]) {
    const ex = pool.find((e) => e.id === pick.id);
    if (ex) out.push({ exercise: ex, reason: pick.reason });
  }
  // تمارين أخرى من نفس المنطقة (مثلًا مخصصة من الأدمن) بسبب عام
  for (const ex of pool) {
    if (out.length >= MAX_RECOMMENDATIONS) break;
    if (out.some((r) => r.exercise.id === ex.id)) continue;
    out.push({ exercise: ex, reason: tr("تمرين مفعّل لمنطقة {area} نفسها.", { area: AREA_LABELS[area] }) });
  }
  return out.slice(0, MAX_RECOMMENDATIONS);
}
