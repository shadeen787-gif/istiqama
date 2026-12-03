import { supabase } from "./supabase";
import { GENERIC_ERROR, NETWORK_ERROR } from "./authErrors";
import type { AdminDataset, CompletionRow, EventRow, ProfileRow, SessionRow, UserStatus } from "./adminStats";

import { tr } from "../i18n";
/**
 * قراءة بيانات لوحة الأدمن من Supabase. الـ RLS يضمن أن الأدمن فقط يرى صفوف الجميع.
 * PostgREST يرجّع 1000 صف كحد أقصى للطلب الواحد، فنقرأ على صفحات (حد أعلى 20 صفحة).
 */

const PAGE = 1000;
const MAX_PAGES = 20;

const PROFILE_COLS = "id, name, email, age, status, created_at";
const SESSION_COLS =
  "id, user_id, started_at, duration_sec, good_sec, warning_sec, danger_sec, alerts, neck_alerts, shoulder_alerts, first_deviation_sec";
const EVENT_COLS = "id, user_id, type, area, created_at";
const COMPLETION_COLS = "id, user_id, exercise_id, completed_correctly, reps_done, created_at";

// data عمدًا unknown: لا نعتمد على استنتاج أنواع supabase-js، ونحدد الشكل بأنفسنا (T)
type PageResult = PromiseLike<{ data: unknown; error: unknown }>;

async function fetchAll<T>(build: (from: number, to: number) => PageResult): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error } = await build(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw error;
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < PAGE) break;
  }
  return rows;
}

/** كل المستخدمين (role = user) مع كل جلساتهم وأحداثهم وتمارينهم — للوحة الرئيسية وصفحة المستخدمين. */
export async function loadAdminDataset(): Promise<AdminDataset> {
  const [profiles, sessions, events, completions] = await Promise.all([
    fetchAll<ProfileRow>((a, b) =>
      supabase.from("profiles").select(PROFILE_COLS).eq("role", "user").order("created_at", { ascending: false }).order("id").range(a, b),
    ),
    fetchAll<SessionRow>((a, b) =>
      supabase.from("sessions").select(SESSION_COLS).order("started_at", { ascending: false }).order("id").range(a, b),
    ),
    fetchAll<EventRow>((a, b) =>
      supabase.from("events").select(EVENT_COLS).order("created_at", { ascending: false }).order("id").range(a, b),
    ),
    fetchAll<CompletionRow>((a, b) =>
      supabase.from("exercise_completions").select(COMPLETION_COLS).order("created_at", { ascending: false }).order("id").range(a, b),
    ),
  ]);

  // نستبعد بيانات أي حساب ليس مستخدمًا عاديًا (مثل الأدمن) حتى لا تدخل في الأرقام
  const ids = new Set(profiles.map((p) => p.id));
  return {
    profiles,
    sessions: sessions.filter((s) => ids.has(s.user_id)),
    events: events.filter((e) => ids.has(e.user_id)),
    completions: completions.filter((c) => ids.has(c.user_id)),
  };
}

export interface UserDataset {
  profile: ProfileRow | null;
  sessions: SessionRow[];
  events: EventRow[];
  completions: CompletionRow[];
}

/** بيانات مستخدم واحد لصفحة التفاصيل. profile = null لو ما لقيناه (أو ما نملك صلاحية رؤيته). */
export async function loadUserDataset(userId: string): Promise<UserDataset> {
  const { data: profile, error } = await supabase.from("profiles").select(PROFILE_COLS).eq("id", userId).maybeSingle();
  if (error) throw error;
  if (!profile) return { profile: null, sessions: [], events: [], completions: [] };

  const [sessions, events, completions] = await Promise.all([
    fetchAll<SessionRow>((a, b) =>
      supabase.from("sessions").select(SESSION_COLS).eq("user_id", userId).order("started_at", { ascending: false }).order("id").range(a, b),
    ),
    fetchAll<EventRow>((a, b) =>
      supabase.from("events").select(EVENT_COLS).eq("user_id", userId).order("created_at", { ascending: false }).order("id").range(a, b),
    ),
    fetchAll<CompletionRow>((a, b) =>
      supabase.from("exercise_completions").select(COMPLETION_COLS).eq("user_id", userId).order("created_at", { ascending: false }).order("id").range(a, b),
    ),
  ]);
  return { profile: profile as unknown as ProfileRow, sessions, events, completions };
}

export const LOGS_LIMIT = 300;

/** أحدث الأحداث لكل المستخدمين مع أسمائهم — لصفحة السجلات. */
export async function loadLogs(): Promise<{ events: EventRow[]; names: Map<string, string>; limited: boolean }> {
  const [eventsRes, profilesRes] = await Promise.all([
    supabase.from("events").select(EVENT_COLS).order("created_at", { ascending: false }).order("id").range(0, LOGS_LIMIT),
    fetchAll<Pick<ProfileRow, "id" | "name">>((a, b) =>
      supabase.from("profiles").select("id, name").order("id").range(a, b),
    ),
  ]);
  if (eventsRes.error) throw eventsRes.error;
  const rows = (eventsRes.data ?? []) as unknown as EventRow[];
  return {
    events: rows.slice(0, LOGS_LIMIT),
    names: new Map(profilesRes.map((p) => [p.id, p.name])),
    limited: rows.length > LOGS_LIMIT,
  };
}

export interface AdminNotifications {
  newUsersToday: number;
  alertsToday: number;
  sessionsToday: number;
}

/** أعداد اليوم للإشعارات (طلبات عدّ فقط، بدون جلب الصفوف). */
export async function loadNotificationCounts(since: Date): Promise<AdminNotifications> {
  const iso = since.toISOString();
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: c, error } = await q;
    if (error) throw error;
    return c ?? 0;
  };
  const [newUsersToday, alertsToday, sessionsToday] = await Promise.all([
    count(supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "user").gte("created_at", iso)),
    count(supabase.from("events").select("id", { count: "exact", head: true }).in("type", ["warning", "alert"]).gte("created_at", iso)),
    count(supabase.from("sessions").select("id", { count: "exact", head: true }).gte("started_at", iso)),
  ]);
  return { newUsersToday, alertsToday, sessionsToday };
}

/** إيقاف/تفعيل حساب فعليًا في profiles.status. يرمي خطأ لو ما تغيّر أي صف (مثلًا ما عندك صلاحية). */
export async function updateProfileStatus(userId: string, status: UserStatus): Promise<void> {
  const { data, error } = await supabase.from("profiles").update({ status }).eq("id", userId).select("id, status");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("no-row-updated");
}

interface DbErrorLike {
  code?: string;
  message?: string;
  name?: string;
}

/** رسالة عربية مفهومة لأخطاء قاعدة البيانات. */
export function describeDbError(err: unknown): string {
  const e = (err ?? {}) as DbErrorLike;
  const msg = (e.message ?? "").toLowerCase();
  if (e.code === "42P01" || e.code === "PGRST205" || msg.includes("schema cache") || msg.includes("does not exist")) {
    if (msg.includes("exercises") || msg.includes("app_rules")) {
      return tr("جداول القواعد والتمارين غير موجودة بعد. شغّل ملف supabase/04_rules_exercises.sql في Supabase ثم أعد المحاولة");
    }
    return tr("جداول البيانات غير موجودة بعد. شغّل ملف supabase/03_admin_data.sql في Supabase ثم أعد المحاولة");
  }
  if (e.code === "42501" || msg.includes("permission denied") || msg.includes("row-level security")) {
    return tr("ما عندك صلاحية لهذا الإجراء");
  }
  if (msg === "rules-missing") return tr("قواعد التدخل غير موجودة. شغّل ملف supabase/04_rules_exercises.sql ثم أعد المحاولة");
  if (msg.startsWith("bad-image:")) return (e.message ?? "").slice("bad-image:".length);
  if (msg === "no-row-updated") return tr("ما تم تنفيذ التغيير. تأكد أن حسابك أدمن وأن العنصر موجود");
  if (msg.includes("failed to fetch") || msg.includes("network") || e.name === "TypeError") return tr(NETWORK_ERROR);
  return tr(GENERIC_ERROR);
}
