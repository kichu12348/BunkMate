import type { D1Database } from "@cloudflare/workers-types";
import type { NoticeJob } from "../domain/notice-import";
import { SeatingError } from "./exam-seating";
import { parsePaddleResults } from "./paddle-tables";

const maximumFile = 15 * 1024 * 1024;

export interface NoticeReaderConfig {
  url?: string;
  token?: string;
}

interface ImportJob {
  id: string;
  account_id: string;
  provider_id: string | null;
  source: string;
  created_at: number;
  expires_at: number;
  result_json: string | null;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

async function boundedBody(response: Response | Request, maximum: number) {
  if (Number(response.headers.get("Content-Length")) > maximum)
    throw new SeatingError(
      413,
      "The notice or its extracted result is too large.",
    );
  if (!response.body) throw new SeatingError(400, "Choose a notice file.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum)
        throw new SeatingError(
          413,
          "The notice or its extracted result is too large.",
        );
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function spaceRequest(
  url: string,
  token: string,
  init: RequestInit = {},
  timeout = 40_000,
) {
  let response: Response;
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token);
  try {
    response = await fetch(url, {
      ...init,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    console.warn("Notice reader transport failed", {
      kind: error instanceof Error ? error.name : "UnknownError",
    });
    throw new SeatingError(
      502,
      "Could not reach the notice reader. Try again shortly.",
    );
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403)
      throw new SeatingError(
        503,
        "The app admin needs to update access to the private notice reader.",
      );
    if (response.status === 404)
      throw new SeatingError(
        503,
        "The notice reader is unavailable or its access token needs updating.",
      );
    if (response.status === 429)
      throw new SeatingError(
        429,
        "The notice reader is busy or its daily allowance is used. Try again later.",
      );
    throw new SeatingError(
      502,
      "The notice reader could not complete this request. Try again shortly.",
    );
  }
  return response;
}

async function spaceJson(
  url: string,
  token: string,
  body: BodyInit,
  headers?: Record<string, string>,
) {
  const response = await spaceRequest(url, token, {
    method: "POST",
    headers,
    body,
  });
  try {
    return JSON.parse(
      new TextDecoder().decode(await boundedBody(response, 64_000)),
    ) as unknown;
  } catch (error) {
    if (error instanceof SeatingError) throw error;
    throw new SeatingError(
      502,
      "The notice reader returned an invalid response. Try again shortly.",
    );
  }
}

function configuration(config: NoticeReaderConfig) {
  let url: URL;
  try {
    url = new URL(config.url ?? "");
  } catch {
    throw new SeatingError(
      503,
      "The app admin needs to configure the notice reader before importing files.",
    );
  }
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".hf.space") ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !config.token?.trim()
  ) {
    throw new SeatingError(
      503,
      "The app admin needs to configure access to the private notice reader.",
    );
  }
  return { base: url.origin + "/gradio_api", token: config.token.trim() };
}

function fileType(bytes: Uint8Array) {
  const ascii = (start: number, end: number) =>
    new TextDecoder().decode(bytes.slice(start, end));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (bytes[0] === 137 && ascii(1, 8) === "PNG\r\n\x1a\n") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(0, 5) === "%PDF-") return "application/pdf";
  throw new SeatingError(400, "Choose a PDF, JPG, PNG, or WebP notice.");
}

export async function submitNotice(
  request: Request,
  db: D1Database,
  account: string,
  config: NoticeReaderConfig,
): Promise<NoticeJob> {
  const { base, token } = configuration(config);
  const id = request.headers.get("X-Notice-Id") ?? "";
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))
    throw new SeatingError(400, "Reopen the notice importer and try again.");
  let source: string;
  try {
    source = decodeURIComponent(request.headers.get("X-Notice-Name") ?? "");
  } catch {
    throw new SeatingError(400, "Choose a notice file with a valid filename.");
  }
  if (
    !source ||
    source.length > 200 ||
    !/\.(?:pdf|jpe?g|png|webp)$/i.test(source)
  )
    throw new SeatingError(400, "Choose a PDF, JPG, PNG, or WebP notice.");
  const now = Date.now();
  await db
    .prepare("DELETE FROM exam_seating_imports WHERE expires_at <= ?")
    .bind(now)
    .run();
  const existing = await db
    .prepare(
      "SELECT * FROM exam_seating_imports WHERE id = ? AND account_id = ?",
    )
    .bind(id, account)
    .first<ImportJob>();
  if (existing?.provider_id) {
    if (!/^[a-f0-9]{32}$/.test(existing.provider_id))
      throw new SeatingError(
        404,
        "This notice uses an older reader. Select the file again.",
      );
    return { id, state: "pending" };
  }
  if (existing)
    throw new SeatingError(
      409,
      "This notice is still being uploaded. Try again shortly.",
    );
  const bytes = await boundedBody(request, maximumFile);
  const type = fileType(bytes);
  const reserved = await db
    .prepare(
      "INSERT INTO exam_seating_imports(id, account_id, source, created_at, expires_at) SELECT ?, ?, ?, ?, ? " +
        "WHERE (SELECT COUNT(*) FROM exam_seating_imports WHERE account_id = ? AND created_at > ?) < 32 ON CONFLICT(id) DO NOTHING RETURNING id",
    )
    .bind(id, account, source, now, now + 120_000, account, now - 3_600_000)
    .first<{ id: string }>();
  if (!reserved)
    throw new SeatingError(
      429,
      "Too many notice imports. Wait before uploading again.",
    );
  try {
    const form = new FormData();
    form.set("files", new Blob([bytes], { type }), source);
    const uploaded = await spaceJson(base + "/upload", token, form);
    if (
      !Array.isArray(uploaded) ||
      uploaded.length !== 1 ||
      typeof uploaded[0] !== "string" ||
      !uploaded[0].startsWith("/")
    ) {
      throw new SeatingError(
        502,
        "The notice reader did not accept the file. Try again.",
      );
    }
    const data = object(
      await spaceJson(
        base + "/call/parse_notice",
        token,
        JSON.stringify({
          data: [
            {
              path: uploaded[0],
              orig_name: source,
              meta: { _type: "gradio.FileData" },
            },
          ],
        }),
        { "Content-Type": "application/json" },
      ),
    );
    if (
      typeof data.event_id !== "string" ||
      !/^[a-f0-9]{32}$/.test(data.event_id)
    )
      throw new SeatingError(
        502,
        "The notice reader did not return an import ID. Try again.",
      );
    await db
      .prepare(
        "UPDATE exam_seating_imports SET provider_id = ?, expires_at = ? WHERE id = ? AND account_id = ?",
      )
      .bind(data.event_id, Date.now() + 3_600_000, id, account)
      .run();
    return { id, state: "pending" };
  } catch (error) {
    await db
      .prepare(
        "DELETE FROM exam_seating_imports WHERE id = ? AND account_id = ?",
      )
      .bind(id, account)
      .run();
    throw error;
  }
}

export async function noticeStatus(
  id: string,
  db: D1Database,
  account: string,
  config: NoticeReaderConfig,
): Promise<NoticeJob> {
  const { base, token } = configuration(config);
  const job = await db
    .prepare(
      "SELECT * FROM exam_seating_imports WHERE id = ? AND account_id = ? AND expires_at > ?",
    )
    .bind(id, account, Date.now())
    .first<ImportJob>();
  if (!job)
    throw new SeatingError(
      404,
      "This notice import expired. Select the file again.",
    );
  if (job.result_json)
    return { id, state: "done", result: JSON.parse(job.result_json) };
  if (!job.provider_id) return { id, state: "pending" };
  if (!/^[a-f0-9]{32}$/.test(job.provider_id))
    throw new SeatingError(
      404,
      "This notice uses an older reader. Select the file again.",
    );
  const response = await spaceRequest(
    base + "/call/parse_notice/" + job.provider_id,
    token,
    {},
    180_000,
  );
  const reader = response.body?.getReader();
  if (!reader)
    throw new SeatingError(
      502,
      "The notice reader returned an empty response.",
    );
  const decoder = new TextDecoder();
  let buffer = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done)
        throw new SeatingError(
          502,
          "The notice reader disconnected. Try again shortly.",
        );
      size += value.byteLength;
      if (size > 2_000_000)
        throw new SeatingError(
          413,
          "The extracted notice is too large. Upload fewer pages.",
        );
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      let end: number;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        const event = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const kind = event.match(/^event:\s*(\w+)/m)?.[1];
        if (kind === "error") {
          if (/quota|GPU.*(?:duration|time)|exceeded/i.test(event))
            throw new SeatingError(
              429,
              "The notice reader GPU allowance is used. Try again after its quota resets.",
            );
          throw new SeatingError(
            422,
            "This notice could not be read. Upload a clearer photo or add the rooms manually.",
          );
        }
        if (kind === "complete") {
          let result: NoticeJob["result"];
          try {
            const data: unknown = JSON.parse(
              event
                .split("\n")
                .filter((line) => line.startsWith("data:"))
                .map((line) => line.slice(5).trimStart())
                .join("\n"),
            );
            if (!Array.isArray(data) || data.length !== 1)
              throw new Error("Invalid event data");
            result = parsePaddleResults(JSON.stringify(data[0]), job.source);
          } catch {
            throw new SeatingError(
              502,
              "The extracted seating table could not be read. Try a clearer photo.",
            );
          }
          await db
            .prepare(
              "UPDATE exam_seating_imports SET result_json = ? WHERE id = ? AND account_id = ?",
            )
            .bind(JSON.stringify(result), id, account)
            .run();
          return { id, state: "done", result };
        }
        // Keep Gradio's stream connected: disconnecting at a heartbeat can cancel its job.
      }
    }
  } catch (error) {
    if (error instanceof SeatingError) throw error;
    throw new SeatingError(
      502,
      "The notice reader disconnected. Try again shortly.",
    );
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
