import { useState, type FormEvent } from "react";
import { api, message } from "../../../../client/api";
import { ActionButton, Notice, Sheet, ui } from "../../../../components/Ui";
import styles from "./PasswordReset.module.css";

interface ResetOptions {
  options: {
    emails?: string[];
    mobiles?: string[];
  };
}

/** Multi-step OTP password reset dialog sheet. */
export function PasswordReset({
  username,
  close,
  done,
}: {
  username: string;
  close: () => void;
  done: () => void;
}) {
  const [options, setOptions] = useState<ResetOptions["options"]>();
  const [sent, setSent] = useState(false);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("new-password"));
    if (password !== data.get("confirm-password")) {
      setError("The passwords do not match.");
      return;
    }
    await act(async () => {
      await api("reset/verify", { username, otp: data.get("otp"), password });
      done();
    });
  }

  return (
    <Sheet
      title={sent ? "Reset Password" : "Choose a reset option"}
      close={close}
    >
      {!started && (
        <ActionButton
          type="button"
          className={styles.action}
          disabled={busy}
          onClick={() =>
            void act(async () => {
              setOptions(
                (await api<ResetOptions>("reset/options", { username }))
                  .options,
              );
              setStarted(true);
            })
          }
        >
          Load reset options
        </ActionButton>
      )}
      {started && !sent && (
        <div className={ui.stack}>
          {(options?.emails?.length ?? 0) > 0 && (
            <ActionButton
              type="button"
              className={styles.action}
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await api("reset/request", { username, option: "mail" });
                  setSent(true);
                })
              }
            >
              Send OTP by email
            </ActionButton>
          )}
          {(options?.mobiles?.length ?? 0) > 0 && (
            <ActionButton
              type="button"
              className={styles.action}
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await api("reset/request", { username, option: "sms" });
                  setSent(true);
                })
              }
            >
              Send OTP by SMS
            </ActionButton>
          )}
          {!options?.emails?.length && !options?.mobiles?.length && (
            <Notice>There are no reset options for this account.</Notice>
          )}
        </div>
      )}
      {sent && (
        <form className={ui.stack} onSubmit={reset}>
          <label>
            OTP
            <input
              name="otp"
              autoComplete="one-time-code"
              inputMode="numeric"
              required
            />
          </label>
          <label>
            New password
            <input
              name="new-password"
              type="password"
              autoComplete="new-password"
              required
            />
          </label>
          <label>
            Confirm password
            <input
              name="confirm-password"
              type="password"
              autoComplete="new-password"
              required
            />
          </label>
          <ActionButton className={styles.action} disabled={busy}>
            Reset Password
          </ActionButton>
        </form>
      )}
      {error && <Notice error>{error}</Notice>}
    </Sheet>
  );
}
