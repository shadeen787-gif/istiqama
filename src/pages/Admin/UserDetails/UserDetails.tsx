import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AdminLayout } from "../../../layouts/AdminLayout";
import { Card } from "../../../components/Card/Card";
import { Badge } from "../../../components/Badge/Badge";
import { Button } from "../../../components/Button/Button";
import { Modal } from "../../../components/Modal/Modal";
import { Alert } from "../../../components/Alert/Alert";
import { Skeleton } from "../../../components/Skeleton/Skeleton";
import { LoadError } from "../../../components/LoadError/LoadError";
import { IconBack, IconLock, IconTrash, IconEye } from "../../../components/Icons/Icons";
import { useAdminQuery } from "../../../hooks/useAdminQuery";
import { useAuth } from "../../../context/AuthContext";
import { describeDbError, loadUserDataset, updateProfileStatus } from "../../../lib/adminData";
import { AREA_LABEL, formatDuration, sessionArea, statsForUser, type UserStatus } from "../../../lib/adminStats";
import styles from "./UserDetails.module.css";

import { locale, tr } from "../../../i18n";
const dateFmt = { format: (d: Date) => new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d) };

export function AdminUserDetails() {
  const { id } = useParams();
  const { data, loading, error, reload } = useAdminQuery(() => loadUserDataset(id ?? ""), [id]);
  const { requestPasswordReset } = useAuth();

  const [statusOverride, setStatusOverride] = useState<UserStatus | null>(null);
  const [confirm, setConfirm] = useState<"deactivate" | "reset" | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    setStatusOverride(null);
  }, [id]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const stats = useMemo(
    () => (data?.profile ? statsForUser(data.sessions, data.events, data.completions) : null),
    [data]
  );

  const backLink = (
    <Link to="/admin/users" className={styles.backLink}>
      <IconBack size={16} className="dir-flip" /> {tr("رجوع لقائمة المستخدمين")}
    </Link>
  );

  if (error) {
    return (
      <AdminLayout>
        {backLink}
        <LoadError message={error} onRetry={reload} />
      </AdminLayout>
    );
  }

  if (loading || !data) {
    return (
      <AdminLayout>
        {backLink}
        <Card className={styles.profileCard}>
          <Skeleton width={64} height={64} radius="50%" />
          <div className={styles.profileInfo}>
            <Skeleton width="40%" height={20} />
            <div style={{ marginTop: 10 }}>
              <Skeleton width="60%" height={12} />
            </div>
          </div>
        </Card>
        <div className={styles.summaryGrid}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className={styles.summaryItem}>
              <Skeleton width="60%" height={12} />
              <div style={{ marginTop: 10 }}>
                <Skeleton width="40%" height={22} />
              </div>
            </Card>
          ))}
        </div>
      </AdminLayout>
    );
  }

  if (!data.profile || !stats) {
    return (
      <AdminLayout>
        <div className={styles.notFound}>
          <p>{tr("ما لقينا هذا المستخدم.")}</p>
          <Link to="/admin/users" className={styles.backLink}>
            <IconBack size={16} className="dir-flip" /> {tr("رجوع لقائمة المستخدمين")}
          </Link>
        </div>
      </AdminLayout>
    );
  }

  const profile = data.profile;
  const user = { ...profile, status: statusOverride ?? profile.status };

  async function applyStatus(next: UserStatus) {
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      await updateProfileStatus(profile.id, next);
      setStatusOverride(next);
      setNotice(next === "inactive" ? tr("تم إيقاف الحساب") : tr("تم تفعيل الحساب"));
    } catch (e) {
      setActionError(describeDbError(e));
    } finally {
      setBusy(false);
    }
  }

  async function sendReset() {
    setBusy(true);
    setActionError("");
    setNotice("");
    const result = await requestPasswordReset(profile.email);
    setBusy(false);
    if (result.ok) setNotice(tr("أُرسل رابط إعادة تعيين كلمة المرور إلى {email}", { email: profile.email }));
    else setActionError(result.error);
  }

  async function confirmAction() {
    if (confirm === "deactivate") await applyStatus("inactive");
    else if (confirm === "reset") await sendReset();
    setConfirm(null);
  }

  return (
    <AdminLayout>
      {backLink}

      {(notice || actionError) && (
        <div style={{ marginBottom: "var(--space-4)" }}>
          {notice && <Alert tone="success">{notice}</Alert>}
          {actionError && <Alert tone="danger">{actionError}</Alert>}
        </div>
      )}

      <Card className={styles.profileCard}>
        <span className={styles.avatar}>{user.name.charAt(0)}</span>
        <div className={styles.profileInfo}>
          <div className={styles.profileName}>{user.name}</div>
          <div className={styles.profileMeta}>
            <span>{user.email}</span>
            <span>{user.age ? tr("{age} سنة", { age: user.age }) : tr("العمر غير محدد")}</span>
            <Badge tone={user.status === "active" ? "success" : "neutral"}>
              {user.status === "active" ? tr("نشط") : tr("موقوف")}
            </Badge>
          </div>
        </div>
        <div className={styles.profileActions}>
          {user.status === "active" ? (
            <Button variant="ghost" icon={<IconTrash size={16} />} onClick={() => setConfirm("deactivate")} disabled={busy}>
              {tr("إيقاف الحساب")}
            </Button>
          ) : (
            <Button variant="ghost" icon={<IconEye size={16} />} onClick={() => void applyStatus("active")} disabled={busy}>
              {tr("تفعيل الحساب")}
            </Button>
          )}
          <Button variant="subtle" icon={<IconLock size={16} />} onClick={() => setConfirm("reset")} disabled={busy}>
            {tr("إعادة تعيين كلمة المرور")}
          </Button>
        </div>
      </Card>

      <div className={styles.sectionTitle}>{tr("ملخص الوضعية")}</div>
      <div className={styles.summaryGrid}>
        <Card className={styles.summaryItem}>
          <div className={styles.summaryLabel}>{tr("أكثر جزء يتأثر")}</div>
          <div className={styles.summaryValue}>{stats.dominantArea ? AREA_LABEL[stats.dominantArea] : "—"}</div>
        </Card>
        <Card className={styles.summaryItem}>
          <div className={styles.summaryLabel}>{tr("متوسط بداية الانهيار")}</div>
          <div className={styles.summaryValue}>{formatDuration(stats.avgFirstDeviationSec)}</div>
        </Card>
        <Card className={styles.summaryItem}>
          <div className={styles.summaryLabel}>{tr("عدد التنبيهات")}</div>
          <div className={styles.summaryValue}>{stats.alerts}</div>
        </Card>
        <Card className={styles.summaryItem}>
          <div className={styles.summaryLabel}>{tr("الاستجابة")}</div>
          <div className={styles.summaryValue}>{stats.responseRate == null ? "—" : `${stats.responseRate}%`}</div>
        </Card>
        <Card className={styles.summaryItem}>
          <div className={styles.summaryLabel}>{tr("التمارين")}</div>
          <div className={styles.summaryValue}>{stats.exercisesCompleted}</div>
        </Card>
      </div>

      <div className={styles.sectionTitle}>{tr("الجلسات")}</div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{tr("التاريخ")}</th>
              <th>{tr("المدة")}</th>
              <th>{tr("أول انهيار")}</th>
              <th>{tr("الجزء")}</th>
              <th>{tr("التنبيهات")}</th>
            </tr>
          </thead>
          <tbody>
            {data.sessions.map((s, i) => {
              const area = sessionArea(s);
              return (
                <tr key={s.id ?? i}>
                  <td>{dateFmt.format(new Date(s.started_at))}</td>
                  <td className={styles.numeral}>{formatDuration(s.duration_sec)}</td>
                  <td className={styles.numeral}>{formatDuration(s.first_deviation_sec)}</td>
                  <td>{area ? AREA_LABEL[area] : "—"}</td>
                  <td className={styles.numeral}>{s.alerts}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {data.sessions.length === 0 && <div className={styles.emptyNote}>{tr("ما سجّل هذا المستخدم أي جلسة مراقبة بعد.")}</div>}
      </div>

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        icon={
          <span
            style={{
              background: "var(--color-danger-bg)",
              color: "var(--color-danger)",
              width: "100%",
              height: "100%",
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {confirm === "reset" ? <IconLock size={22} /> : <IconTrash size={22} />}
          </span>
        }
        title={confirm === "reset" ? tr("إعادة تعيين كلمة المرور؟") : tr("إيقاف الحساب؟")}
        description={
          confirm === "reset"
            ? tr("راح نرسل رابط إعادة تعيين كلمة المرور إلى {email}.", { email: user.email })
            : tr("سيتم إيقاف حساب {name}، ولن يكون بإمكانه تسجيل الدخول حتى تُفعّله مرة ثانية.", { name: user.name })
        }
      >
        <Button variant="ghost" onClick={() => setConfirm(null)} disabled={busy}>
          {tr("إلغاء")}
        </Button>
        <Button variant="danger" onClick={() => void confirmAction()} disabled={busy}>
          {busy ? tr("جارٍ التنفيذ...") : tr("تأكيد")}
        </Button>
      </Modal>
    </AdminLayout>
  );
}
