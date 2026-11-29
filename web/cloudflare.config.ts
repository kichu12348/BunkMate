import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { bindings, defineConfig } from "cf/config";

const webDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(webDir, "..");

function loadEnvFiles(mode: string | undefined) {
  const modeFiles = (dir: string) =>
    mode && mode !== "local"
      ? [resolve(dir, `.env.${mode}`), resolve(dir, `.env.${mode}.local`)]
      : [];
  const files = [
    resolve(rootDir, ".env"),
    resolve(rootDir, ".env.local"),
    ...modeFiles(rootDir),
    resolve(webDir, ".env"),
    resolve(webDir, ".env.local"),
    ...modeFiles(webDir),
    ...(mode === "development"
      ? [resolve(webDir, ".dev.vars"), resolve(webDir, `.dev.vars.${mode}`)]
      : []),
  ];
  const values: Record<string, string | undefined> = {};
  for (const file of files) {
    if (!existsSync(file)) continue;
    Object.assign(values, parseEnv(readFileSync(file, "utf8")));
  }
  return values;
}

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnvFiles(mode);
  const read = (...keys: string[]) =>
    keys.map((key) => (process.env[key] ?? fileEnv[key])?.trim()).find(Boolean);
  const workerName = read("BUNKMATE_WORKER_NAME") ?? "bunkmate-pwa";
  const binding = (value: string | undefined) =>
    value ? bindings.text(value) : bindings.secret();

  return {
    worker: {
      name: workerName,
      entrypoint: "./src/worker.ts",
      // Keep the compatibility date within the version supported by local workerd.
      compatibilityDate: "2026-11-10",
      compatibilityFlags: ["nodejs_compat"],
      workersDev: true,
      observability: {
        enabled: true,
        headSamplingRate: 0.1,
        traces: { enabled: true, headSamplingRate: 0.1 },
      },
      env: {
        SESSIONS: bindings.d1({
          id: read("BUNKMATE_D1_ID") ?? "00000000-0000-4000-8000-000000000001",
          name: workerName + "-sessions",
        }),
        BUNKMATE_API_URL: binding(
          read("BUNKMATE_API_URL", "EXPO_PUBLIC_API_URL"),
        ),
        BUNKMATE_SESSION_KEY: binding(read("BUNKMATE_SESSION_KEY")),
        BUNKMATE_FORUM_URL: binding(
          read("BUNKMATE_FORUM_URL", "EXPO_PUBLIC_INSIGHTS_URL"),
        ),
        BUNKMATE_KTU_URL: binding(
          read("BUNKMATE_KTU_URL", "EXPO_PUBLIC_KTU_SCRAPER_BASE_URL"),
        ),
        BUNKMATE_KLIPY_KEY: binding(
          read("BUNKMATE_KLIPY_KEY", "EXPO_PUBLIC_KLIPY_API_KEY"),
        ),
        BUNKMATE_KLIPY_URL: binding(
          read("BUNKMATE_KLIPY_URL", "EXPO_PUBLIC_KLIPY_API_URL"),
        ),
        BUNKMATE_SEATING_ADMINS: binding(read("BUNKMATE_SEATING_ADMINS")),
        BUNKMATE_HF_TOKEN: binding(read("BUNKMATE_HF_TOKEN")),
        BUNKMATE_OCR_SPACE_URL: binding(read("BUNKMATE_OCR_SPACE_URL")),
      },
    },
  };
});
