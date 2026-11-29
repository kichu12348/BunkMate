import {
  examSessions,
  floorLabel,
  type SeatingLookup,
} from "../../../../domain/exam-seating";
import { cx } from "../../../../components/functions/cx";
import { DetailIcon, ui } from "../../../../components/Ui";
import styles from "./SeatResult.module.css";

/** Room allocation and visual bench-position grid for a matched student registration ID. */
export function SeatResult({ result }: { result: SeatingLookup }) {
  const seat = result.seat;

  return (
    <section className={cx(ui.surface, ui.stack)}>
      <div className={styles.heading}>
        <DetailIcon
          icon="location-outline"
          tone="accent"
          className={styles.detailIcon}
        />
        <div>
          <h2>
            {/^\d/.test(result.room) ? `Room ${result.room}` : result.room}
          </h2>
          <p className={ui.muted}>
            {[result.block, floorLabel(result.floor)]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <p>
        {examSessions[result.session]}
        {result.startsAt ? ` · ${result.startsAt}` : ""} · {result.subject}
      </p>
      {result.title && <p className={ui.muted}>{result.title}</p>}
      {seat ? (
        <>
          <div className={styles.estimate}>
            <h3>Estimated seat</h3>
            <p>
              <strong>Row {seat.row}</strong> ·{" "}
              <strong>Column {seat.column}</strong> ·{" "}
              <strong>
                Bench position {seat.benchPosition} of {seat.perBench}
              </strong>
            </p>
          </div>
          <div className={styles.map} aria-hidden="true">
            <span>Front of room</span>
            <div
              className={styles.grid}
              style={{
                gridTemplateColumns: `repeat(${seat.columns}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: seat.rows * seat.columns }, (_, index) => {
                const marked =
                  Math.floor(index / seat.columns) + 1 === seat.row &&
                  (index % seat.columns) + 1 === seat.column;
                return (
                  <span
                    className={cx(styles.bench, marked && styles.selectedSeat)}
                    key={index}
                  >
                    {marked ? seat.benchPosition : <span />}
                  </span>
                );
              })}
            </div>
          </div>
          <p className={ui.muted}>
            Registration order runs front to back in each column. Rows count
            from the front and columns from the left as you face the front.
            Students sharing a bench are from different departments. Follow the
            invigilator’s assigned seat.
          </p>
        </>
      ) : (
        <p className={ui.muted}>Check your seat with the invigilator.</p>
      )}
    </section>
  );
}
