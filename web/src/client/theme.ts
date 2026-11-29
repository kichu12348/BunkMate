import { useSyncExternalStore } from "react";
import { darkTheme, lightTheme, type ThemeColors } from "@bunkmate/core/theme";
import {
  createThemeStore,
  type ThemePreference,
} from "@bunkmate/core/theme-store";

const storageKey = "bunkmate-theme";
const themeStore = createThemeStore({
  read: () => localStorage.getItem(storageKey),
  write: (preference) => localStorage.setItem(storageKey, preference),
});

export const bootThemeScript =
  "try{var t=localStorage.getItem('" +
  storageKey +
  "');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch{}";

const palette = {
  background: "background",
  surface: "surface",
  text: "text",
  "secondary-text": "textSecondary",
  primary: "primary",
  secondary: "secondary",
  error: "error",
  warning: "warning",
  success: "success",
  border: "border",
  shadow: "shadow",
  overlay: "overlay",
} satisfies Record<string, Exclude<keyof ThemeColors, "loaderColors">>;

const paletteEntries = Object.entries(palette);
const declarations = (
  getValue: (key: (typeof palette)[keyof typeof palette]) => string,
) =>
  paletteEntries
    .map(([property, key]) => "--" + property + ":" + getValue(key) + ";")
    .join("");

const lightColors = declarations((key) => lightTheme[key]);
const darkColors = declarations((key) => darkTheme[key]);
export const paletteCss =
  ":root{" +
  declarations(
    (key) => "light-dark(" + lightTheme[key] + "," + darkTheme[key] + ")",
  ) +
  "}" +
  "@supports not (color: light-dark(white, black)) {" +
  ":root{" +
  lightColors +
  "}" +
  ":root[data-theme=dark]{" +
  darkColors +
  "}" +
  "@media (prefers-color-scheme: dark){:root:not([data-theme]){" +
  darkColors +
  "}}" +
  "}";

function reflectPreference(preference: ThemePreference) {
  if (preference === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = preference;

  for (const meta of document.querySelectorAll("meta[name=theme-color]")) {
    const dark =
      preference === "dark" ||
      (preference === "system" && meta.getAttribute("media")?.includes("dark"));
    meta.setAttribute(
      "content",
      dark ? darkTheme.background : lightTheme.background,
    );
  }
}

export function initializeWebTheme() {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const readSystem = () => (media.matches ? "dark" : "light");
  const onSystemChange = () =>
    themeStore.getState().setSystemMode(readSystem());
  const unsubscribe = themeStore.subscribe((state) =>
    reflectPreference(state.preference),
  );

  void themeStore.getState().initializeTheme(readSystem());
  media.addEventListener("change", onSystemChange);
  return () => {
    unsubscribe();
    media.removeEventListener("change", onSystemChange);
  };
}

export function useWebTheme() {
  const { mode, setPreference } = useSyncExternalStore(
    themeStore.subscribe,
    themeStore.getState,
    themeStore.getInitialState,
  );
  return { mode, setPreference };
}
