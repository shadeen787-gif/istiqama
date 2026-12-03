import { useState } from "react";
import { AdminLayout } from "../../../layouts/AdminLayout";
import { Card } from "../../../components/Card/Card";
import { Toggle } from "../../../components/Toggle/Toggle";
import { Button } from "../../../components/Button/Button";
import styles from "./AdminSettings.module.css";

import { tr } from "../../../i18n";
export function AdminSettings() {
  const [sessionMinutes, setSessionMinutes] = useState(45);
  const [language, setLanguage] = useState("ar");
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [weeklyDigest, setWeeklyDigest] = useState(true);
  const [policy, setPolicy] = useState(tr("الكاميرا تُستخدم للقراءة فقط ولا يتم حفظ الصور أو الفيديو."));

  return (
    <AdminLayout>
      <div className={styles.header}>
        <h1 className={styles.title}>{tr("الإعدادات")}</h1>
        <p className={styles.subtitle}>{tr("إعدادات عامة للنظام تنطبق على كل المستخدمين.")}</p>
      </div>

      <div className={styles.section}>
        <Card className={styles.row}>
          <div className={styles.rowText}>
            <span className={styles.rowTitle}>{tr("مدة الجلسة الافتراضية")}</span>
            <span className={styles.rowDesc}>{tr("الحد الأقصى المقترح لجلسة المراقبة الواحدة")}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input
              type="number"
              className={styles.numberInput}
              value={sessionMinutes}
              min={10}
              max={180}
              onChange={(e) => setSessionMinutes(Number(e.target.value))}
            />
            <span className={styles.rowDesc}>{tr("دقيقة")}</span>
          </div>
        </Card>

        <Card className={styles.row}>
          <div className={styles.rowText}>
            <span className={styles.rowTitle}>{tr("لغة النظام الافتراضية")}</span>
            <span className={styles.rowDesc}>{tr("اللغة التي تظهر للمستخدمين الجدد")}</span>
          </div>
          <select className={styles.select} value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="ar">{tr("العربية")}</option>
            <option value="en">English</option>
          </select>
        </Card>

        <Card className={styles.row}>
          <Toggle
            title={tr("تنبيهات البريد الإلكتروني")}
            description={tr("إرسال تنبيه للمسؤول عند نشاط غير معتاد")}
            checked={emailAlerts}
            onChange={setEmailAlerts}
          />
        </Card>

        <Card className={styles.row}>
          <Toggle
            title={tr("ملخص أسبوعي")}
            description={tr("تقرير أداء أسبوعي يُرسل لبريد المسؤول")}
            checked={weeklyDigest}
            onChange={setWeeklyDigest}
          />
        </Card>
      </div>

      <div className={styles.sectionTitle}>{tr("نص سياسة الخصوصية الظاهر للمستخدم")}</div>
      <Card className={styles.policyCard}>
        <textarea className={styles.textarea} value={policy} onChange={(e) => setPolicy(e.target.value)} />
        <div className={styles.rowDesc}>{tr("يظهر هذا النص في الصفحة الرئيسية وشاشة المراقبة لدى كل المستخدمين.")}</div>
      </Card>

      <div className={styles.saveRow} style={{ marginTop: "var(--space-6)" }}>
        <Button variant="primary">{tr("حفظ الإعدادات")}</Button>
      </div>
    </AdminLayout>
  );
}
