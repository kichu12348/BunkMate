import { cx } from "../../../../components/functions/cx";
import styles from "./DashboardSkeleton.module.css";

const filterChipWidths = ["42%", "68%", "72%", "52%"] as const;
const subjectTitleWidths = ["74%", "58%", "80%"] as const;

/** Shimmering placeholder matching the overall card, filter chips, and subject cards while loading. */
export function DashboardSkeleton() {
  return (
    <div className={styles.skeleton} role="status" aria-busy="true">
      <span className="sr-only">Loading attendance</span>

      <section className={styles.overallCard} aria-hidden="true">
        <div className={styles.overallTitle}>
          <span className={cx(styles.bone, styles.overallHeading)} />
          <span className={cx(styles.bone, styles.overallIcon)} />
        </div>
        <div className={styles.overallBody}>
          <div className={styles.score}>
            <span className={cx(styles.bone, styles.scoreValue)} />
            <span className={cx(styles.bone, styles.scoreCount)} />
            <span className={cx(styles.bone, styles.scoreUpdated)} />
          </div>
          <div className={styles.statusCounts}>
            {[0, 1, 2].map((item) => (
              <div className={styles.statusItem} key={item}>
                <span className={cx(styles.bone, styles.statusValue)} />
                <span className={cx(styles.bone, styles.statusLabel)} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className={styles.filterRow} aria-hidden="true">
        {filterChipWidths.map((width, index) => (
          <div className={styles.filterChip} key={index}>
            <span
              className={cx(styles.bone, styles.filterChipBar)}
              style={{ width }}
            />
          </div>
        ))}
      </div>

      <section className={styles.section} aria-hidden="true">
        <div className={styles.sectionHeading}>
          <span className={cx(styles.bone, styles.sectionIcon)} />
          <span className={cx(styles.bone, styles.sectionTitle)} />
        </div>
        {subjectTitleWidths.map((width, index) => (
          <div className={styles.subjectCard} key={index}>
            <div className={styles.subjectRow}>
              <div className={styles.subjectTitles}>
                <span
                  className={cx(styles.bone, styles.subjectName)}
                  style={{ width }}
                />
                <span className={cx(styles.bone, styles.subjectCode)} />
              </div>
              <span className={cx(styles.bone, styles.statusBadge)} />
            </div>
            <div className={styles.subjectStats}>
              <div className={styles.statItem}>
                <span className={cx(styles.bone, styles.statLabel)} />
                <span className={cx(styles.bone, styles.statValue)} />
              </div>
              <div className={styles.statItem}>
                <span className={cx(styles.bone, styles.statLabel)} />
                <span className={cx(styles.bone, styles.statValue)} />
              </div>
            </div>
            <div className={styles.progressRow}>
              <span className={cx(styles.bone, styles.progressBar)} />
              <span className={cx(styles.bone, styles.progressText)} />
            </div>
            <span className={cx(styles.bone, styles.advice)} />
          </div>
        ))}
      </section>
    </div>
  );
}
