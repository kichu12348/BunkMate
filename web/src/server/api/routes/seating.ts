import { Hono } from "hono";
import type { Profile } from "../../../domain/models";
import {
  isSeatingAdmin,
  lookupSeating,
  publishSeating,
  seatingPublications,
} from "../../exam-seating";
import { noticeStatus, submitNotice } from "../../paddle-ocr";
import { readJsonBody } from "../http";
import {
  protectPaths,
  rejectOtherMethods,
  requireAccountHeader,
  requireSeatingAdmin,
  requireSession,
} from "../middleware";
import type { AppEnv } from "../types";

/** Exam seating publications, lookup, OCR import, and admin publish routes mounted at `/api/exam-seating`. */
export const seatingRoutes = new Hono<AppEnv>();

const seatingPaths = ["/", "/lookup", "/import", "/publish"] as const;
protectPaths(seatingRoutes, seatingPaths, requireSession, requireAccountHeader);

seatingRoutes.get("/", async (c) => {
  const profile = JSON.parse(c.get("session").profile) as Profile;
  const admin = isSeatingAdmin(c.env.BUNKMATE_SEATING_ADMINS, profile.username);
  return c.json({
    admin,
    publications: await seatingPublications(c.env.SESSIONS),
  });
});

seatingRoutes.post("/lookup", async (c) => {
  const session = c.get("session");
  return c.json(
    await lookupSeating(
      c.env.SESSIONS,
      session.account_id,
      await readJsonBody(c.req.raw, 512),
    ),
  );
});

const importAdmin = requireSeatingAdmin(
  "Only exam seating admins can import a notice.",
);

seatingRoutes.get("/import", importAdmin, async (c) => {
  const id = c.req.query("id") ?? "";
  if (!/^[a-f0-9-]{36}$/.test(id))
    return c.json({ message: "Choose a valid notice import." }, 400);
  const reader = {
    url: c.env.BUNKMATE_OCR_SPACE_URL,
    token: c.env.BUNKMATE_HF_TOKEN,
  };
  return c.json(
    await noticeStatus(id, c.env.SESSIONS, c.get("session").account_id, reader),
  );
});

seatingRoutes.post("/import", importAdmin, async (c) => {
  const reader = {
    url: c.env.BUNKMATE_OCR_SPACE_URL,
    token: c.env.BUNKMATE_HF_TOKEN,
  };
  return c.json(
    await submitNotice(
      c.req.raw,
      c.env.SESSIONS,
      c.get("session").account_id,
      reader,
    ),
  );
});

seatingRoutes.post(
  "/publish",
  requireSeatingAdmin("Only exam seating admins can publish a notice."),
  async (c) => {
    return c.json(
      await publishSeating(
        c.env.SESSIONS,
        await readJsonBody(c.req.raw, 250_000),
      ),
    );
  },
);

rejectOtherMethods(seatingRoutes, seatingPaths);
