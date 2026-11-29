import { useEffect, useState } from "react";

export const ANDROID_APK_URL =
  "https://github.com/kichu12348/BunkMate/releases/download/v4.0.0/bonk_mate_v4.apk";

export type Platform = "apple" | "android" | "other";

/** Detects the current device platform and whether BunkMate is installed as a standalone PWA. */
export function useInstallPlatform(): {
  platform: Platform;
  installed: boolean;
} {
  const [platform, setPlatform] = useState<Platform>("other");
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const iosNavigator = navigator as Navigator & { standalone?: boolean };
    const apple =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setPlatform(
      apple
        ? "apple"
        : /Android/.test(navigator.userAgent)
          ? "android"
          : "other",
    );

    const mode = window.matchMedia("(display-mode: standalone)");
    const update = () =>
      setInstalled(iosNavigator.standalone === true || mode.matches);
    update();
    mode.addEventListener("change", update);
    return () => mode.removeEventListener("change", update);
  }, []);

  return { platform, installed };
}
