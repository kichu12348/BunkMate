import type { FormEvent } from "react";
import { cx } from "../../../../components/functions/cx";
import { ActionButton, Icon, ui } from "../../../../components/Ui";
import { dateLabel } from "../../functions/publications";
import styles from "./SeatLookupForm.module.css";

/** Exam date and registration ID lookup form for students. */
export function SeatLookupForm({
  dates,
  selectedDate,
  registration,
  busy,
  offline,
  onDateChange,
  onRegistrationChange,
  onSubmit,
}: {
  dates: string[];
  selectedDate: string;
  registration: string;
  busy: boolean;
  offline: boolean;
  onDateChange: (date: string) => void;
  onRegistrationChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className={cx(ui.surface, ui.stack, styles.form)} onSubmit={onSubmit}>
      <label>
        Exam date
        <select
          value={selectedDate}
          disabled={busy}
          onChange={(event) => onDateChange(event.target.value)}
        >
          {dates.map((value) => (
            <option value={value} key={value}>
              {dateLabel.format(new Date(`${value}T00:00:00Z`))}
            </option>
          ))}
        </select>
      </label>
      <label>
        Registration ID
        <input
          value={registration}
          placeholder="Enter your registration ID"
          maxLength={32}
          disabled={busy}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          onChange={(event) =>
            onRegistrationChange(event.target.value.toUpperCase())
          }
        />
      </label>
      <ActionButton disabled={offline || busy || !registration.trim()}>
        <Icon name="search-outline" />
        {busy ? "Finding your seat…" : "Find my seat"}
      </ActionButton>
    </form>
  );
}
