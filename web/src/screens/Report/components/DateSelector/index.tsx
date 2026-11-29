import { localDate } from "@bunkmate/core/attendance";
import { ActionButton, Icon } from "../../../../components/Ui";
import { chipDate, shortDate } from "../../functions/absenteeReport";
import styles from "./DateSelector.module.css";

/** Date-picker trigger button and removable selected-date chip strip. */
export function DateSelector({
  dates,
  onOpenCalendar,
  onRemoveDate,
}: {
  dates: string[];
  onOpenCalendar: () => void;
  onRemoveDate: (date: string) => void;
}) {
  const sorted = dates.slice().sort();

  return (
    <div className={styles.selector}>
      <p>Showing report for:</p>
      <ActionButton type="button" onClick={onOpenCalendar}>
        <Icon name="calendar-outline" />
        <span className={styles.label}>
          {dates.length === 1
            ? shortDate.format(localDate(dates[0]))
            : `${dates.length} dates selected`}
        </span>
        <Icon name="chevron-down" size={16} />
      </ActionButton>
      <div className={styles.chips}>
        {sorted.map((date) => (
          <span key={date} className={styles.chip}>
            {chipDate.format(localDate(date))}
            <button
              type="button"
              aria-label={`Remove ${chipDate.format(localDate(date))}`}
              onClick={() => onRemoveDate(date)}
            >
              <Icon name="close-circle" size={16} />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
