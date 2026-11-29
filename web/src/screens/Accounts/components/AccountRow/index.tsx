import type { Profile } from "../../../../domain/models";
import { cx } from "../../../../components/functions/cx";
import { Icon, IconButton } from "../../../../components/Ui";
import styles from "./AccountRow.module.css";

/** List item displaying a saved student account with active badge or switch/remove actions. */
export function AccountRow({
  account,
  active,
  disabled,
  onSelect,
  onRemove,
}: {
  account: Profile;
  active: boolean;
  disabled: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const details = (
    <>
      <span className={styles.avatar}>
        <Icon name="person" />
      </span>
      <span className={styles.info}>
        <strong>
          {account.name} {active && <small>Active</small>}
        </strong>
        <span>
          {active ? "Currently signed in" : "Tap to switch to this account"}
        </span>
      </span>
    </>
  );

  return (
    <li className={cx(styles.row, active && styles.active)}>
      {active ? (
        <div className={styles.details}>
          {details}
          <Icon
            name="checkmark-circle"
            size={22}
            className={styles.detailsIcon}
          />
        </div>
      ) : (
        <>
          <button
            type="button"
            className={styles.details}
            disabled={disabled}
            onClick={onSelect}
          >
            {details}
          </button>
          <IconButton
            aria-label={`Remove ${account.name}`}
            className={styles.removeButton}
            disabled={disabled}
            onClick={onRemove}
          >
            <Icon name="trash-outline" />
          </IconButton>
        </>
      )}
    </li>
  );
}
