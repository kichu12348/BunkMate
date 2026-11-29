import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api, message } from "../../client/api";
import { useApp } from "../../client/app-state";
import { useResource } from "../../client/use-resource";
import type { Account, Profile } from "../../domain/models";
import { cx } from "../../components/functions/cx";
import { Login } from "../Login";
import {
  Icon,
  IconButton,
  Notice,
  ScreenHeader,
  SettingsCard,
  SettingsItemContent,
  SettingsSection,
  settingsItemClasses,
  ui,
} from "../../components/Ui";
import styles from "./Accounts.module.css";
import {
  RemoveAccountSheet,
  SwitchAccountSheet,
} from "./components/AccountActionSheets";
import { AccountRow } from "./components/AccountRow";

/** Multi-account switcher, removal, and add-account flow. */
export function Accounts() {
  const { profile, offline, selectProfile } = useApp();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remove, setRemove] = useState<Account>();
  const [target, setTarget] = useState<Account>();
  const {
    data,
    loading,
    error: loadError,
    retry,
  } = useResource<Account[]>("accounts");

  async function switchTo(account: Account) {
    setBusy(true);
    setError("");
    try {
      const selected = await api<Profile>(
        "accounts/switch",
        { account: account.id },
        undefined,
        profile?.id,
      );
      selectProfile(selected);
      await navigate({ to: "/", replace: true });
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount() {
    if (!remove) return;
    setBusy(true);
    setError("");
    try {
      await api(
        "accounts/remove",
        { account: remove.id },
        undefined,
        profile?.id,
      );
      setRemove(undefined);
      retry();
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  if (adding) {
    return (
      <>
        <header className={styles.backHeader}>
          <IconButton
            aria-label="Back to accounts"
            onClick={() => setAdding(false)}
          >
            <Icon name="chevron-back" size={24} />
          </IconButton>
        </header>
        <Login
          adding
          onSignedIn={() => {
            void navigate({ to: "/", replace: true });
          }}
        />
      </>
    );
  }

  const accounts = data ?? (profile ? [profile] : []);
  return (
    <main>
      <ScreenHeader title="Switch Accounts" back backTo="/settings" />
      <div className={styles.content}>
        {offline && <Notice>Reconnect to manage student accounts.</Notice>}
        {loadError && <Notice error>{loadError}</Notice>}
        {error && !remove && !target && <Notice error>{error}</Notice>}
        <SettingsSection title="Add Account" icon="add-circle-outline">
          <SettingsCard>
            <button
              type="button"
              className={settingsItemClasses()}
              disabled={busy || offline || accounts.length >= 5}
              onClick={() => setAdding(true)}
            >
              <SettingsItemContent
                title="Add another account"
                subtitle="Sign in with a different account"
                icon="person-add-outline"
              />
            </button>
          </SettingsCard>
        </SettingsSection>
        <p className={styles.note}>
          <Icon name="warning-outline" size={18} className={styles.noteIcon} />
          Please Report Any Errors to the Developer through the Forum or through
          Github Issues.
        </p>
        <SettingsSection title="Saved Accounts" icon="people-outline">
          {loading && (
            <p role="status" className={cx(ui.muted, styles.note)}>
              Loading accounts…
            </p>
          )}
          <ul className={styles.list}>
            {accounts.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                active={account.id === profile?.id}
                disabled={busy || offline}
                onSelect={() => {
                  setError("");
                  setTarget(account);
                }}
                onRemove={() => {
                  setError("");
                  setRemove(account);
                }}
              />
            ))}
          </ul>
        </SettingsSection>
        {accounts.length >= 5 && (
          <p className={cx(ui.muted, styles.limitNote)}>
            Remove an account before adding another.
          </p>
        )}
      </div>
      {target && (
        <SwitchAccountSheet
          target={target}
          busy={busy}
          error={error}
          onConfirm={() => void switchTo(target)}
          onClose={() => {
            if (!busy) setTarget(undefined);
          }}
        />
      )}
      {remove && (
        <RemoveAccountSheet
          account={remove}
          busy={busy}
          error={error}
          onConfirm={() => void removeAccount()}
          onClose={() => {
            if (!busy) setRemove(undefined);
          }}
        />
      )}
    </main>
  );
}
