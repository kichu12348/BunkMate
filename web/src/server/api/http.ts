import { UpstreamError } from "./types";

/** Streams an upstream JSON response to the client without caching. */
export function forwardJson(response: Response): Response {
  return new Response(response.status === 204 ? null : response.body, {
    status: response.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Reads and validates a bounded JSON object payload from a request body. */
export async function readJsonBody(
  request: Request,
  limit = 8192,
): Promise<Record<string, unknown>> {
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
    throw new UpstreamError(415, "This request needs JSON.");
  }
  if (Number(request.headers.get("Content-Length") ?? 0) > limit) {
    throw new UpstreamError(413, "This request is too large.");
  }
  const reader = request.body?.getReader();
  if (!reader)
    throw new UpstreamError(400, "This request is missing its data.");

  try {
    let size = 0;
    let jsonText = "";
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw new UpstreamError(413, "This request is too large.");
      }
      jsonText += decoder.decode(value, { stream: true });
    }
    const data: unknown = JSON.parse(jsonText + decoder.decode());
    if (data && typeof data === "object" && !Array.isArray(data)) {
      return data as Record<string, unknown>;
    }
  } catch (error) {
    if (error instanceof UpstreamError) throw error;
  }
  throw new UpstreamError(400, "This request contains invalid JSON.");
}

/** Validates and extracts a non-empty bounded string field from a JSON payload. */
export function requireTextField(
  data: Record<string, unknown>,
  field: string,
  maxLength = 256,
): string {
  const value = data[field];
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new UpstreamError(
      400,
      `Check the ${field.replaceAll("_", " ")} field.`,
    );
  }
  return value;
}
