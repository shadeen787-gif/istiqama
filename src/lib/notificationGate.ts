import type { PostureLevel } from "./postureAnalysis";
import type { PostureProblem } from "./postureProblems";

/**
 * يقرر هل نرسل إشعارًا الآن؟ (منطق نقي).
 *  - فقط عند الأصفر أو الأحمر.
 *  - لكل «نوبة انحراف» (من أول انحراف حتى العودة للأخضر) إشعار واحد لكل مشكلة،
 *    ويُسمح بإشعار ثانٍ مرة واحدة فقط لو تصاعدت الحالة من أصفر إلى أحمر.
 *  - لو رجعت للأخضر ثم انحرفت من جديد بنفس المشكلة، يُرسل إشعار جديد بشرط مرور
 *    `minGapMs` (دقيقة) من آخر إشعار لنفس المشكلة، حتى لا يتكرر مع التذبذب.
 *  - مشكلة مختلفة تُرسل مباشرة.
 */
export const NOTIFY_MIN_GAP_MS = 60 * 1000;

export class NotificationGate {
  private readonly minGapMs: number;
  private lastAt = new Map<PostureProblem, number>();
  private episode = new Map<PostureProblem, PostureLevel>();

  constructor(minGapMs: number = NOTIFY_MIN_GAP_MS) {
    this.minGapMs = minGapMs;
  }

  /** نرجع للأخضر: تنتهي النوبة الحالية. */
  endEpisode(): void {
    this.episode.clear();
  }

  shouldNotify(problem: PostureProblem | null, level: PostureLevel, now: number): boolean {
    if (!problem) return false;
    if (level === "good") {
      this.endEpisode();
      return false;
    }
    const sent = this.episode.get(problem);
    if (sent === "danger") return false;
    if (sent === "warning") {
      if (level !== "danger") return false;
    } else {
      const last = this.lastAt.get(problem);
      if (last != null && now - last < this.minGapMs) return false;
    }
    this.episode.set(problem, level);
    this.lastAt.set(problem, now);
    return true;
  }

  reset(): void {
    this.lastAt.clear();
    this.episode.clear();
  }
}
