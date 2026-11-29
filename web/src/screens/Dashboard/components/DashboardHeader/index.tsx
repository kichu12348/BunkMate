import { cx } from "../../../../components/functions/cx";
import { GetApp } from "../../../../components/GetApp";
import { Chip, Icon, ui } from "../../../../components/Ui";
import styles from "./DashboardHeader.module.css";

/** Dashboard greeting header, public forum link, academic filter triggers, and app install button. */
export function DashboardHeader({
  name,
  schoolYear,
  semester,
  offline,
  onSelectYear,
  onSelectSemester,
}: {
  name?: string;
  schoolYear: string;
  semester: string;
  offline: boolean;
  onSelectYear: () => void;
  onSelectSemester: () => void;
}) {
  return (
    <header className={styles.header}>
      <div className={ui.spread}>
        <div>
          <h1>Hello, {name || "Student"}!</h1>
          <p>Track your attendance progress</p>
        </div>
        <div className={ui.inline} />
      </div>
      <div className={cx(ui.inline, styles.filters)}>
        <Chip
          className={styles.filterChip}
          disabled={offline}
          onClick={onSelectYear}
        >
          <Icon name="calendar-outline" size={16} />
          {schoolYear === "0" ? "All Years" : schoolYear}
        </Chip>
        <Chip
          className={styles.filterChip}
          disabled={offline}
          onClick={onSelectSemester}
        >
          <Icon name="school-outline" size={16} />
          {semester}
        </Chip>
        <GetApp className={styles.getApp} />
      </div>
    </header>
  );
}
