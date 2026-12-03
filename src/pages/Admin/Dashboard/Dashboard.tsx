import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AdminLayout } from "../../../layouts/AdminLayout";
import { Card } from "../../../components/Card/Card";
import { StatCard } from "../../../components/StatCard/StatCard";
import { Badge } from "../../../components/Badge/Badge";
import { Skeleton } from "../../../components/Skeleton/Skeleton";
import { LoadError } from "../../../components/LoadError/LoadError";
import { IconUsers, IconActivity, IconSpark, IconBell } from "../../../components/Icons/Icons";
import { useAdminQuery } from "../../../hooks/useAdminQuery";
import { loadAdminDataset } from "../../../lib/adminData";
import { AREA_LABEL, LOG_TYPE_META, buildOverview, formatDuration } from "../../../lib/adminStats";
import styles from "./Dashboard.module.css";

import { tr } from "../../../i18n";
function formatTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function AdminDashboard() {
  const { data, loading, error, reload } = useAdminQuery(loadAdminDataset);
  const overview = useMemo(() => (data ? buildOverview(data) : null), [data]);

  return (
    <AdminLayout>
      <div className={styles.header}>
        <h1 className={styles.title}>{tr("لوحة التحكم")}</h1>
        <p className={styles.subtitle}>{tr("نظرة عامة على استخدام استقامة اليوم.")}</p>
      </div>

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : (
        <>
          <div className={styles.statGrid}>
            {loading || !overview ? (
              Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <Skeleton width={40} height={40} radius="12px" />
                  <div style={{ marginTop: 16 }}>
                    <Skeleton width="60%" height={12} />
                    <div style={{ marginTop: 10 }}>
                      <Skeleton width="40%" height={26} />
                    </div>
                  </div>
                </Card>
              ))
            ) : (
              <>
                <StatCard icon={<IconUsers size={20} />} label={tr("المستخدمون")} value={overview.totalUsers} />
                <StatCard icon={<IconActivity size={20} />} label={tr("جلسات اليوم")} value={overview.sessionsToday} />
                <StatCard
                  icon={<IconSpark size={20} />}
                  label={tr("متوسط بداية الانهيار")}
                  value={formatDuration(overview.avgFirstDeviationSec, true)}
                />
                <StatCard
                  icon={<IconBell size={20} />}
                  label={tr("الاستجابة للتنبيهات")}
                  value={overview.response.rate == null ? "—" : `${overview.response.rate}%`}
                />
              </>
            )}
          </div>

          <div className={styles.row}>
            <Card>
              <div className={styles.panelTitle}>{tr("أكثر الأخطاء تكرارًا")}</div>
              {loading || !overview ? (
                Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className={styles.skeletonRow}>
                    <Skeleton width={64} height={12} />
                    <Skeleton height={8} />
                    <Skeleton width={36} height={12} />
                  </div>
                ))
              ) : overview.areas.length === 0 ? (
                <p className={styles.emptyNote}>{tr("لا توجد بيانات بعد. تظهر هنا بعد أول جلسة مراقبة فيها تنبيهات.")}</p>
              ) : (
                overview.areas.map((a) => (
                  <div className={styles.breakdownRow} key={a.area}>
                    <span className={styles.breakdownLabel}>{AREA_LABEL[a.area]}</span>
                    <span className={styles.breakdownTrack}>
                      <span className={styles.breakdownFill} style={{ inlineSize: `${a.pct}%` }} />
                    </span>
                    <span className={styles.breakdownPct}>{a.pct}%</span>
                  </div>
                ))
              )}
            </Card>

            <Card>
              <div className={styles.panelTitle}>{tr("آخر الأحداث")}</div>
              {loading || !overview ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className={styles.skeletonRow}>
                    <Skeleton width={44} height={12} />
                    <Skeleton width={70} height={20} radius="999px" />
                    <Skeleton width="30%" height={12} />
                  </div>
                ))
              ) : overview.recent.length === 0 ? (
                <p className={styles.emptyNote}>{tr("لا توجد أحداث بعد.")}</p>
              ) : (
                overview.recent.map((log) => {
                  const meta = LOG_TYPE_META[log.type];
                  return (
                    <div className={styles.logRow} key={log.id}>
                      <span className={styles.logTime}>{formatTime(log.date)}</span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      <span className={styles.logUser}>{log.userName}</span>
                      {log.area && <span className={styles.logArea}>{AREA_LABEL[log.area]}</span>}
                    </div>
                  );
                })
              )}
              <Link to="/admin/logs" className={styles.viewAll}>
                {tr("عرض جميع السجلات")}
              </Link>
            </Card>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
