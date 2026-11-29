import { studentRequests } from "@bunkmate/core/student-api";
import { Hono } from "hono";
import { forwardJson, readJsonBody, requireTextField } from "../http";
import { UpstreamError, type AppEnv } from "../types";

/** Unauthenticated account lookup and OTP password-reset routes. */
export const publicRoutes = new Hono<AppEnv>();

publicRoutes.post("/lookup", async (c) => {
  const username = requireTextField(await readJsonBody(c.req.raw), "username");
  return forwardJson(await c.get("upstream")(studentRequests.lookup(username)));
});

publicRoutes.post("/reset/options", async (c) => {
  const username = requireTextField(await readJsonBody(c.req.raw), "username");
  return forwardJson(
    await c.get("upstream")(studentRequests.resetOptions(username)),
  );
});

publicRoutes.post("/reset/request", async (c) => {
  const data = await readJsonBody(c.req.raw);
  const username = requireTextField(data, "username");
  const option = requireTextField(data, "option");
  if (option !== "mail" && option !== "sms")
    throw new UpstreamError(400, "Choose a reset option.");
  return forwardJson(
    await c.get("upstream")(studentRequests.requestReset(username, option)),
  );
});

publicRoutes.post("/reset/verify", async (c) => {
  const data = await readJsonBody(c.req.raw);
  const username = requireTextField(data, "username");
  const otp = requireTextField(data, "otp", 20);
  const password = requireTextField(data, "password", 512);
  return forwardJson(
    await c.get("upstream")(
      studentRequests.verifyReset(username, otp, password),
    ),
  );
});
