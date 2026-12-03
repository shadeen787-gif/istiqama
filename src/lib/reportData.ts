
import { locale, tr } from "../i18n";
export interface SessionRecord {
  date: string; // ISO timestamp
  durationSec: number;
  goodSec: number;
  warningSec: number;
  dangerSec: number;
  alerts: number;
  neckAlerts: number;
  shoulderAlerts: number;
  firstDeviationSec: number | null;
}

export interface WeekReport {
  key: string; // ISO date of week start (Sunday)
  startDate: Date;
  endDate: Date;
  rangeLabel: string;
  sessionCount: number;
  avgFirstDeviationMin: number | null;
  dominantArea: "neck" | "shoulders" | null;
  dominantAreaLabel: string | null;
  improvementMin: number | null;
  nextGoalMin: number | null;
  isCurrent: boolean;
}

export interface MonthReport {
  key: string; // YYYY-MM
  monthLabel: string;
  firstWeekMin: number | null;
  lastWeekMin: number | null;
  improvementMin: number | null;
  weeksCount: number;
}

const SESSIONS_KEY = "istiqamah-sessions";

const arRange = { format: (d: Date) => new Intl.DateTimeFormat(locale(), { day: "numeric", month: "long" }).format(d) };
const arMonth = { format: (d: Date) => new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" }).format(d) };

export function loadSessions(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((s): s is SessionRecord => !!s && typeof s.date === "string");
  } catch {
    return [];
  }
}

function startOfWeek(d: Date): Date {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - date.getDay());
  return date;
}

function weekKeyOf(d: Date): string {
  return startOfWeek(d).toISOString().slice(0, 10);
}

export function aggregateWeeks(sessions: SessionRecord[]): WeekReport[] {
  const byWeek = new Map<string, SessionRecord[]>();
  for (const s of sessions) {
    const k = weekKeyOf(new Date(s.date));
    (byWeek.get(k) ?? byWeek.set(k, []).get(k)!).push(s);
  }

  const currentKey = weekKeyOf(new Date());
  if (!byWeek.has(currentKey)) byWeek.set(currentKey, []);

  const weeks: WeekReport[] = [];
  for (const [key, list] of byWeek) {
    const startDate = new Date(key);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 6);

    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const withDeviation = sorted.filter((s) => s.firstDeviationSec != null) as (SessionRecord & {
      firstDeviationSec: number;
    })[];

    const avgFirstDeviationMin = withDeviation.length
      ? withDeviation.reduce((sum, s) => sum + s.firstDeviationSec, 0) / withDeviation.length / 60
      : null;

    const neckTotal = list.reduce((sum, s) => sum + (s.neckAlerts || 0), 0);
    const shoulderTotal = list.reduce((sum, s) => sum + (s.shoulderAlerts || 0), 0);
    const dominantArea: WeekReport["dominantArea"] =
      neckTotal === 0 && shoulderTotal === 0 ? null : neckTotal >= shoulderTotal ? "neck" : "shoulders";

    const improvementMin =
      withDeviation.length >= 2
        ? (withDeviation[withDeviation.length - 1].firstDeviationSec - withDeviation[0].firstDeviationSec) / 60
        : null;

    weeks.push({
      key,
      startDate,
      endDate,
      rangeLabel: `${arRange.format(startDate)} – ${arRange.format(endDate)}`,
      sessionCount: list.length,
      avgFirstDeviationMin,
      dominantArea,
      dominantAreaLabel: dominantArea === "neck" ? tr("الرقبة") : dominantArea === "shoulders" ? tr("الكتفين") : null,
      improvementMin,
      nextGoalMin: avgFirstDeviationMin != null ? Math.round(avgFirstDeviationMin + 5) : null,
      isCurrent: key === currentKey,
    });
  }

  weeks.sort((a, b) => b.key.localeCompare(a.key));
  return weeks;
}

export function aggregateMonths(weeks: WeekReport[]): MonthReport[] {
  const now = new Date();
  const completed = weeks.filter((w) => w.endDate < now && w.avgFirstDeviationMin != null);

  const byMonth = new Map<string, WeekReport[]>();
  for (const w of completed) {
    const mk = `${w.startDate.getFullYear()}-${String(w.startDate.getMonth() + 1).padStart(2, "0")}`;
    (byMonth.get(mk) ?? byMonth.set(mk, []).get(mk)!).push(w);
  }

  const months: MonthReport[] = [];
  for (const [key, list] of byMonth) {
    const sorted = [...list].sort((a, b) => a.key.localeCompare(b.key));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    months.push({
      key,
      monthLabel: arMonth.format(first.startDate),
      firstWeekMin: first.avgFirstDeviationMin,
      lastWeekMin: last.avgFirstDeviationMin,
      improvementMin:
        first.avgFirstDeviationMin != null && last.avgFirstDeviationMin != null
          ? last.avgFirstDeviationMin - first.avgFirstDeviationMin
          : null,
      weeksCount: sorted.length,
    });
  }

  months.sort((a, b) => b.key.localeCompare(a.key));
  return months;
}
