import { DetailIcon } from "../../../../components/Ui";
import type { OverviewCardItem } from "../../functions/subjectHelpers";
import styles from "./SubjectOverview.module.css";

/** Two-column grid of subject attendance stat cards. */
export function SubjectOverview({ cards }: { cards: OverviewCardItem[] }) {
  return (
    <div className={styles.stats}>
      {cards.map((card) => (
        <div className={styles.card} key={card.label}>
          <DetailIcon icon={card.icon} tone={card.tone} />
          <strong>{card.value}</strong>
          <span>{card.label}</span>
        </div>
      ))}
    </div>
  );
}
