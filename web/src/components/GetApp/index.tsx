import { useState } from "react";
import { cx } from "../functions/cx";
import { actionClasses, Icon, Sheet, ui } from "../Ui";
import { ANDROID_APK_URL, useInstallPlatform } from "./functions/platform";
import styles from "./GetApp.module.css";

/** Platform-aware install prompt trigger and instructions sheet. */
export function GetApp({ className }: { className?: string } = {}) {
  const [open, setOpen] = useState(false);
  const { platform, installed } = useInstallPlatform();

  if (platform === "apple" && installed) return null;
  if (platform === "android") {
    return (
      <a
        className={cx(styles.trigger, className)}
        aria-label="Get app, download the Android APK"
        href={ANDROID_APK_URL}
      >
        <Icon name="download-outline" size={19} /> Get app
      </a>
    );
  }

  return (
    <>
      <button
        type="button"
        className={cx(styles.trigger, className)}
        onClick={() => setOpen(true)}
      >
        <Icon
          name={
            platform === "apple" ? "phone-portrait-outline" : "download-outline"
          }
          size={19}
        />
        {platform === "apple" ? "Add to Home Screen" : "Get app"}
      </button>
      {open && (
        <Sheet
          title={
            platform === "apple"
              ? "Add BunkMate to Home Screen"
              : "Get BunkMate"
          }
          close={() => setOpen(false)}
        >
          <div className={styles.options}>
            <section className={styles.option} aria-labelledby="install-ios">
              <h3 id="install-ios">
                <Icon name="logo-apple" /> iPhone and iPad
              </h3>
              {installed ? (
                <p className={ui.muted}>
                  BunkMate is already installed on this device.
                </p>
              ) : (
                <ol>
                  <li>
                    Open BunkMate in Safari and tap <strong>Share</strong>{" "}
                    <Icon
                      name="share-outline"
                      size={15}
                      className={styles.inlineIcon}
                    />
                    .
                  </li>
                  <li>
                    Choose <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Turn on <strong>Open as Web App</strong> if shown, then tap{" "}
                    <strong>Add</strong>.
                  </li>
                </ol>
              )}
            </section>
            {platform !== "apple" && (
              <section
                className={styles.option}
                aria-labelledby="install-android"
              >
                <h3 id="install-android">
                  <Icon name="logo-android" /> Android
                </h3>
                <a
                  className={actionClasses({
                    variant: "outline",
                    className: styles.downloadAction,
                  })}
                  href={ANDROID_APK_URL}
                >
                  <Icon name="download-outline" /> Download APK
                </a>
              </section>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
