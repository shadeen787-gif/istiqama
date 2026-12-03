import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AdminLayout } from "../../../layouts/AdminLayout";
import { Badge } from "../../../components/Badge/Badge";
import { Modal } from "../../../components/Modal/Modal";
import { Button } from "../../../components/Button/Button";
import { Skeleton } from "../../../components/Skeleton/Skeleton";
import { SegmentedControl } from "../../../components/SegmentedControl/SegmentedControl";
import { Alert } from "../../../components/Alert/Alert";
import { LoadError } from "../../../components/LoadError/LoadError";
import { useAdminQuery } from "../../../hooks/useAdminQuery";
import { useAuth } from "../../../context/AuthContext";
import { IconSearch, IconMore, IconEye, IconLock, IconTrash, IconUsers } from "../../../components/Icons/Icons";
import { describeDbError, loadAdminDataset, updateProfileStatus } from "../../../lib/adminData";
import { AREA_LABEL, formatDuration, statsByUser, type ProfileRow, type UserStatus } from "../../../lib/adminStats";
import styles from "./Users.module.css";

import { tr } from "../../../i18n";
export function AdminUsers() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data, loading, error, reload } = useAdminQuery(loadAdminDataset);
  const { requestPasswordReset } = useAuth();

  const [statusOverrides, setStatusOverrides] = useState<Record<string, UserStatus>>({});
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ user: ProfileRow; action: "deactivate" | "reset" } | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  const stats = useMemo(() => (data ? statsByUser(data) : null), [data]);
  const users = useMemo(
    () => (data ? data.profiles.map((p) => ({ ...p, status: statusOverrides[p.id] ?? p.status })) : []),
    [data, statusOverrides]
  );

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpenMenuId(null);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const filtered = useMemo(() => {
    return users.filter((u) => {
      if (statusFilter !== "all" && u.status !== statusFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        if (!u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [users, query, statusFilter]);

  async function applyStatus(user: ProfileRow, next: UserStatus) {
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      await updateProfileStatus(user.id, next);
      setStatusOverrides((prev) => ({ ...prev, [user.id]: next }));
      setNotice(next === "inactive" ? tr("تم إيقاف حساب {name}", { name: user.name }) : tr("تم تفعيل حساب {name}", { name: user.name }));
    } catch (e) {
      setActionError(describeDbError(e));
    } finally {
      setBusy(false);
    }
  }

  async function sendReset(user: ProfileRow) {
    setBusy(true);
    setActionError("");
    setNotice("");
    const result = await requestPasswordReset(user.email);
    setBusy(false);
    if (result.ok) setNotice(tr("أُرسل رابط إعادة تعيين كلمة المرور إلى {email}", { email: user.email }));
    else setActionError(result.error);
  }

  async function confirmAction() {
    if (!confirmTarget) return;
    const { user, action } = confirmTarget;
    if (action === "deactivate") await applyStatus(user, "inactive");
    else await sendReset(user);
    setConfirmTarget(null);
  }

  return (
    <AdminLayout>
      <div className={styles.header}>
        <h1 className={styles.title}>{tr("المستخدمون")}</h1>
        <p className={styles.subtitle}>{tr("إدارة حسابات المستخدمين ومتابعة نشاطهم.")}</p>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <span className={styles.searchIcon}>
            <IconSearch size={17} />
          </span>
          <input
            className={styles.searchInput}
            placeholder={tr("ابحث بالاسم أو البريد...")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <SegmentedControl
          name="status-filter"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "all", label: tr("الكل") },
            { value: "active", label: tr("نشط") },
            { value: "inactive", label: tr("موقوف") },
          ]}
        />
      </div>

      {(notice || actionError) && (
        <div style={{ marginBottom: "var(--space-4)" }}>
          {notice && <Alert tone="success">{notice}</Alert>}
          {actionError && <Alert tone="danger">{actionError}</Alert>}
        </div>
      )}

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : (
        <>
      {!loading && <p className={styles.resultCount}>{filtered.length} {tr("من")} {users.length} {tr("مستخدم")}</p>}

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{tr("الاسم")}</th>
              <th>{tr("البريد")}</th>
              <th>{tr("الحالة")}</th>
              <th>{tr("أكثر جزء يتأثر")}</th>
              <th>{tr("متوسط بداية الانهيار")}</th>
              <th>{tr("التنبيهات")}</th>
              <th>{tr("التمارين")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8}>
                      <Skeleton height={20} />
                    </td>
                  </tr>
                ))
              : filtered.map((u) => (
                  <tr key={u.id} onClick={() => navigate(`/admin/users/${u.id}`)}>
                    <td>
                      <div className={styles.nameCell}>
                        <span className={styles.avatar}>{u.name.charAt(0)}</span>
                        {u.name}
                      </div>
                    </td>
                    <td className={styles.muted}>{u.email}</td>
                    <td>
                      <Badge tone={u.status === "active" ? "success" : "neutral"}>
                        {u.status === "active" ? tr("نشط") : tr("موقوف")}
                      </Badge>
                    </td>
                    <td>{stats?.get(u.id)?.dominantArea ? AREA_LABEL[stats.get(u.id)!.dominantArea!] : "—"}</td>
                    <td className={styles.numeral}>{formatDuration(stats?.get(u.id)?.avgFirstDeviationSec ?? null)}</td>
                    <td className={styles.numeral}>{stats?.get(u.id)?.alerts ?? 0}</td>
                    <td className={styles.numeral}>{stats?.get(u.id)?.exercisesCompleted ?? 0}</td>
                    <td className={styles.actionCell} onClick={(e) => e.stopPropagation()}>
                      <button
                        className={styles.menuBtn}
                        onClick={() => setOpenMenuId(openMenuId === u.id ? null : u.id)}
                        aria-label={tr("خيارات")}
                      >
                        <IconMore size={18} />
                      </button>
                      {openMenuId === u.id && (
                        <div className={styles.menu} ref={menuRef}>
                          <button className={styles.menuItem} onClick={() => navigate(`/admin/users/${u.id}`)}>
                            <IconEye size={16} /> {tr("عرض التفاصيل")}
                          </button>
                          {u.status === "active" ? (
                            <button
                              className={styles.menuItem}
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmTarget({ user: u, action: "deactivate" });
                              }}
                            >
                              <IconTrash size={16} /> {tr("إيقاف الحساب")}
                            </button>
                          ) : (
                            <button
                              className={styles.menuItem}
                              onClick={() => {
                                setOpenMenuId(null);
                                void applyStatus(u, "active");
                              }}
                            >
                              <IconEye size={16} /> {tr("تفعيل الحساب")}
                            </button>
                          )}
                          <button
                            className={styles.menuItem}
                            onClick={() => {
                              setOpenMenuId(null);
                              setConfirmTarget({ user: u, action: "reset" });
                            }}
                          >
                            <IconLock size={16} /> {tr("إعادة تعيين كلمة المرور")}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
        {!loading && filtered.length === 0 && (
          <div className={styles.empty}>
            <IconUsers size={26} />
            <p style={{ marginTop: 10 }}>
              {users.length === 0 ? tr("لا يوجد مستخدمون بعد. يظهر هنا كل من يسجّل حسابًا جديدًا.") : tr("ما فيه نتائج تطابق بحثك.")}
            </p>
          </div>
        )}
      </div>
        </>
      )}

      <Modal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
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
            {confirmTarget?.action === "reset" ? <IconLock size={22} /> : <IconTrash size={22} />}
          </span>
        }
        title={confirmTarget?.action === "reset" ? tr("إعادة تعيين كلمة المرور؟") : tr("إيقاف الحساب؟")}
        description={
          confirmTarget?.action === "reset"
            ? tr("راح نرسل رابط إعادة تعيين كلمة المرور إلى {email}.", { email: confirmTarget?.user.email ?? "" })
            : tr("سيتم إيقاف حساب {name}، ولن يكون بإمكانه تسجيل الدخول حتى تُفعّله مرة ثانية.", { name: confirmTarget?.user.name ?? "" })
        }
      >
        <Button variant="ghost" onClick={() => setConfirmTarget(null)} disabled={busy}>
          {tr("إلغاء")}
        </Button>
        <Button variant="danger" onClick={() => void confirmAction()} disabled={busy}>
          {busy ? tr("جارٍ التنفيذ...") : tr("تأكيد")}
        </Button>
      </Modal>
    </AdminLayout>
  );
}
