
import { lazyTr, tr } from "../i18n";
/**
 * حسابات لوحة الأدمن — دوال نقية (بدون أي اتصال بقاعدة البيانات) تأخذ الصفوف
 * الحقيقية من Supabase وتحسب منها كل رقم يظهر في الصفحات. لا توجد أي أرقام ثابتة هنا.
 */

export type UserStatus = "active" | "inactive";
export type EventType = "warning" | "alert" | "exercise" | "improved";
export type AreaKey = "neck" | "shoulders" | "back" | "activation";

export interface ProfileRow {
  id: string;
  name: string;
  email: string;
  age: number | null;
  status: UserStatus;
  created_at: string;
}

export interface SessionRow {
  id?: string;
  user_id: string;
  started_at: string;
  duration_sec: number;
  good_sec: number;
  warning_sec: number;
  danger_sec: number;
  alerts: number;
  neck_alerts: number;
  shoulder_alerts: number;
  first_deviation_sec: number | null;
}

export interface EventRow {
  id?: string;
  user_id: string;
  type: EventType;
  area: AreaKey | null;
  created_at: string;
}

export interface CompletionRow {
  id?: string;
  user_id: string;
  exercise_id: string;
  completed_correctly: boolean;
  reps_done: number;
  created_at: string;
}

export interface AdminDataset {
  profiles: ProfileRow[];
  sessions: SessionRow[];
  events: EventRow[];
  completions: CompletionRow[];
}

export const AREA_LABEL: Record<AreaKey, string> = lazyTr({
  neck: "الرقبة",
  shoulders: "الكتفين",
  back: "الظهر",
  activation: "التنشيط",
});

export const LOG_TYPE_META: Record<EventType, { label: string; tone: "warning" | "danger" | "info" | "success" }> = lazyTr({
  warning: { label: "مؤشر أصفر", tone: "warning" },
  alert: { label: "تنبيه", tone: "danger" },
  exercise: { label: "تمرين", tone: "info" },
  improved: { label: "تحسّن", tone: "success" },
});

/** التنبيه يُعتبر «مُستجابًا له» لو أكمل المستخدم تمرينًا صحيحًا خلال هذه المدة بعده. */
export const RESPONSE_WINDOW_MS = 15 * 60 * 1000;

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** التنبيهات = الأحداث الصفراء والحمراء (نفس ما يسمعه المستخدم كتنبيه أثناء المراقبة). */
export function isAlertEvent(e: EventRow): boolean {
  return e.type === "warning" || e.type === "alert";
}

export function countSessionsToday(sessions: SessionRow[], now: Date = new Date()): number {
  const from = startOfDay(now).getTime();
  return sessions.filter((s) => new Date(s.started_at).getTime() >= from).length;
}

/** متوسط الوقت (بالثواني) قبل أول انحراف، على الجلسات التي حدث فيها انحراف فقط. */
export function avgFirstDeviationSec(sessions: SessionRow[]): number | null {
  const values = sessions.map((s) => s.first_deviation_sec).filter((v): v is number => v != null);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export interface ResponseRate {
  /** نسبة مئوية صحيحة، أو null لو ما فيه تنبيهات أصلًا. */
  rate: number | null;
  alerts: number;
  responded: number;
}

/**
 * نسبة الاستجابة للتنبيهات = التنبيهات التي أعقبها تمرين مكتمل (completed_correctly)
 * من نفس المستخدم خلال RESPONSE_WINDOW_MS ÷ كل التنبيهات.
 */
export function alertResponseRate(events: EventRow[], completions: CompletionRow[]): ResponseRate {
  const byUser = new Map<string, number[]>();
  for (const c of completions) {
    if (!c.completed_correctly) continue;
    const list = byUser.get(c.user_id) ?? [];
    list.push(new Date(c.created_at).getTime());
    byUser.set(c.user_id, list);
  }

  let alerts = 0;
  let responded = 0;
  for (const e of events) {
    if (!isAlertEvent(e)) continue;
    alerts += 1;
    const t = new Date(e.created_at).getTime();
    const times = byUser.get(e.user_id);
    if (times?.some((c) => c >= t && c <= t + RESPONSE_WINDOW_MS)) responded += 1;
  }
  return { rate: alerts === 0 ? null : Math.round((responded / alerts) * 100), alerts, responded };
}

export interface AreaShare {
  area: AreaKey;
  count: number;
  pct: number;
}

/** أكثر الأخطاء تكرارًا: توزيع تنبيهات الرقبة والكتفين من الجلسات المسجّلة. */
export function areaBreakdown(sessions: SessionRow[]): AreaShare[] {
  const neck = sessions.reduce((sum, s) => sum + s.neck_alerts, 0);
  const shoulders = sessions.reduce((sum, s) => sum + s.shoulder_alerts, 0);
  const total = neck + shoulders;
  if (total === 0) return [];
  return (
    [
      { area: "neck", count: neck },
      { area: "shoulders", count: shoulders },
    ] as { area: AreaKey; count: number }[]
  )
    .filter((a) => a.count > 0)
    .sort((a, b) => b.count - a.count)
    .map((a) => ({ ...a, pct: Math.round((a.count / total) * 100) }));
}

/** الجزء الأكثر تأثرًا في جلسة واحدة (أو null لو ما صار انحراف). */
export function sessionArea(s: Pick<SessionRow, "neck_alerts" | "shoulder_alerts">): AreaKey | null {
  if (s.neck_alerts === 0 && s.shoulder_alerts === 0) return null;
  return s.neck_alerts >= s.shoulder_alerts ? "neck" : "shoulders";
}

export interface UserStats {
  sessions: number;
  avgFirstDeviationSec: number | null;
  alerts: number;
  dominantArea: AreaKey | null;
  exercisesCompleted: number;
  responseRate: number | null;
}

export function statsForUser(
  sessions: SessionRow[],
  events: EventRow[],
  completions: CompletionRow[],
): UserStats {
  return {
    sessions: sessions.length,
    avgFirstDeviationSec: avgFirstDeviationSec(sessions),
    alerts: sessions.reduce((sum, s) => sum + s.alerts, 0),
    dominantArea: areaBreakdown(sessions)[0]?.area ?? null,
    exercisesCompleted: completions.filter((c) => c.completed_correctly).length,
    responseRate: alertResponseRate(events, completions).rate,
  };
}

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return map;
}

/** إحصاءات كل مستخدم (خريطة id → UserStats) لجدول المستخدمين. */
export function statsByUser(data: AdminDataset): Map<string, UserStats> {
  const s = groupBy(data.sessions, (r) => r.user_id);
  const e = groupBy(data.events, (r) => r.user_id);
  const c = groupBy(data.completions, (r) => r.user_id);
  const out = new Map<string, UserStats>();
  for (const p of data.profiles) {
    out.set(p.id, statsForUser(s.get(p.id) ?? [], e.get(p.id) ?? [], c.get(p.id) ?? []));
  }
  return out;
}

export interface LogEntry {
  id: string;
  date: string;
  type: EventType;
  area: AreaKey | null;
  userId: string;
  userName: string;
}

export function toLogEntries(events: EventRow[], names: Map<string, string>): LogEntry[] {
  return events
    .map((e, i) => ({
      id: e.id ?? `evt-${i}`,
      date: e.created_at,
      type: e.type,
      area: e.area,
      userId: e.user_id,
      userName: names.get(e.user_id) ?? tr("مستخدم"),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export interface Overview {
  totalUsers: number;
  sessionsToday: number;
  avgFirstDeviationSec: number | null;
  response: ResponseRate;
  areas: AreaShare[];
  recent: LogEntry[];
  hasAnyData: boolean;
}

export function buildOverview(data: AdminDataset, now: Date = new Date()): Overview {
  const names = new Map(data.profiles.map((p) => [p.id, p.name]));
  return {
    totalUsers: data.profiles.length,
    sessionsToday: countSessionsToday(data.sessions, now),
    avgFirstDeviationSec: avgFirstDeviationSec(data.sessions),
    response: alertResponseRate(data.events, data.completions),
    areas: areaBreakdown(data.sessions),
    recent: toLogEntries(data.events, names).slice(0, 6),
    hasAnyData: data.sessions.length + data.events.length + data.completions.length > 0,
  };
}

/** مدة للعرض: «45 ث» أو «7 د» أو «3.5 د» — أو «—» لو ما فيه بيانات. */
export function formatDuration(sec: number | null, long = false): string {
  if (sec == null) return "—";
  if (sec < 60) return `${Math.round(sec)} ${long ? tr("ثانية") : tr("ث")}`;
  const min = sec / 60;
  const shown = min < 10 ? Math.round(min * 10) / 10 : Math.round(min);
  return `${shown} ${long ? tr("دقيقة") : tr("د")}`;
}
