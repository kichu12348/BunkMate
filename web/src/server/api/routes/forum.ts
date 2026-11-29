import { Hono } from "hono";
import type { Profile } from "../../../domain/models";
import { findGifs, forumHistory, openForumSocket } from "../../campus";
import { sha256Base64 } from "../crypto";
import {
  methodNotAllowed,
  protectPaths,
  rejectOtherMethods,
  requireAccountHeader,
  requireSession,
} from "../middleware";
import { loadSession } from "../session-store";
import type { AppEnv } from "../types";

/** Public forum WebSocket, history pagination, and GIF search routes mounted at `/api/forum`. */
export const forumRoutes = new Hono<AppEnv>();

forumRoutes.use("/socket", requireSession);
forumRoutes.get("/socket", async (c) => {
  const session = c.get("session");
  const url = c.get("url");
  if (
    c.req.header("Origin") !== url.origin ||
    c.req.query("account") !== session.account_id
  ) {
    return c.json({ message: "Open the public forum in BunkMate." }, 403);
  }
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") {
    return c.json({ message: "A forum socket is required." }, 426);
  }
  return openForumSocket(
    c.env.BUNKMATE_FORUM_URL,
    JSON.parse(session.profile) as Profile,
    async () => (await loadSession(c))?.id_hash === session.id_hash,
  );
});
forumRoutes.all("/socket", requireAccountHeader, methodNotAllowed);

const httpPaths = ["/history", "/gifs"] as const;
protectPaths(forumRoutes, httpPaths, requireSession, requireAccountHeader);

forumRoutes.get("/history", async (c) => {
  const offset = Number(c.req.query("offset") ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10_000) {
    return c.json({ message: "Invalid forum page." }, 400);
  }
  return c.json(await forumHistory(c.env.BUNKMATE_FORUM_URL, offset));
});

forumRoutes.get("/gifs", async (c) => {
  const query = (c.req.query("q") ?? "").trim().slice(0, 100);
  const customer = await sha256Base64(`klipy:${c.get("session").account_id}`);
  return c.json(
    await findGifs(
      c.env.BUNKMATE_KLIPY_URL,
      c.env.BUNKMATE_KLIPY_KEY,
      query,
      customer,
    ),
  );
});

rejectOtherMethods(forumRoutes, httpPaths);
