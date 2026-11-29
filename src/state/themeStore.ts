import { useStore } from "zustand";
import { createThemeStore, type ThemeState } from "@bunkmate/core/theme-store";
import { kvHelper } from "../kv/kvStore";

const themeStore = createThemeStore({
  followSystem: false,
  read: () => kvHelper.getThemeMode(),
  write: (preference) =>
    preference === "system" ? undefined : kvHelper.setThemeMode(preference),
  onError: (error) =>
    console.error("Could not persist the theme preference:", error),
});

function useNativeTheme(): ThemeState;
function useNativeTheme<T>(selector: (state: ThemeState) => T): T;
function useNativeTheme<T>(
  selector?: (state: ThemeState) => T,
): ThemeState | T {
  return useStore<typeof themeStore, ThemeState | T>(
    themeStore,
    selector ?? ((state) => state),
  );
}

export const useThemeStore = Object.assign(useNativeTheme, themeStore);
