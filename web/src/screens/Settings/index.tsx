import { appConfig } from "@bunkmate/core/app-config";
import { academicYears, semesters } from "@bunkmate/core/attendance";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { message } from "../../client/api";
import { useApp } from "../../client/app-state";
import { useWebTheme } from "../../client/theme";
import {
  Icon,
  Notice,
  SettingsCard,
  SettingsItemContent,
  SettingsSection,
  settingsItemClasses,
  ui,
} from "../../components/Ui";
import { AcademicSection } from "./components/AcademicSection";
import { ProfileSection } from "./components/ProfileSection";
import {
  LogoutConfirmSheet,
  PreferenceSelectionSheet,
} from "./components/SettingsDialogs";
import { supportLinks } from "./functions/supportLinks";
import styles from "./Settings.module.css";

/** Application settings screen covering profile, academic filters, theme, support, and account actions. */
export function Settings() {
  const { profile, offline, logout, updatePreference, reload } = useApp();
  const navigate = useNavigate();
  const { mode, setPreference } = useWebTheme();
  const dark = mode === "dark";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [selecting, setSelecting] = useState<"year" | "semester">();
  const year = profile?.year || "0";
  const semester = profile?.semester || "0";
  const years = academicYears();
  const selectedYear =
    years.find((option) => option.value === year)?.label ?? year;
  const selectedSemester =
    semesters.find((option) => option.value === semester)?.label ?? semester;

  async function perform(action: () => Promise<void>) {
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

  async function change(value: string) {
    if (!selecting) return;
    await perform(async () => {
      await updatePreference(selecting, value);
      setSelecting(undefined);
    });
  }

  return (
    <main>
      <header className={styles.header}>
        <h1>Settings</h1>
      </header>
      <ProfileSection profile={profile} />
      <AcademicSection
        selectedYear={selectedYear}
        selectedSemester={selectedSemester}
        busy={busy}
        offline={offline}
        onSelectYear={() => {
          setError("");
          setSelecting("year");
        }}
        onSelectSemester={() => {
          setError("");
          setSelecting("semester");
        }}
        onRefresh={() =>
          void perform(async () => {
            await reload();
          })
        }
      />
      <SettingsSection title="Preferences" icon="color-palette-outline">
        <SettingsCard>
          <button
            type="button"
            role="switch"
            aria-checked={dark}
            aria-label="Dark Mode"
            className={settingsItemClasses({ className: styles.switchItem })}
            onClick={() => setPreference(dark ? "light" : "dark")}
          >
            <SettingsItemContent
              title="Dark Mode"
              subtitle={dark ? "Dark theme enabled" : "Light theme enabled"}
              icon={dark ? "moon" : "sunny"}
              right={false}
            />
            <span className={styles.switch} aria-hidden="true">
              <span />
            </span>
          </button>
        </SettingsCard>
      </SettingsSection>
      <SettingsSection
        title="About & Support"
        icon="information-circle-outline"
      >
        <SettingsCard>
          {supportLinks.map((item, index) => (
            <div key={item.href}>
              <a className={settingsItemClasses()} href={item.href}>
                <SettingsItemContent {...item} />
              </a>
              {index === 0 && (
                <div className={settingsItemClasses()}>
                  <SettingsItemContent
                    title="Version"
                    subtitle={appConfig.VERSION}
                    icon="information"
                    right={false}
                  />
                </div>
              )}
            </div>
          ))}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Account" icon="shield-checkmark-outline">
        <SettingsCard className={styles.accountCard}>
          <Link className={settingsItemClasses()} to="/accounts">
            <SettingsItemContent
              title="Switch Account"
              subtitle="Switch to another account"
              icon="swap-horizontal-outline"
            />
          </Link>
          <button
            type="button"
            className={settingsItemClasses({ tone: "danger" })}
            disabled={busy || offline}
            onClick={() => {
              setError("");
              setConfirm(true);
            }}
          >
            <SettingsItemContent
              title="Logout"
              subtitle="Sign out from your account"
              icon="log-out-outline"
            />
          </button>
        </SettingsCard>
      </SettingsSection>
      {error && !confirm && !selecting && (
        <div className={ui.screenBody}>
          <Notice error>{error}</Notice>
        </div>
      )}
      <footer className={styles.footer} aria-hidden="true">
        <Icon name="heart" size={20} />
      </footer>
      {selecting && (
        <PreferenceSelectionSheet
          kind={selecting}
          options={selecting === "year" ? years : semesters}
          currentValue={selecting === "year" ? year : semester}
          busy={busy}
          error={error}
          onSelect={(value) => void change(value)}
          onClose={() => {
            if (!busy) setSelecting(undefined);
          }}
        />
      )}
      {confirm && (
        <LogoutConfirmSheet
          busy={busy}
          error={error}
          onConfirm={() =>
            void perform(async () => {
              await logout();
              setConfirm(false);
              await navigate({ to: "/", replace: true });
            })
          }
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        />
      )}
    </main>
  );
}
