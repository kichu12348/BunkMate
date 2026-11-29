import {
  ActionButton,
  Icon,
  SettingsCard,
  SettingsSection,
} from "../../../../components/Ui";
import styles from "./AcademicSection.module.css";

/** Academic year and semester selectors plus manual attendance refresh action. */
export function AcademicSection({
  selectedYear,
  selectedSemester,
  busy,
  offline,
  onSelectYear,
  onSelectSemester,
  onRefresh,
}: {
  selectedYear: string;
  selectedSemester: string;
  busy: boolean;
  offline: boolean;
  onSelectYear: () => void;
  onSelectSemester: () => void;
  onRefresh: () => void;
}) {
  return (
    <SettingsSection title="Academic Settings" icon="book-outline">
      <SettingsCard className={styles.academic}>
        <div>
          <p id="settings-year">Academic Year</p>
          <button
            type="button"
            className={styles.dropdown}
            aria-label={`Academic Year, ${selectedYear}`}
            disabled={busy || offline}
            onClick={onSelectYear}
          >
            {selectedYear}
            <Icon
              name="chevron-down"
              size={18}
              className={styles.dropdownIcon}
            />
          </button>
        </div>
        <div>
          <p id="settings-semester">Semester</p>
          <button
            type="button"
            className={styles.dropdown}
            aria-label={`Semester, ${selectedSemester}`}
            disabled={busy || offline}
            onClick={onSelectSemester}
          >
            {selectedSemester}
            <Icon
              name="chevron-down"
              size={18}
              className={styles.dropdownIcon}
            />
          </button>
        </div>
        <ActionButton
          type="button"
          variant="primary"
          disabled={busy || offline}
          onClick={onRefresh}
        >
          <Icon name="refresh-outline" />
          {busy ? "Refreshing…" : "Refresh Attendance"}
        </ActionButton>
      </SettingsCard>
    </SettingsSection>
  );
}
