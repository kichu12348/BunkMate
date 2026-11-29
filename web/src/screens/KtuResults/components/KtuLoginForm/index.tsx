import { useState, type FormEvent } from "react";
import { cx } from "../../../../components/functions/cx";
import { ActionButton, Icon, IconButton, ui } from "../../../../components/Ui";
import styles from "./KtuLoginForm.module.css";

/** KTU student portal credential login form with password visibility toggle. */
export function KtuLoginForm({
  busy,
  offline,
  sectionTitleClassName,
  sectionIconClassName,
  onSubmit,
}: {
  busy: boolean;
  offline: boolean;
  sectionTitleClassName?: string;
  sectionIconClassName?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <section>
      <h2 className={sectionTitleClassName}>
        <Icon name="person-circle-outline" className={sectionIconClassName} />
        Login to KTU
      </h2>
      <form
        className={cx(ui.surface, ui.stack, styles.form)}
        onSubmit={(event) => {
          setShowPassword(false);
          onSubmit(event);
        }}
      >
        <label>
          Username
          <input
            name="username"
            placeholder="Your KTU username"
            autoComplete="username"
            autoCapitalize="characters"
            spellCheck={false}
            required
            maxLength={100}
          />
        </label>
        <label>
          Password
          <span className={styles.passwordField}>
            <input
              name="password"
              placeholder="Your KTU password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              maxLength={256}
            />
            <IconButton
              className={styles.toggleButton}
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              <Icon name={showPassword ? "eye-off-outline" : "eye-outline"} />
            </IconButton>
          </span>
        </label>
        <ActionButton variant="primary" disabled={busy || offline}>
          {busy ? "Logging in…" : "Login to Portal"}
        </ActionButton>
      </form>
      <p className={styles.note}>
        <Icon name="shield-checkmark-outline" size={16} />
        Your KTU connection expires after seven minutes.
      </p>
    </section>
  );
}
