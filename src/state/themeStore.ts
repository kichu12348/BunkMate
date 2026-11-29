import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import {
  createThemeStore,
  type ThemeState as CoreThemeState,
} from "@bunkmate/core/theme-store";
import { kvHelper } from "../kv/kvStore";
import type { ThemeState } from "../types/theme";

const coreThemeStore = createThemeStore({
  followSystem: false,
  read: () => kvHelper.getThemeMode(),
  write: (preference) =>
    preference === "system" ? undefined : kvHelper.setThemeMode(preference),
  onError: (error) =>
    console.error("Could not persist the theme preference:", error),
});

let pendingPreviousBackground: string | null = null;

const initialCore = coreThemeStore.getState();

const themeStore = createStore<ThemeState>((set, get) => ({
  preference: initialCore.preference,
  systemMode: initialCore.systemMode,
  mode: initialCore.mode,
  colors: initialCore.colors,
  isTransitioning: false,
  previousBackground: null,
  statusBarStyle:
    initialCore.mode === "dark" ? "light-content" : "dark-content",
  setMode: initialCore.setMode,
  setPreference: initialCore.setPreference,
  setSystemMode: initialCore.setSystemMode,
  initializeTheme: initialCore.initializeTheme,

  toggleMode: () => {
    const { isTransitioning, colors } = get();
    if (isTransitioning) return;

    pendingPreviousBackground = colors.background;
    try {
      coreThemeStore.getState().toggleMode();
    } finally {
      pendingPreviousBackground = null;
    }
  },

  endTransition: () => {
    const currentMode = get().mode;
    set({
      isTransitioning: false,
      previousBackground: null,
      statusBarStyle:
        currentMode === "dark" ? "light-content" : "dark-content",
    });
  },
}));

coreThemeStore.subscribe((coreState: CoreThemeState) => {
  if (pendingPreviousBackground !== null) {
    const previousBackground = pendingPreviousBackground;
    pendingPreviousBackground = null;
    themeStore.setState({
      preference: coreState.preference,
      systemMode: coreState.systemMode,
      mode: coreState.mode,
      colors: coreState.colors,
      isTransitioning: true,
      previousBackground,
    });
    return;
  }

  themeStore.setState({
    preference: coreState.preference,
    systemMode: coreState.systemMode,
    mode: coreState.mode,
    colors: coreState.colors,
    statusBarStyle:
      coreState.mode === "dark" ? "light-content" : "dark-content",
  });
});

function useNativeTheme(): ThemeState;
function useNativeTheme<T>(selector: (state: ThemeState) => T): T;
function useNativeTheme<T>(
  selector?: (state: ThemeState) => T,
): ThemeState | T {
  return selector ? useStore(themeStore, selector) : useStore(themeStore);
}

export const useThemeStore = Object.assign(useNativeTheme, themeStore);
