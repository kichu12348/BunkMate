import type { ThemeState as CoreThemeState } from "@bunkmate/core/theme-store";

export type { ThemeColors, ThemeMode } from "@bunkmate/core/theme";
export type { ThemePreference } from "@bunkmate/core/theme-store";

export interface ThemeState extends CoreThemeState {
  isTransitioning: boolean;
  previousBackground: string | null;
  statusBarStyle: "light-content" | "dark-content";
  endTransition: () => void;
}

export interface StatCardData {
  title: string;
  value: string;
  icon: string;
  color: string;
  visible: boolean;
}
