import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AdminLayout } from "../../../layouts/AdminLayout";
import { Card } from "../../../components/Card/Card";
import { Toggle } from "../../../components/Toggle/Toggle";
import { Input } from "../../../components/Input/Input";
import { Button } from "../../../components/Button/Button";
import { Alert } from "../../../components/Alert/Alert";
import { Skeleton } from "../../../components/Skeleton/Skeleton";
import { LoadError } from "../../../components/LoadError/LoadError";
import { IconPlus, IconClose, IconTrash } from "../../../components/Icons/Icons";
import { AREA_LABELS, type Exercise } from "../../../data/exercises";
import { EXERCISE_PHOTOS } from "../../../data/exercisePhotos";
import { useAdminQuery } from "../../../hooks/useAdminQuery";
import { createCustomExercise, deleteCustomExercise, loadExercises, setExerciseEnabled } from "../../../lib/appData";
import { describeDbError } from "../../../lib/adminData";
import { validateImageFile } from "../../../lib/exerciseLogic";
import styles from "./AdminExercises.module.css";

import { tr } from "../../../i18n";
const AREA_OPTIONS = Object.entries(AREA_LABELS) as [Exercise["area"], string][];

const emptyForm = { name: "", area: "neck" as Exercise["area"], duration: 30, reps: "", trigger: "", successThreshold: "" };

export function AdminExercises() {
  const { data, loading, error, reload } = useAdminQuery(loadExercises);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const allExercises = data ?? [];

  function clearImage() {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImage(null);
    setImagePreview(null);
    setImageError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  function openModal() {
    setForm(emptyForm);
    clearImage();
    setFormError(null);
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    clearImage();
    setModalOpen(false);
  }

  function handleImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    if (!file) return clearImage();
    const problem = validateImageFile(file);
    if (problem) {
      setImage(null);
      setImagePreview(null);
      setImageError(problem);
      e.target.value = "";
      return;
    }
    setImageError(null);
    setImage(file);
    setImagePreview(URL.createObjectURL(file));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || saving) return;
    setSaving(true);
    setFormError(null);
    try {
      await createCustomExercise({
        name: form.name,
        area: form.area,
        durationSec: Math.min(180, Math.max(5, Number(form.duration) || 30)),
        reps: form.reps,
        trigger: form.trigger,
        successThreshold: form.successThreshold,
        image,
      });
      clearImage();
      setModalOpen(false);
      reload();
    } catch (err) {
      console.error("[admin] فشل إضافة التمرين", err);
      setFormError(describeDbError(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(ex: Exercise, next: boolean) {
    setBusyId(ex.id);
    setActionError(null);
    try {
      await setExerciseEnabled(ex.id, next);
      reload();
    } catch (err) {
      console.error("[admin] فشل تغيير حالة التمرين", err);
      setActionError(describeDbError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function removeCustom(ex: Exercise) {
    if (!window.confirm(tr("حذف التمرين «{name}» نهائيًا؟", { name: ex.name }))) return;
    setBusyId(ex.id);
    setActionError(null);
    try {
      await deleteCustomExercise(ex);
      reload();
    } catch (err) {
      console.error("[admin] فشل حذف التمرين", err);
      setActionError(describeDbError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AdminLayout>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{tr("التمارين")}</h1>
          <p className={styles.subtitle}>{tr("التحكم في التمارين المقترحة تلقائيًا للمستخدمين.")}</p>
        </div>
        <Button icon={<IconPlus size={18} />} onClick={openModal}>
          {tr("إضافة تمرين")}
        </Button>
      </div>

      {actionError && (
        <Alert tone="danger" className={styles.notice}>
          {actionError}
        </Alert>
      )}

      {loading && (
        <div className={styles.grid}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={240} radius="var(--radius-lg)" />
          ))}
        </div>
      )}

      {!loading && error && <LoadError message={error} onRetry={reload} />}

      {!loading && !error && (
      <div className={styles.grid}>
        {allExercises.map((ex) => {
          const isCustom = ex.isCustom;
          const isEnabled = ex.enabled;
          const photo = EXERCISE_PHOTOS[ex.id] ?? ex.imageUrl;
          const busy = busyId === ex.id;
          return (
            <Card key={ex.id} className={styles.card} data-enabled={isEnabled}>
              <div className={styles.top}>
                <div className={styles.topMain}>
                  {photo && <img src={photo} alt="" className={styles.thumb} loading="lazy" />}
                  <div>
                    <div className={styles.area}>{ex.areaLabel}</div>
                    <div className={styles.name}>{ex.name}</div>
                  </div>
                </div>
                {isCustom && (
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => removeCustom(ex)}
                    disabled={busy}
                    aria-label={tr("حذف التمرين")}
                  >
                    <IconTrash size={16} />
                  </button>
                )}
              </div>

              <div className={styles.metaGrid}>
                <div className={styles.metaItem}>
                  <div className={styles.metaLabel}>{tr("المدة")}</div>
                  <div className={styles.metaValue}>{ex.duration} {tr("ثانية")}</div>
                </div>
                <div className={styles.metaItem}>
                  <div className={styles.metaLabel}>{tr("التكرارات")}</div>
                  <div className={styles.metaValue}>{ex.reps}</div>
                </div>
              </div>

              <div className={styles.detailRow}>
                <b>{tr("يظهر:")} </b>
                {ex.trigger}
              </div>
              <div className={styles.detailRow}>
                <b>{tr("النجاح:")} </b>
                {ex.successThreshold}
              </div>

              <div className={styles.footer}>
                <Toggle
                  title={isEnabled ? tr("مفعّل") : tr("معطّل")}
                  checked={isEnabled}
                  disabled={busy}
                  onChange={(v) => toggleEnabled(ex, v)}
                />
                {isCustom && <span className={styles.customBadge}>{tr("مضاف يدويًا")}</span>}
              </div>
            </Card>
          );
        })}

        <button type="button" className={styles.addCard} onClick={openModal}>
          <span className={styles.addIcon}>
            <IconPlus size={22} />
          </span>
          <span className={styles.addLabel}>{tr("إضافة تمرين جديد")}</span>
          <span className={styles.addHint}>{tr("عرّف تمرينًا مخصصًا ليظهر ضمن المقترحات")}</span>
        </button>
      </div>
      )}

      {modalOpen && (
        <div className={styles.modalBackdrop} onClick={closeModal}>
          <form className={styles.modalPanel} onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>{tr("تمرين جديد")}</h2>
              <button type="button" className={styles.modalClose} onClick={closeModal} aria-label={tr("إغلاق")}>
                <IconClose size={18} />
              </button>
            </div>

            <Input
              label={tr("اسم التمرين")}
              placeholder={tr("مثال: تمديد الرسغين")}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
              autoFocus
            />

            <div className={styles.fieldRow}>
              <div className={styles.selectField}>
                <label className={styles.selectLabel}>{tr("المنطقة")}</label>
                <select
                  className={styles.select}
                  value={form.area}
                  onChange={(e) => setForm((f) => ({ ...f, area: e.target.value as Exercise["area"] }))}
                >
                  {AREA_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label={tr("المدة (ثانية)")}
                type="number"
                min={5}
                max={180}
                value={form.duration}
                onChange={(e) => setForm((f) => ({ ...f, duration: Number(e.target.value) }))}
              />
            </div>

            <Input
              label={tr("التكرارات")}
              placeholder={tr("مثال: ٨ تكرارات")}
              value={form.reps}
              onChange={(e) => setForm((f) => ({ ...f, reps: e.target.value }))}
            />
            <Input
              label={tr("يظهر عند")}
              placeholder={tr("مثال: عند تكرار انحناء الظهر")}
              value={form.trigger}
              onChange={(e) => setForm((f) => ({ ...f, trigger: e.target.value }))}
            />
            <Input
              label={tr("معيار النجاح")}
              placeholder={tr("مثال: اكتمال 3 تكرارات كاملة")}
              value={form.successThreshold}
              onChange={(e) => setForm((f) => ({ ...f, successThreshold: e.target.value }))}
            />

            <div className={styles.imageField}>
              <span className={styles.selectLabel}>{tr("صورة التمرين (اختياري)")}</span>
              <div className={styles.imageRow}>
                {imagePreview ? (
                  <img src={imagePreview} alt={tr("معاينة الصورة")} className={styles.imagePreview} />
                ) : (
                  <span className={styles.imagePlaceholder}>{tr("بدون صورة")}</span>
                )}
                <div className={styles.imageActions}>
                  <label className={styles.fileBtn}>
                    {image ? tr("تغيير الصورة") : tr("اختيار صورة")}
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleImage}
                      className={styles.fileInput}
                    />
                  </label>
                  {image && (
                    <button type="button" className={styles.linkBtn} onClick={clearImage}>
                      {tr("إزالة")}
                    </button>
                  )}
                </div>
              </div>
              <span className={styles.imageHint}>{tr("JPG أو PNG أو WebP أو GIF، حتى 2 ميجا. لو ما اخترت صورة تظهر أيقونة المنطقة.")}</span>
              {imageError && (
                <span className={styles.imageError} role="alert">
                  {imageError}
                </span>
              )}
            </div>

            {formError && <Alert tone="danger">{formError}</Alert>}

            <div className={styles.modalActions}>
              <Button type="button" variant="subtle" fullWidth onClick={closeModal} disabled={saving}>
                {tr("إلغاء")}
              </Button>
              <Button type="submit" fullWidth disabled={saving}>
                {saving ? tr("جارٍ الإضافة…") : tr("إضافة التمرين")}
              </Button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
