import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppLayout } from "../../layouts/AppLayout";
import { Card } from "../../components/Card/Card";
import { Toggle } from "../../components/Toggle/Toggle";
import { SegmentedControl } from "../../components/SegmentedControl/SegmentedControl";
import { Button } from "../../components/Button/Button";
import { Modal } from "../../components/Modal/Modal";
import { IconTrash } from "../../components/Icons/Icons";
import { useAuth } from "../../context/AuthContext";
import { useSettings } from "../../context/SettingsContext";
import {
  disableNotifications,
  enableNotifications,
  getNotificationPermission,
  notificationsActive,
  sendTestNotification,
} from "../../lib/notifications";
import styles from "./Settings.module.css";

import { tr, useLanguage } from "../../i18n";
export function Settings() {
  const { sound, setSound, sensitivity, setSensitivity } = useSettings();
  const { lang, setLang } = useLanguage();
  const [camera, setCamera] = useState("built-in");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const userId = user?.id ?? null;

  // إشعارات سطح المكتب: ما نطلب إذن المتصفح إلا لما المستخدم يشغّل الخيار بنفسه
  const [notifyOn, setNotifyOn] = useState(() => notificationsActive(userId));
  const [notifyNote, setNotifyNote] = useState<string | null>(null);
  const permission = getNotificationPermission();

  async function handleTest() {
    const sent = await sendTestNotification(userId);
    setNotifyNote(
      sent
        ? tr("أرسلنا إشعارًا تجريبيًا. لو ما ظهر لك شي فالمشكلة من نظام التشغيل: تأكد أن إشعارات المتصفح مسموحة ووضع «عدم الإزعاج / Focus» مغلق.")
        : tr("ما قدرنا نرسل الإشعار. تأكد أن المتصفح يسمح بالإشعارات لهذا الموقع."),
    );
  }

  async function handleNotify(next: boolean) {
    setNotifyNote(null);
    if (!next) {
      disableNotifications(userId);
      setNotifyOn(false);
      return;
    }
    const result = await enableNotifications(userId);
    if (result === "enabled") {
      setNotifyOn(true);
      void sendTestNotification(userId); // إشعار تجريبي ليتأكد المستخدم أنها تعمل
    } else {
      setNotifyOn(false);
      if (result === "denied") setNotifyNote(tr("المتصفح يمنع الإشعارات لهذا الموقع. فعّلها من أيقونة القفل بجانب الرابط ثم جرّب مرة ثانية."));
      else if (result === "unsupported") setNotifyNote(tr("متصفحك ما يدعم إشعارات سطح المكتب."));
      else setNotifyNote(tr("ما تم السماح بالإشعارات. اضغط «سماح» لما يظهر لك طلب المتصفح."));
    }
  }

  function handleDelete() {
    setConfirmOpen(false);
    logout();
    navigate("/login");
  }

  return (
    <AppLayout>
      <div className={styles.header}>
        <h1 className={styles.title}>{tr("الإعدادات")}</h1>
        <p className={styles.subtitle}>{tr("تحكم بسيط، بدون تعقيد.")}</p>
      </div>

      <div className={styles.section}>
        <Card className={styles.row}>
          <div className={styles.rowText}>
            <span className={styles.rowTitle}>{tr("اللغة")}</span>
            <span className={styles.rowDesc}>{tr("لغة الموقع والإشعارات")}</span>
          </div>
          {/* أسماء اللغات تبقى بلغتها دايمًا عشان أي أحد يلقاها حتى لو الموقع بلغة ما يعرفها */}
          <SegmentedControl
            name="language"
            value={lang}
            onChange={(v) => setLang(v === "en" ? "en" : "ar")}
            options={[
              { value: "ar", label: "العربية" },
              { value: "en", label: "English" },
            ]}
          />
        </Card>

        <Card className={styles.row}>
          <Toggle title={tr("الصوت")} description={tr("تنبيه صوتي خفيف عند الحاجة")} checked={sound} onChange={setSound} />
        </Card>

        <Card className={styles.row}>
          <Toggle
            title={tr("إشعارات سطح المكتب")}
            description={
              notifyNote ??
              (permission === "unsupported"
                ? tr("متصفحك ما يدعم الإشعارات")
                : tr("تنبيه صغير عند انحراف الوضعية حتى لو كنت في تبويب أو برنامج آخر. يشترط بقاء صفحة استقامة مفتوحة."))
            }
            checked={notifyOn}
            onChange={(v) => void handleNotify(v)}
            disabled={permission === "unsupported"}
          />
          {notifyOn && (
            <Button variant="ghost" size="sm" onClick={() => void handleTest()}>
              {tr("جرّب إشعارًا الحين")}
            </Button>
          )}
        </Card>

        <Card className={styles.row}>
          <div className={styles.rowText}>
            <span className={styles.rowTitle}>{tr("حساسية التنبيه")}</span>
            <span className={styles.rowDesc}>{tr("متى نلفت انتباهك لانحراف وضعيتك")}</span>
          </div>
          <SegmentedControl
            name="sensitivity"
            value={sensitivity}
            onChange={(v) => setSensitivity(v as typeof sensitivity)}
            options={[
              { value: "light", label: tr("خفيفة") },
              { value: "medium", label: tr("متوسطة") },
              { value: "high", label: tr("عالية") },
            ]}
          />
        </Card>

        <Card className={styles.row}>
          <div className={styles.rowText}>
            <span className={styles.rowTitle}>{tr("الكاميرا")}</span>
            <span className={styles.rowDesc}>{tr("تُستخدم للقراءة فقط، لا تُسجَّل أبدًا")}</span>
          </div>
          <select className={styles.select} value={camera} onChange={(e) => setCamera(e.target.value)}>
            <option value="built-in">{tr("الكاميرا المدمجة")}</option>
            <option value="external">{tr("كاميرا خارجية")}</option>
          </select>
        </Card>
      </div>

      <div className={styles.sectionTitle}>{tr("الخصوصية")}</div>
      <Card className={styles.row}>
        <div className={styles.rowText}>
          <span className={styles.rowTitle}>{tr("حذف بياناتي")}</span>
          <span className={styles.rowDesc}>{tr("يحذف حسابك وكل بياناتك الرقمية نهائيًا")}</span>
        </div>
        <Button variant="danger" icon={<IconTrash size={17} />} onClick={() => setConfirmOpen(true)}>
          {tr("حذف")}
        </Button>
      </Card>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        icon={
          <span style={{ background: "var(--color-danger-bg)", color: "var(--color-danger)", width: "100%", height: "100%", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <IconTrash size={24} />
          </span>
        }
        title={tr("حذف بياناتك؟")}
        description={tr("سيتم حذف حسابك وكل جلساتك وتقاريرك نهائيًا. لا يمكن التراجع عن هذا الإجراء.")}
      >
        <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
          {tr("إلغاء")}
        </Button>
        <Button variant="danger" onClick={handleDelete}>
          {tr("حذف نهائيًا")}
        </Button>
      </Modal>
    </AppLayout>
  );
}
