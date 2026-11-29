import { percentage } from "@bunkmate/core/attendance";
import type { Subject } from "@bunkmate/core/attendance-types";
import { Icon } from "../../../../components/Ui";
import styles from "./DutyImpact.module.css";

export interface SubjectImpact {
  subject: Subject;
  current: number;
  projected: number;
}

/** Horizontal projection strip showing expected percentage boost per subject. */
export function DutyImpact({ impacts }: { impacts: SubjectImpact[] }) {
  return (
    <section className={styles.impact}>
      <h2>
        <Icon name="trending-up" size={16} className={styles.headingIcon} />
        Expected Impact
      </h2>
      {impacts.length ? (
        <div className={styles.list}>
          {impacts.map(({ subject, current, projected }) => (
            <div key={subject.id} className={styles.item}>
              <h3>{subject.name}</h3>
              <p>
                {percentage(current)} <Icon name="arrow-forward" size={12} />{" "}
                <strong>{percentage(projected)}</strong>
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className={styles.empty}>
          No absent periods covered by duty leave yet.
        </p>
      )}
    </section>
  );
}
