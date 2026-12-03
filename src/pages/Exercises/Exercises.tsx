import { useNavigate } from "react-router-dom";
import { AppLayout } from "../../layouts/AppLayout";
import { ExerciseCard } from "../../components/ExerciseCard/ExerciseCard";
import { IconNeck, IconShoulders, IconBackBody, IconSpark } from "../../components/Icons/Icons";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { LoadError } from "../../components/LoadError/LoadError";
import { useAdminQuery } from "../../hooks/useAdminQuery";
import { loadExercises } from "../../lib/appData";
import { enabledOnly } from "../../lib/exerciseLogic";
import { AREA_LABELS, AREA_ORDER, type Exercise } from "../../data/exercises";
import styles from "./Exercises.module.css";

import { num, tr } from "../../i18n";
const GROUP_ICON: Record<Exercise["area"], React.ComponentType<{ size?: number }>> = {
  neck: IconNeck,
  shoulders: IconShoulders,
  back: IconBackBody,
  activation: IconSpark,
};

export function Exercises() {
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAdminQuery(loadExercises);
  const exercises = data ? enabledOnly(data) : [];

  return (
    <AppLayout>
      <div className={styles.header}>
        <h1 className={styles.title}>{tr("تمارين قصيرة، كل واحد له سبب")}</h1>
        <p className={styles.subtitle}>
          {tr("تمارين قصيرة من عشرين إلى أربعين ثانية. يقترحها لك استقامة تلقائيًا حسب ما يحتاجه جسدك، أو ابدأ أي واحد منها بنفسك الآن.")}
        </p>
      </div>

      {loading && (
        <div className={styles.cards}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={150} radius="var(--radius-lg)" />
          ))}
        </div>
      )}

      {!loading && error && <LoadError message={error} onRetry={reload} />}

      {!loading && !error && exercises.length === 0 && (
        <p className={styles.subtitle}>{tr("ما فيه تمارين متاحة الآن. جرّب مرة ثانية بعد شوي.")}</p>
      )}

      {!loading && !error && AREA_ORDER.map((area) => {
        const Icon = GROUP_ICON[area];
        const items = exercises.filter((e) => e.area === area);
        if (items.length === 0) return null;
        return (
          <section key={area} className={styles.group}>
            <div className={styles.groupHead}>
              <span className={styles.groupIcon}>
                <Icon size={18} />
              </span>
              <h2 className={styles.groupTitle}>{AREA_LABELS[area]}</h2>
            </div>
            <div className={styles.cards}>
              {items.map((ex) => (
                <ExerciseCard
                  key={ex.id}
                  icon={<Icon size={20} />}
                  name={ex.name}
                  area={ex.areaLabel}
                  duration={`${num(ex.duration)} ${tr("ث")}`}
                  onStart={() => navigate(`/exercise/${ex.id}`, { state: { from: "exercises" } })}
                />
              ))}
            </div>
          </section>
        );
      })}
    </AppLayout>
  );
}
