import { createStore } from "zustand/vanilla";
import {
  darkTheme,
  lightTheme,
  type ThemeColors,
  type ThemeMode,
} from "./theme";

export type ThemePreference = ThemeMode | "system";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export interface ThemeState {
  preference: ThemePreference;
  systemMode: ThemeMode;
  mode: ThemeMode;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
  setPreference: (preference: ThemePreference) => void;
  setSystemMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  initializeTheme: (appearance: ThemeMode) => Promise<void>;
}

interface ThemePersistence {
  read: () => unknown | Promise<unknown>;
  write: (preference: ThemePreference) => void | Promise<void>;
  followSystem?: boolean;
  onError?: (error: unknown) => void;
}

function themeSnapshot(preference: ThemePreference, systemMode: ThemeMode) {
  const mode = preference === "system" ? systemMode : preference;
  return {
    preference,
    systemMode,
    mode,
    colors: mode === "light" ? lightTheme : darkTheme,
  };
}

export function createThemeStore({
  read,
  write,
  followSystem = true,
  onError,
}: ThemePersistence) {
  return createStore<ThemeState>((set, get) => {
    let changes = 0;
    let save: Promise<void> | undefined;

    function persist(preference: ThemePreference) {
      const commit = async () => {
        await write(preference);
      };
      save = (save ? save.then(commit, commit) : commit()).catch((error) => {
        onError?.(error);
      });
    }

    function setPreference(preference: ThemePreference) {
      changes++;
      set(themeSnapshot(preference, get().systemMode));
      persist(preference);
    }

    return {
      ...themeSnapshot(followSystem ? "system" : "dark", "dark"),
      setPreference,
      setMode: setPreference,
      setSystemMode: (mode) => set(themeSnapshot(get().preference, mode)),
      toggleMode: () => setPreference(get().mode === "dark" ? "light" : "dark"),
      initializeTheme: async (appearance) => {
        const start = changes;
        try {
          const stored = await read();
          if (start !== changes) return;
          if (
            isThemePreference(stored) &&
            (followSystem || stored !== "system")
          ) {
            set(themeSnapshot(stored, appearance));
            return;
          }
          const preference = followSystem ? "system" : appearance;
          set(themeSnapshot(preference, appearance));
          if (!followSystem) persist(preference);
        } catch (error) {
          onError?.(error);
          if (start === changes)
            set(
              themeSnapshot(followSystem ? "system" : appearance, appearance),
            );
        }
      },
    };
  });
}
