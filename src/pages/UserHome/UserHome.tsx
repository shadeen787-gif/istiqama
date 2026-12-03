import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { AppLayout } from "../../layouts/AppLayout";
import { ProgressRing } from "../../components/ProgressRing/ProgressRing";
import { IconChevron } from "../../components/Icons/Icons";
import { useAuth } from "../../context/AuthContext";
import styles from "./UserHome.module.css";

import { tr } from "../../i18n";
function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return tr("صباح الخير");
  if (h < 17) return tr("طاب يومك");
  return tr("مساء الخير");
}

export function UserHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const firstName = user?.name?.split(" ")[0] ?? "";

  return (
    <AppLayout>
      <section className={styles.hero}>
        <div className={styles.greeting}>
          {getGreeting()}{firstName && `${tr("، ")}${firstName}`} 👋
        </div>
        <h1 className={styles.heroTitle}>{tr("جاهز تحافظ على استقامتك اليوم؟")}</h1>
        <p className={styles.heroSub}>{tr("جسمك يبدأ يعطي إشارات قبل ما تحس بالتعب.")}</p>
      </section>

      <motion.button
        className={styles.mainAction}
        onClick={() => navigate("/monitoring")}
        whileHover={{ y: -3 }}
        whileTap={{ scale: 0.99 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      >
        <span className={styles.glowA} />
        <span className={styles.glowB} />
        <span className={styles.sheen} />

        <span className={styles.eyebrow}>{tr("مراقبة حيّة، بلا تسجيل")}</span>

        <span className={styles.ringHalo}>
          <ProgressRing size={92} strokeWidth={7} state="good">
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#fff", opacity: 0.9 }} />
          </ProgressRing>
        </span>

        <div className={styles.mainActionTitle}>
          {tr("ابدأ المراقبة")}
          <IconChevron size={30} className="dir-flip" />
        </div>
        <p className={styles.mainActionSub}>{tr("خمس دقائق تكفي لتلاحظ الفرق. الكاميرا تقرأ فقط ولا تسجّل.")}</p>
      </motion.button>
    </AppLayout>
  );
}
