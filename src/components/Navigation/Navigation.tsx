import { NavLink } from "react-router-dom";
import styles from "./Navigation.module.css";
import { IconHome, IconExercise, IconReport, IconSettings, IconUser, IconLogout } from "../Icons/Icons";
import logo from "../../assets/logo.png";
import { useAuth } from "../../context/AuthContext";

import { tr } from "../../i18n";
const items = [
  { to: "/", label: "الرئيسية", icon: IconHome, end: true },
  { to: "/exercises", label: "التمارين", icon: IconExercise },
  { to: "/report", label: "تقريري", icon: IconReport },
  { to: "/settings", label: "الإعدادات", icon: IconSettings },
];

export function Navigation() {
  const { user, logout } = useAuth();

  return (
    <>
      <aside className={styles.sidebar}>
        <img src={logo} alt={tr("استقامة")} className={styles.logo} />
        <nav className={styles.navList}>
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemActive : ""}`}
            >
              <Icon size={20} />
              {tr(label)}
            </NavLink>
          ))}
        </nav>
        <div className={styles.footer}>
          <span className={styles.avatar}>
            <IconUser size={18} />
          </span>
          <div className={styles.footerText}>
            <span className={styles.footerName}>{user?.name ?? tr("مستخدم استقامة")}</span>
            <span className={styles.footerSub}>{user?.email ?? ""}</span>
          </div>
          <button className={styles.logoutBtn} onClick={logout} aria-label={tr("تسجيل الخروج")}>
            <IconLogout size={18} />
          </button>
        </div>
      </aside>

      <nav className={styles.bottomNav}>
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `${styles.bottomItem} ${isActive ? styles.bottomItemActive : ""}`}
          >
            <Icon size={22} />
            {tr(label)}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
