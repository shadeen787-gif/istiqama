import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppLayout } from "../../layouts/AppLayout";
import { Card } from "../../components/Card/Card";
import { Button } from "../../components/Button/Button";
import { IconNeck, IconShoulders, IconSpark, IconChevron, IconActivity } from "../../components/Icons/Icons";
import { loadSessions, aggregateWeeks, aggregateMonths } from "../../lib/reportData";
import styles from "./Report.module.css";

import { num, tr } from "../../i18n";
function formatMinutes(min: number) {
  return num(Math.round(min));
}

export function Report() {
  const navigate = useNavigate();
  const { weeks, months } = useMemo(() => {
    const sessions = loadSessions();
    const weeks = aggregateWeeks(sessions);
    const months = aggregateMonths(weeks);
    return { weeks, months };
  }, []);

  const [selectedKey, setSelectedKey] = useState(weeks[0]?.key);
  const week = weeks.find((w) => w.key === selectedKey) ?? weeks[0];
  const month = months[0];

  const scaleMax = 45;
  const markPct = week?.avgFirstDeviationMin != null ? Math.min(100, (week.avgFirstDeviationMin / scaleMax) * 100) : 0;

  function weekLabel(w: (typeof weeks)[number], index: number) {
    if (w.isCurrent) return tr("هذا الأسبوع");
    if (index === 1 || (weeks[0]?.isCurrent && index === 1)) return tr("الأسبوع الماضي");
    return w.rangeLabel;
  }

  return (
    <AppLayout>
      <div className={styles.header}>
        <h1 className={styles.title}>{tr("تقريرك")}</h1>
        {week && <span className={styles.range}>{week.rangeLabel}</span>}
      </div>

      <div className={styles.weekTabs}>
        {weeks.map((w, i) => (
          <button
            key={w.key}
            className={styles.weekTab}
            data-active={w.key === week?.key}
            onClick={() => setSelectedKey(w.key)}
          >
            {weekLabel(w, i)}
          </button>
        ))}
      </div>

      {!week || week.sessionCount === 0 ? (
        <Card className={styles.empty}>
          <span className={styles.emptyIcon}>
            <IconActivity size={22} />
          </span>
          <p className={styles.emptyText}>
            {week?.isCurrent
              ? tr("ما سجّلنا أي جلسة مراقبة هذا الأسبوع بعد. ابدأ المراقبة عشان نبدأ نجمع تقريرك.")
              : tr("ما فيه بيانات لهذا الأسبوع.")}
          </p>
          <Button variant="primary" onClick={() => navigate("/monitoring")}>
            {tr("ابدأ المراقبة")}
          </Button>
        </Card>
      ) : (
        <>
          <Card className={styles.hero}>
            <div className={styles.heroLabel}>{tr("بشكل عام")}</div>
            {week.avgFirstDeviationMin != null ? (
              <div className={styles.heroStat}>
                {tr("جسمك بدأ يتعب عند الدقيقة")} <b className="numeral">{formatMinutes(week.avgFirstDeviationMin)}</b> {tr("في المتوسط")}
              </div>
            ) : (
              <div className={styles.heroStat}>{tr("ما سجّلنا أي انحراف هذا الأسبوع — وضعيتك كانت ممتازة طول الوقت 🎉")}</div>
            )}
            {week.avgFirstDeviationMin != null && (
              <>
                <div className={styles.track}>
                  <div className={styles.trackFill} style={{ inlineSize: `${markPct}%` }} />
                  <div className={styles.trackMark} style={{ insetInlineStart: `${markPct}%` }} />
                </div>
                <div className={styles.trackLabels}>
                  <span>{tr("بداية الجلسة")}</span>
                  <span>{tr("٤٥ دقيقة")}</span>
                </div>
              </>
            )}
          </Card>

          <div className={styles.row}>
            <Card className={styles.storyCard}>
              <span
                className={styles.storyIcon}
                style={{ background: "var(--color-warning-bg)", color: "var(--color-warning)" }}
              >
                {week.dominantArea === "shoulders" ? <IconShoulders size={20} /> : <IconNeck size={20} />}
              </span>
              <div>
                <div className={styles.storyLabel}>{tr("أكثر جزء يحتاج انتباه")}</div>
                <div className={styles.storyText}>{week.dominantAreaLabel ?? tr("لسا ما عندنا بيانات كافية")}</div>
              </div>
            </Card>

            <Card className={styles.storyCard}>
              <span
                className={styles.storyIcon}
                style={{ background: "var(--color-success-bg)", color: "var(--color-success)" }}
              >
                <IconSpark size={20} />
              </span>
              <div>
                <div className={styles.storyLabel}>{tr("أفضل تحسّن")}</div>
                <div className={styles.storyText}>
                  {week.improvementMin == null
                    ? tr("بعد أكثر من جلسة بنقدر نقيس تحسّنك")
                    : week.improvementMin > 0
                      ? tr("قدرت تأخّر بداية الانحراف {m} دقائق خلال الأسبوع", { m: formatMinutes(Math.abs(week.improvementMin)) })
                      : week.improvementMin < 0
                        ? tr("بداية الانحراف تقدّمت {m} دقائق — خذ راحتك", { m: formatMinutes(Math.abs(week.improvementMin)) })
                        : tr("وضعيتك ثابتة خلال الأسبوع")}
                </div>
              </div>
            </Card>
          </div>

          <Card className={styles.goal}>
            <div>
              <div className={styles.goalLabel}>{tr("هدف الأسبوع القادم")}</div>
              <div className={styles.goalText}>
                {week.nextGoalMin != null
                  ? tr("نوصلك للدقيقة {m} قبل أول انحراف", { m: formatMinutes(week.nextGoalMin) })
                  : tr("ابدأ المراقبة عشان نحدد هدفك")}
              </div>
            </div>
            <Button
              variant="primary"
              style={{ background: "rgba(255,255,255,0.16)" }}
              onClick={() => navigate("/monitoring")}
              iconEnd={<IconChevron size={16} className="dir-flip" />}
            >
              {tr("ابدأ المراقبة")}
            </Button>
          </Card>
        </>
      )}

      <div className={styles.monthHeader}>{tr("تقرير الشهر")}</div>
      {month ? (
        <Card className={styles.monthCard}>
          <div className={styles.monthTitle}>{month.monthLabel}</div>
          <div className={styles.monthRow}>
            <div className={styles.monthPoint}>
              <span className={styles.monthPointLabel}>{tr("بداية الشهر")}</span>
              <span className={styles.monthPointValue}>
                {month.firstWeekMin != null ? tr("الدقيقة {m}", { m: formatMinutes(month.firstWeekMin) }) : "—"}
              </span>
            </div>
            <div className={styles.monthArrow}>
              <IconChevron size={18} className="dir-flip" />
            </div>
            <div className={styles.monthPoint}>
              <span className={styles.monthPointLabel}>{tr("نهاية الشهر")}</span>
              <span className={styles.monthPointValue}>
                {month.lastWeekMin != null ? tr("الدقيقة {m}", { m: formatMinutes(month.lastWeekMin) }) : "—"}
              </span>
            </div>
          </div>
          {month.improvementMin != null && (
            <div className={styles.monthNote} data-positive={month.improvementMin >= 0}>
              {month.improvementMin > 0
                ? tr("تحسّن بمقدار {m} دقائق خلال الشهر", { m: formatMinutes(Math.abs(month.improvementMin)) })
                : month.improvementMin < 0
                  ? tr("تراجع بمقدار {m} دقائق — لا بأس، استمر", { m: formatMinutes(Math.abs(month.improvementMin)) })
                  : tr("وضعيتك ثابتة خلال الشهر")}
            </div>
          )}
        </Card>
      ) : (
        <Card className={styles.monthEmpty}>
          <p>{tr("راح يظهر تقريرك الشهري هنا بعد ما يكتمل أول أسبوع من المراقبة.")}</p>
        </Card>
      )}
    </AppLayout>
  );
}
