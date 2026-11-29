import { cx } from "../../../../components/functions/cx";
import { Icon, ProgressBar, ui } from "../../../../components/Ui";
import styles from "./PerformanceCard.module.css";

/** Assignment score summary card with 10px progress bar. */
export function PerformanceCard({
  score,
  maximum,
  percentage,
}: {
  score: number;
  maximum: number;
  percentage: number;
}) {
  return (
    <section className={cx(ui.surface, ui.stack)}>
      <div className={ui.spread}>
        <h2 className={styles.heading}>
          <Icon name="analytics-outline" size={18} className={styles.icon} />
          Performance
        </h2>
        <strong>{percentage}%</strong>
      </div>
      <ProgressBar
        value={percentage}
        tone="accent"
        height={10}
        label="Performance"
      />
      <p className={cx(ui.muted, styles.summary)}>
        Score: <strong>{score}</strong> / {maximum}
      </p>
    </section>
  );
}
