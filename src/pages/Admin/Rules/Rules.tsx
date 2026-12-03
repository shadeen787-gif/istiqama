import { useEffect, useState } from "react";
import { AdminLayout } from "../../../layouts/AdminLayout";
import { Card } from "../../../components/Card/Card";
import { Slider } from "../../../components/Slider/Slider";
import { SegmentedControl } from "../../../components/SegmentedControl/SegmentedControl";
import { Button } from "../../../components/Button/Button";
import { Alert } from "../../../components/Alert/Alert";
import { Skeleton } from "../../../components/Skeleton/Skeleton";
import { LoadError } from "../../../components/LoadError/LoadError";
import { IconSliders, IconCheck } from "../../../components/Icons/Icons";
import { useAdminQuery } from "../../../hooks/useAdminQuery";
import { loadRules, saveRules } from "../../../lib/appData";
import { describeDbError } from "../../../lib/adminData";
import { validateRules, type AlertType, type AppRules } from "../../../lib/rules";
import styles from "./Rules.module.css";

import { tr } from "../../../i18n";
/** القواعد تُقرأ من جدول app_rules وتُحفظ فيه — وكل جلسة مراقبة جديدة تقرأها. */
export function AdminRules() {
  const { data, loading, error, reload } = useAdminQuery(loadRules);

  if (loading) {
    return (
      <AdminLayout>
        <Skeleton height={86} radius="var(--radius-lg)" />
        <div className={styles.grid} style={{ marginTop: "var(--space-5)" }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={150} radius="var(--radius-lg)" />
          ))}
        </div>
      </AdminLayout>
    );
  }
  if (error || !data) {
    return (
      <AdminLayout>
        <LoadError message={error ?? tr("تعذّر تحميل القواعد")} onRetry={reload} />
      </AdminLayout>
    );
  }
  return <RulesForm initial={data} />;
}

function RulesForm({ initial }: { initial: AppRules }) {
  const [warningSec, setWarningSec] = useState(initial.warningSec);
  const [alertSec, setAlertSec] = useState(initial.alertSec);
  const [repeatCount, setRepeatCount] = useState(initial.repeatCount);
  const [idleMin, setIdleMin] = useState(initial.idleMin);
  const [alertType, setAlertType] = useState<AlertType>(initial.alertType);
  const [saved, setSaved] = useState(true);
  const [justSaved, setJustSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function handleChange<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setSaved(false);
      setJustSaved(false);
      setSaveError(null);
    };
  }

  async function handleSave() {
    const values: AppRules = { warningSec, alertSec, repeatCount, idleMin, alertType };
    const problem = validateRules(values);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await saveRules(values);
      setSaved(true);
      setJustSaved(true);
    } catch (err) {
      console.error("[admin] فشل حفظ القواعد", err);
      setSaveError(describeDbError(err));
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setJustSaved(false), 2600);
    return () => clearTimeout(t);
  }, [justSaved]);

  return (
    <AdminLayout>
      <div className={styles.banner}>
        <span className={styles.bannerIcon}>
          <IconSliders size={22} />
        </span>
        <div>
          <div className={styles.bannerTitle}>{tr("قواعد التدخل")}</div>
          <div className={styles.bannerSub}>
            {tr("هذي القيم تتحكم مباشرة في وقت تنبيه كل مستخدمين استقامة. أي تعديل يُطبَّق على الجلسات الجديدة فقط.")}
          </div>
        </div>
        <div className={styles.bannerActions}>
          {!saved && (
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span className={styles.dirtyDot} />
              <span className={styles.dirtyText}>{tr("تغييرات غير محفوظة")}</span>
            </span>
          )}
          {saved && justSaved && (
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <IconCheck size={16} />
              <span className={styles.dirtyText}>{tr("تم الحفظ")}</span>
            </span>
          )}
          <Button variant={saved ? "subtle" : "primary"} disabled={saved || saving} onClick={handleSave}>
            {saving ? tr("جارٍ الحفظ…") : tr("حفظ التغييرات")}
          </Button>
        </div>
      </div>

      {saveError && (
        <Alert tone="danger" className={styles.saveError}>
          {saveError}
        </Alert>
      )}

      <div className={styles.grid}>
        <Card className={styles.ruleCard}>
          <Slider
            label={tr("بداية المؤشر الأصفر")}
            value={warningSec}
            min={5}
            max={90}
            unit={tr(" ث")}
            onChange={handleChange(setWarningSec)}
            minLabel={tr("5 ث")}
            maxLabel={tr("90 ث")}
          />
          <p className={styles.ruleDesc}>{tr("المدة اللي لازم ينحرف فيها المستخدم قبل ما يظهر له مؤشر أصفر.")}</p>
        </Card>

        <Card className={styles.ruleCard}>
          <Slider
            label={tr("التنبيه")}
            value={alertSec}
            min={20}
            max={180}
            unit={tr(" ث")}
            onChange={handleChange(setAlertSec)}
            minLabel={tr("20 ث")}
            maxLabel={tr("180 ث")}
          />
          <p className={styles.ruleDesc}>{tr("المدة اللي بعدها يتحول المؤشر لتنبيه أحمر يقترح تمرين.")}</p>
        </Card>

        <Card className={styles.ruleCard}>
          <Slider
            label={tr("تكرار الخطأ")}
            value={repeatCount}
            min={1}
            max={10}
            unit={tr(" مرات")}
            onChange={handleChange(setRepeatCount)}
            minLabel="1"
            maxLabel="10"
          />
          <p className={styles.ruleDesc}>{tr("عدد مرات تكرار نفس الانحراف قبل ما نقترح تمرين مخصص له.")}</p>
        </Card>

        <Card className={styles.ruleCard}>
          <Slider
            label={tr("الخمول")}
            value={idleMin}
            min={15}
            max={90}
            unit={tr(" د")}
            onChange={handleChange(setIdleMin)}
            minLabel={tr("15 د")}
            maxLabel={tr("90 د")}
          />
          <p className={styles.ruleDesc}>{tr("مدة عدم الحركة قبل ما نقترح وقفة تنشيط، حتى لو كانت الوضعية سليمة.")}</p>
        </Card>
      </div>

      <Card className={styles.typeCard}>
        <div className={styles.typeTitle}>{tr("نوع التنبيه الافتراضي")}</div>
        <SegmentedControl
          name="alert-type"
          value={alertType}
          onChange={handleChange((v: string) => setAlertType(v as AlertType))}
          options={[
            { value: "silent", label: tr("صامت") },
            { value: "light", label: tr("خفيف") },
            { value: "sound", label: tr("صوت") },
          ]}
        />
      </Card>
    </AdminLayout>
  );
}
