import start from "@tanstack/react-start/server-entry";
import { handleApi, type Env } from "./server/api";

export default {
  async fetch(request: Request, env: Env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) return handleApi(request, env, pathname);
    return start.fetch(request);
  },
};
