import { useState, type FormEvent } from "react";
import { api, message } from "../../client/api";
import { useApp } from "../../client/app-state";
import type { Profile } from "../../domain/models";
import { cx } from "../../components/functions/cx";
import { GetApp } from "../../components/GetApp";
import {
  ActionButton,
  Icon,
  IconButton,
  Notice,
  TextButton,
} from "../../components/Ui";
import { AccountChooserSheet } from "./components/AccountChooserSheet";
import { PasswordReset } from "./components/PasswordReset";
import { normalizeLookupIdentifier } from "./functions/username";
import styles from "./Login.module.css";

/** Two-step student sign-in screen supporting initial login and adding extra accounts. */
export function Login({
  onSignedIn,
  adding = false,
}: {
  onSignedIn?: (profile: Profile) => void;
  adding?: boolean;
} = {}) {
  const { selectProfile, offline, profile: activeProfile } = useApp();
  const [username, setUsername] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const [verified, setVerified] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reset, setReset] = useState(false);
  const [resetMessage, setResetMessage] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (verified) {
        const password = String(data.get("password") ?? "");
        const profile = await api<Profile>(
          "login",
          {
            username: verified,
            password,
            ...(adding ? { addAccount: true } : {}),
          },
          undefined,
          adding ? activeProfile?.id : undefined,
        );
        selectProfile(profile);
        onSignedIn?.(profile);
      } else {
        const value = normalizeLookupIdentifier(username);
        const { users } = await api<{ users?: string[] }>("lookup", {
          username: value,
        });
        if (!users?.length) throw new Error("Username not found.");
        if (users.length === 1) setVerified(users[0]);
        else setChoices(users);
      }
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={cx(styles.login, adding && styles.adding)}>
      <header className={styles.header}>
        <h1>{adding ? "Add account" : "BunkMate"}</h1>
        <p>
          {adding
            ? "Sign in to another student account"
            : "Track your attendance and stay above 75%"}
        </p>
      </header>
      <form className={styles.form} onSubmit={submit}>
        <label className={styles.inputRow}>
          <Icon name="person-outline" />
          <input
            aria-label="Username/Email/Phone"
            placeholder="Username/Email/Phone"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={verified || username}
            readOnly={Boolean(verified)}
            onChange={(event) => {
              setUsername(event.target.value);
              setError("");
            }}
          />
          {verified && (
            <IconButton
              aria-label="Edit username"
              className={styles.rowIconButton}
              onClick={() => {
                setVerified("");
                setVisible(false);
                setError("");
              }}
            >
              <Icon name="pencil-outline" size={18} />
            </IconButton>
          )}
        </label>
        {verified && (
          <label className={styles.inputRow}>
            <Icon name="lock-closed-outline" />
            <input
              aria-label="Password"
              name="password"
              placeholder="Password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              required
            />
            <IconButton
              className={styles.rowIconButton}
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}
            >
              <Icon name={visible ? "eye-off-outline" : "eye-outline"} />
            </IconButton>
          </label>
        )}
        <ActionButton
          tone={verified ? undefined : "secondary"}
          className={cx(
            styles.primaryAction,
            !verified && styles.unverifiedSubmit,
          )}
          disabled={busy || offline}
        >
          {busy ? "Please wait…" : verified ? "Login" : "Continue"}
        </ActionButton>
        {verified && (
          <TextButton className={styles.forgot} onClick={() => setReset(true)}>
            Forgot Password ?
          </TextButton>
        )}
        {error && <Notice error>{error}</Notice>}
        {resetMessage && (
          <Notice>Password updated. Sign in with your new password.</Notice>
        )}
        {offline && <Notice>Reconnect to sign in.</Notice>}
      </form>
      {!adding && (
        <>
          <footer>
            Developed for students to track attendance and maintain ≥75% per
            subject
          </footer>
          <div className={styles.install}>
            <GetApp />
          </div>
        </>
      )}
      {choices.length > 0 && (
        <AccountChooserSheet
          choices={choices}
          close={() => setChoices([])}
          onSelect={(choice) => {
            setVerified(choice);
            setChoices([]);
          }}
        />
      )}
      {reset && (
        <PasswordReset
          username={verified}
          close={() => setReset(false)}
          done={() => {
            setReset(false);
            setResetMessage(true);
          }}
        />
      )}
    </main>
  );
}
