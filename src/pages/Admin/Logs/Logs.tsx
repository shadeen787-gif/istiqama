import { useMemo, useState } from "react";
import { AdminLayout } from "../../../layouts/AdminLayout";
import { Badge } from "../../../components/Badge/Badge";
import { Skeleton } from "../../../components/Skeleton/Skeleton";
import { SegmentedControl } from "../../../components/SegmentedControl/SegmentedControl";
import { LoadError } from "../../../components/LoadError/LoadError";
import { IconList } from "../../../components/Icons/Icons";
import { useAdminQuery } from "../../../hooks/useAdminQuery";
import { LOGS_LIMIT, loadLogs } from "../../../lib/adminData";
import { AREA_LABEL, LOG_TYPE_META, toLogEntries, type EventType } from "../../../lib/adminStats";
import styles from "./Logs.module.css";

import { locale, tr } from "../../../i18n";
function formatTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return tr("اليوم");
  if (sameDay(d, yesterday)) return tr("أمس");
  return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "long" }).format(d);
}

export function AdminLogs() {
  const { data, loading, error, reload } = useAdminQuery(loadLogs);
  const [filter, setFilter] = useState<"all" | EventType>("all");

  const entries = useMemo(() => (data ? toLogEntries(data.events, data.names) : []), [data]);

  const grouped = useMemo(() => {
    const filtered = entries.filter((l) => filter === "all" || l.type === filter);
    const byDay = new Map<string, typeof filtered>();
    for (const log of filtered) {
      const key = dayLabel(log.date);
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key)!.push(log);
    }
    return Array.from(byDay.entries());
  }, [entries, filter]);

  return (
    <AdminLayout>
      <div className={styles.header}>
        <h1 className={styles.title}>{tr("السجلات")}</h1>
        <p className={styles.subtitle}>{tr("سجل أحداث النظام لكل المستخدمين — بدون أي صور أو فيديو.")}</p>
      </div>

      <div className={styles.toolbar}>
        <SegmentedControl
          name="log-filter"
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
          options={[
            { value: "all", label: tr("الكل") },
            { value: "warning", label: tr("مؤشر أصفر") },
            { value: "alert", label: tr("تنبيه") },
            { value: "exercise", label: tr("تمرين") },
            { value: "improved", label: tr("تحسّن") },
          ]}
        />
      </div>

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading ? (
        <div className={styles.timeline}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} height={52} radius="12px" className={styles.entry} />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <div className={styles.empty}>
          <IconList size={24} />
          <p style={{ marginTop: 10 }}>
            {entries.length === 0 ? tr("لا توجد أحداث بعد. تظهر هنا عند بدء المستخدمين المراقبة.") : tr("ما فيه أحداث تطابق هذا الفلتر.")}
          </p>
        </div>
      ) : (
        <div className={styles.timeline}>
          {grouped.map(([day, logs]) => (
            <div className={styles.day} key={day}>
              <div className={styles.dayLabel}>{day}</div>
              {logs.map((log) => {
                const meta = LOG_TYPE_META[log.type];
                return (
                  <div className={styles.entry} key={log.id}>
                    <span className={styles.time}>{formatTime(log.date)}</span>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <span className={styles.userName}>{log.userName}</span>
                    {log.area && <span className={styles.area}>{AREA_LABEL[log.area]}</span>}
                  </div>
                );
              })}
            </div>
          ))}
          {data?.limited && <p className={styles.dayLabel}>{tr("يعرض أحدث")} {LOGS_LIMIT} {tr("حدث.")}</p>}
        </div>
      )}
    </AdminLayout>
  );
}
