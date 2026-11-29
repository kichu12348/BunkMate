import { expect, test } from "bun:test";
import { darkTheme, lightTheme } from "@bunkmate/core/theme";
import {
  createThemeStore,
  type ThemePreference,
} from "@bunkmate/core/theme-store";

test("Expo restores a saved theme and persists changes through its adapter", async () => {
  let preference: ThemePreference | undefined = "light";
  const store = createThemeStore({
    followSystem: false,
    read: () => preference,
    write: (next) => {
      preference = next;
    },
  });
  await store.getState().initializeTheme("dark");
  expect(store.getState().colors).toBe(lightTheme);

  store.getState().toggleMode();
  await Promise.resolve();
  expect(store.getState().colors).toBe(darkTheme);
  expect(preference).toBe("dark");
});

test("the PWA follows the browser theme until the user chooses a theme", async () => {
  const store = createThemeStore({ read: () => null, write: () => undefined });
  await store.getState().initializeTheme("light");
  expect(store.getState().colors).toBe(lightTheme);
  store.getState().setSystemMode("dark");
  expect(store.getState().colors).toBe(darkTheme);
  store.getState().setPreference("light");
  store.getState().setSystemMode("dark");
  expect(store.getState().colors).toBe(lightTheme);
});
