import {
  emptyRoom,
  floorLabel,
  roomFloor,
  splitRegisterList,
  type DraftRoom,
  type SeatLayout,
  type SubjectRoster,
} from "../../../../../../domain/exam-seating";
import { cx } from "../../../../../../components/functions/cx";
import {
  Icon,
  TextButton,
  toneClass,
  ui,
} from "../../../../../../components/Ui";
import { inputNumber } from "../../functions/noticeImport";
import styles from "./RoomReview.module.css";

/** Collapsible room allocation editor for verifying rosters, printed totals, and bench geometry. */
export function RoomReview({
  row,
  index,
  count,
  errors,
  update,
  remove,
}: {
  row: DraftRoom;
  index: number;
  count: number;
  errors: string[];
  update: (room: DraftRoom) => void;
  remove: () => void;
}) {
  const change = (values: Partial<DraftRoom>) => update({ ...row, ...values });
  const layout = (values: Partial<SeatLayout>) =>
    change({ layout: { ...row.layout, ...values } });
  const group = (position: number, values: Partial<SubjectRoster>) =>
    change({
      groups: row.groups.map((item, idx) =>
        idx === position ? { ...item, ...values } : item,
      ),
    });

  return (
    <details
      className={cx(ui.surface, styles.room)}
      open={errors.length > 0 || undefined}
    >
      <summary>
        <strong>{row.room || `Room ${index + 1} needs a label`}</strong>
        <span
          className={
            errors.length ? cx(ui.statusText, toneClass("danger")) : ui.muted
          }
        >
          {count} IDs{errors.length ? " · needs review" : ""}
        </span>
      </summary>
      <div className={ui.stack}>
        <div className={styles.fields}>
          <label>
            Room
            <input
              value={row.room}
              onChange={(event) => change({ room: event.target.value })}
              maxLength={64}
            />
          </label>
          <label>
            Block
            <input
              value={row.block}
              placeholder="Optional"
              onChange={(event) => change({ block: event.target.value })}
              maxLength={48}
            />
          </label>
          <label>
            Printed room total
            <input
              type="number"
              min={1}
              max={1600}
              value={row.printedTotal ?? ""}
              placeholder="Required"
              onChange={(event) =>
                change({ printedTotal: inputNumber(event.target.value) })
              }
            />
          </label>
          <label>
            Floor
            <select
              value={row.floorOverride ?? ""}
              onChange={(event) =>
                change({ floorOverride: inputNumber(event.target.value) })
              }
            >
              <option value="">
                Automatic · {floorLabel(roomFloor(row.room))}
              </option>
              {[0, 1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {floorLabel(value)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className={styles.rosters}>
          <legend>Subject rosters</legend>
          {row.groups.map((roster, position) => (
            <div className={cx(ui.stack, styles.roster)} key={position}>
              <div className={styles.fields}>
                <label>
                  Subject code
                  <input
                    value={roster.subject}
                    maxLength={24}
                    onChange={(event) =>
                      group(position, {
                        subject: event.target.value.toUpperCase(),
                      })
                    }
                  />
                </label>
                <label>
                  Printed subject count
                  <input
                    type="number"
                    min={0}
                    max={1600}
                    value={roster.printedCount ?? ""}
                    placeholder="If printed"
                    onChange={(event) =>
                      group(position, {
                        printedCount: inputNumber(event.target.value),
                      })
                    }
                  />
                </label>
              </div>
              <label>
                Registration IDs
                <textarea
                  rows={4}
                  value={roster.registrationList}
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={32_000}
                  onChange={(event) =>
                    group(position, {
                      registrationList: event.target.value.toUpperCase(),
                    })
                  }
                />
              </label>
              <div className={ui.spread}>
                <span className={ui.muted}>
                  {splitRegisterList(roster.registrationList).ids.length}{" "}
                  readable IDs
                </span>
                {row.groups.length > 1 && (
                  <TextButton
                    tone="danger"
                    onClick={() =>
                      change({
                        groups: row.groups.filter(
                          (_, item) => item !== position,
                        ),
                      })
                    }
                  >
                    Remove subject
                  </TextButton>
                )}
              </div>
            </div>
          ))}
          <TextButton
            disabled={row.groups.length >= 20}
            onClick={() =>
              change({ groups: [...row.groups, emptyRoom().groups[0]] })
            }
          >
            <Icon name="add" />
            Add subject
          </TextButton>
        </fieldset>
        <details className={styles.layout}>
          <summary>
            Bench layout ·{" "}
            {row.layout.estimate
              ? `${row.layout.columns} columns × ${row.layout.rows} rows`
              : "Room only"}
          </summary>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={row.layout.estimate}
              onChange={(event) => layout({ estimate: event.target.checked })}
            />
            Estimate a seat in this room
          </label>
          {row.layout.estimate && (
            <div className={styles.fields}>
              <label>
                Rows
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={row.layout.rows || ""}
                  onChange={(event) =>
                    layout({ rows: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                Columns
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={row.layout.columns || ""}
                  onChange={(event) =>
                    layout({ columns: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                Seats per bench
                <select
                  value={row.layout.perBench}
                  onChange={(event) =>
                    layout({ perBench: event.target.value === "3" ? 3 : 2 })
                  }
                >
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
              </label>
            </div>
          )}
          {row.layout.estimate && (
            <p className={ui.muted}>
              Registration order runs from the front to the back of each column,
              then starts at the front of the next column. AM, CS, EC and EE are
              departments; each bench has at most one student from each
              department.
            </p>
          )}
        </details>
        {!!errors.length && (
          <ul className={styles.errors}>
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        <TextButton tone="danger" onClick={remove}>
          Remove room
        </TextButton>
      </div>
    </details>
  );
}
