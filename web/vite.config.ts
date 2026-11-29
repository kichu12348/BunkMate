import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const require = createRequire(import.meta.url);
const ocrLanguageRoute = "/exam-ocr/eng.traineddata.gz";

function seatingOcr(): Plugin {
  const readLanguage = () =>
    readFileSync(
      require.resolve("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"),
    );
  return {
    name: "bunkmate-local-ocr-language",
    enforce: "pre",
    configureServer: {
      order: "pre",
      handler(server) {
        server.middlewares.use(ocrLanguageRoute, (_request, response) => {
          response.setHeader("Content-Type", "application/octet-stream");
          response.end(readLanguage());
        });
      },
    },
    generateBundle() {
      if (this.environment.name === "client") {
        this.emitFile({
          type: "asset",
          fileName: ocrLanguageRoute.slice(1),
          source: readLanguage(),
        });
      }
    },
  };
}

function pwa(): Plugin {
  return {
    name: "bunkmate-service-worker",
    apply: "build",
    generateBundle(_, bundle) {
      if (this.environment.name !== "client") return;
      const assets = Object.entries(bundle)
        .filter(([path, item]) => {
          if (!/\.(js|css|ttf)$/.test(path)) return false;
          if (/tesseract-core-|pdf\.worker|\/worker\.min-/.test(path))
            return false;
          return (
            item.type === "asset" ||
            !item.moduleIds.some((id) =>
              /@tensorflow|tesseract\.js|pdfjs-dist|notice-ocr|notice-classifier|seating-admin|SeatingAdmin/.test(
                id,
              ),
            )
          );
        })
        .map(([path]) => path)
        .sort();
      const template = readFileSync(
        new URL("./src/sw.js", import.meta.url),
        "utf8",
      );
      const version = createHash("sha256")
        .update(template)
        .update(assets.join("\n"))
        .digest("hex")
        .slice(0, 16);
      const source = template
        .replace("__BUNKMATE_VERSION__", version)
        .replace(
          "self.__BUNKMATE_PRECACHE__",
          JSON.stringify(assets.map((path) => "/" + path)),
        );
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig({
  plugins: [
    seatingOcr(),
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart({
      prerender: {
        crawlLinks: true,
        enabled: true,
      },
    }),
    react(),
    pwa(),
  ],
  build: { target: "safari17" },
});
