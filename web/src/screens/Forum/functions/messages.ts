import type { Message } from "@bunkmate/core/api-types";
import { publicImageUrl } from "@bunkmate/core/campus";

export interface Page {
  messages: Message[];
  next: number | null;
}

export interface Gif {
  url: string;
  title: string;
}

export const messageTimeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

/** Deduplicates and sorts forum messages in chronological order. */
export function mergeMessages(
  previous: Message[],
  incoming: Message[],
): Message[] {
  const unique = new Map(previous.map((item) => [String(item.id), item]));
  for (const item of incoming) unique.set(String(item.id), item);
  return [...unique.values()].sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp),
  );
}

/** Extracts clean text and validated HTTPS image URL from a forum draft and optional GIF attachment. */
export function parseDraftMessage(
  draft: string,
  attachment?: Gif,
): { content: string; image?: string } | { error: string } | null {
  const imageMatch = /\*img:([^*]+)\*/.exec(draft);
  const image = attachment?.url ?? publicImageUrl(imageMatch?.[1]?.trim());
  if (imageMatch && !image)
    return { error: "Use an HTTPS link for the image." };
  const content = draft.replace(/\*img:[^*]+\*/g, "").trim();
  if (!content && !image) return null;
  return { content, image };
}
