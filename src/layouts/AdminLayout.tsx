import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  IconHome,
  IconUsers,
  IconExercise,
  IconSliders,
  IconList,
  IconSettings,
  IconSearch,
  IconBell,
  IconChevron,
  IconLogout,
  IconBack,
} from "../components/Icons/Icons";
import { useAuth } from "../context/AuthContext";
import { loadNotificationCounts, type AdminNotifications } from "../lib/adminData";
import { startOfDay } from "../lib/adminStats";
import logo from "../assets/logo.png";
import styles from "./AdminLayout.module.css";

import { getLang, tr } from "../i18n";
const NAV_ITEMS = [
  { to: "/admin", label: "الرئيسية", icon: IconHome, end: true },
  { to: "/admin/users", label: "المستخدمون", icon: IconUsers },
  { to: "/admin/exercises", label: "التمارين", icon: IconExercise },
  { to: "/admin/rules", label: "قواعد التدخل", icon: IconSliders },
  { to: "/admin/logs", label: "السجلات", icon: IconList },
  { to: "/admin/settings", label: "الإعدادات", icon: IconSettings },
];

/** الدرج يدخل من جهة بداية السطر: يمين في العربي، يسار في الإنجليزي */
const drawerOffset = () => (getLang() === "ar" ? "100%" : "-100%");

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <div className={styles.brand}>
        <span className={styles.brandChip}>
          <img src={logo} alt={tr("استقامة")} className={styles.brandLogo} />
        </span>
        <span className={styles.brandTag}>Admin</span>
      </div>
      <nav className={styles.navList}>
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemActive : ""}`}
          >
            <Icon size={19} />
            {label}
          </NavLink>
        ))}
      </nav>
      <NavLink to="/" className={styles.backLink} onClick={onNavigate}>
        <IconBack size={16} className="dir-flip" />
        {tr("العودة لتطبيق المستخدم")}
      </NavLink>
    </>
  );
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState<AdminNotifications | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // إشعارات حقيقية: أعداد اليوم من قاعدة البيانات (لو فشل الجلب ما نعرض شيء)
  useEffect(() => {
    let cancelled = false;
    loadNotificationCounts(startOfDay(new Date()))
      .then((c) => {
        if (!cancelled) setCounts(c);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const notifications = useMemo(() => {
    if (!counts) return [];
    const items: { text: string }[] = [];
    if (counts.newUsersToday > 0) items.push({ text: tr("مستخدمون جدد اليوم: {n}", { n: counts.newUsersToday }) });
    if (counts.alertsToday > 0) items.push({ text: tr("تنبيهات اليوم: {n}", { n: counts.alertsToday }) });
    if (counts.sessionsToday > 0) items.push({ text: tr("جلسات مراقبة اليوم: {n}", { n: counts.sessionsToday }) });
    return items;
  }, [counts]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  function handleSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && query.trim()) {
      navigate(`/admin/users?q=${encodeURIComponent(query.trim())}`);
    }
  }

  const initials = (user?.name ?? tr("أ")).trim().charAt(0);

  return (
    <div className={styles.wrap}>
      <aside className={styles.sidebar}>
        <NavContent />
      </aside>

      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              className={styles.drawerBackdrop}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.div
              className={styles.drawer}
              initial={{ x: drawerOffset() }}
              animate={{ x: 0 }}
              exit={{ x: drawerOffset() }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              style={{ insetInlineStart: 0 }}
            >
              <NavContent onNavigate={() => setDrawerOpen(false)} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className={styles.content}>
        <header className={styles.topbar}>
          <button
            className={`${styles.iconBtn} ${styles.menuBtn}`}
            onClick={() => setDrawerOpen(true)}
            aria-label={tr("فتح القائمة")}
          >
            <IconList size={18} />
          </button>

          <div className={styles.searchWrap}>
            <span className={styles.searchIcon}>
              <IconSearch size={17} />
            </span>
            <input
              className={styles.searchInput}
              placeholder={tr("بحث عن مستخدم...")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKey}
            />
          </div>

          <div className={styles.topbarActions}>
            <div className={styles.popoverAnchor} ref={notifRef}>
              <button
                className={styles.iconBtn}
                onClick={() => setNotifOpen((v) => !v)}
                aria-label={tr("الإشعارات")}
              >
                <IconBell size={18} />
                {notifications.length > 0 && <span className={styles.dotBadge} />}
              </button>
              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    className={styles.popover}
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.18 }}
                  >
                    <div className={styles.popoverTitle}>{tr("الإشعارات")}</div>
                    {notifications.length === 0 ? (
                      <div className={styles.notifItem}>
                        <div className={styles.notifText}>{tr("لا توجد إشعارات اليوم.")}</div>
                      </div>
                    ) : (
                      notifications.map((n, i) => (
                        <div className={styles.notifItem} key={i}>
                          <span className={styles.notifDot} />
                          <div>
                            <div className={styles.notifText}>{n.text}</div>
                            <div className={styles.notifTime}>{tr("اليوم")}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className={styles.popoverAnchor} ref={profileRef}>
              <button className={styles.profileBtn} onClick={() => setProfileOpen((v) => !v)}>
                <span className={styles.avatar}>{initials}</span>
                <span className={styles.profileName}>{user?.name ?? tr("المسؤول")}</span>
                <IconChevron size={14} style={{ transform: "rotate(90deg)" }} />
              </button>
              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    className={styles.popover}
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.18 }}
                  >
                    <NavLink to="/admin/settings" className={styles.menuLink} onClick={() => setProfileOpen(false)}>
                      <IconSettings size={17} />
                      {tr("الإعدادات")}
                    </NavLink>
                    <button
                      className={styles.menuLink}
                      data-danger="true"
                      style={{ width: "100%", border: "none", background: "transparent", cursor: "pointer" }}
                      onClick={() => {
                        logout();
                        navigate("/login");
                      }}
                    >
                      <IconLogout size={17} />
                      {tr("تسجيل الخروج")}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className={styles.page}>{children}</main>
      </div>
    </div>
  );
}
