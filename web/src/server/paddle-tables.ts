import { DomUtils, parseDocument } from "htmlparser2";
import { emptyRoom, type DraftRoom } from "../domain/exam-seating";
import {
  mergeNotices,
  readNoticeMetadata,
  type ScannedNotice,
} from "../domain/notice-import";

const heading =
  /(?:([1-9]\d?)\s*[).]\s*)?Subject\s*[:;]\s*([A-Z][A-Z0-9]{2,23})\s*[-–—:]?\s*(\d{1,4})\s*Nos?\b/gi;
const register = /\b[A-Z]{2,6}\d{2}[A-Z]{2,4}\d{3,5}\b/i;

function roomLabel(text: string) {
  const number = text.match(
    /^(?:Room\s*(?:No\.?\s*)?)?([1-5]\d{2}[A-Z]?)\b/i,
  )?.[1];
  const hall = text.match(
    /^(?:(?:MAIN|MINI|CENTRAL|NEW|OLD)\s+)?(?:SEMINAR\s+HALL|AUDITORIUM|DRAWING\s+HALL|EXAM\s+HALL|CONFERENCE\s+HALL|LIBRARY|LAB(?:ORATORY)?(?:\s+[A-Z0-9-]+)?)(?:\b|$)/i,
  )?.[0];
  return number ?? hall ?? "";
}

export function parsePaddlePage(
  html: string,
  text: string,
  source: string,
): ScannedNotice {
  const document = parseDocument(html);
  const rooms: DraftRoom[] = [];
  const warnings: string[] = [];
  for (const table of DomUtils.getElementsByTagName(
    "table",
    document.children,
  )) {
    const tableText = DomUtils.getText(table);
    if (!register.test(tableText) || !/Subject\s*[:;]/i.test(tableText))
      continue;
    let current: DraftRoom | undefined;
    let spans = new Map<number, { text: string; remaining: number }>();
    for (const row of DomUtils.getElementsByTagName("tr", table.children).slice(
      0,
      400,
    )) {
      const values = new Map(
        [...spans].map(([column, cell]) => [column, cell.text]),
      );
      spans = new Map(
        [...spans]
          .filter(([, cell]) => cell.remaining > 1)
          .map(([column, cell]) => [
            column,
            { ...cell, remaining: cell.remaining - 1 },
          ]),
      );
      let column = 0;
      for (const cell of DomUtils.getElementsByTagName(
        (name) => name === "td" || name === "th",
        row.children,
        false,
      )) {
        while (values.has(column)) column++;
        const width = Math.min(
          12,
          Math.max(1, Number.parseInt(cell.attribs.colspan ?? "1") || 1),
        );
        const height = Math.min(
          400,
          Math.max(1, Number.parseInt(cell.attribs.rowspan ?? "1") || 1),
        );
        for (let offset = 0; offset < width && column + offset < 12; offset++) {
          const value = offset === 0 ? DomUtils.getText(cell).trim() : "";
          values.set(column + offset, value);
          if (height > 1)
            spans.set(column + offset, { text: value, remaining: height - 1 });
        }
        column += width;
      }
      const left = values.get(0) ?? "";
      const label =
        !register.test(left) && !/Subject\s*[:;]/i.test(left)
          ? roomLabel(left)
          : "";
      const block =
        left.match(/\b(?:Old|New|Main|Academic)\s+Block\b/i)?.[0] ?? "";
      const total = values.get(1)?.trim() ?? "";
      const roster = [...values.values()]
        .reverse()
        .find((value) => register.test(value) || /Subject\s*[:;]/i.test(value));
      if (!roster) continue;
      const sections = [...roster.matchAll(heading)];
      if (
        !current ||
        (label && label !== current.room) ||
        (sections[0]?.[1] === "1" && current.groups.length > 0)
      ) {
        current = emptyRoom(label);
        current.groups = [];
        current.block = block;
        current.printedTotal = /^\d{1,4}$/.test(total) ? Number(total) : null;
        rooms.push(current);
      }
      const add = (
        content: string,
        subject = "",
        printedCount: number | null = null,
      ) => {
        if (content.trim() || subject)
          current!.groups.push({
            subject,
            printedCount,
            registrationList: content.trim(),
          });
      };
      const preceding = roster.slice(0, sections[0]?.index ?? roster.length);
      if (register.test(preceding)) add(preceding);
      for (const [index, section] of sections.entries()) {
        add(
          roster.slice(
            section.index! + section[0].length,
            sections[index + 1]?.index,
          ),
          section[2].toUpperCase(),
          Number(section[3]),
        );
      }
    }
  }
  for (const room of rooms) {
    if (!room.room)
      warnings.push(
        source +
          " — a room label is hidden or unreadable. Enter it before publishing.",
      );
  }
  if (!rooms.length)
    warnings.push(
      source +
        " — no seating table was recognized. Add its rooms manually or upload a clearer photo.",
    );
  return { ...readNoticeMetadata(text), rooms, warnings, mixed: false };
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function parsePaddleResults(jsonl: string, source: string) {
  const notices: ScannedNotice[] = [];
  for (const line of jsonl.split("\n").filter((line) => line.trim())) {
    const result = object(object(JSON.parse(line)).result);
    if (!Array.isArray(result.layoutParsingResults))
      throw new Error("Invalid Paddle result");
    for (const page of result.layoutParsingResults) {
      if (notices.length >= 16) throw new Error("Too many Paddle pages");
      const value = object(page);
      const pruned = object(value.prunedResult);
      const blocks = Array.isArray(pruned.parsing_res_list)
        ? pruned.parsing_res_list.map(object)
        : [];
      const markdown = object(value.markdown).text;
      const contents = blocks.map((block) =>
        typeof block.block_content === "string"
          ? block.block_content.replace(/\\n/g, "\n")
          : "",
      );
      const html =
        contents.join("\n") || (typeof markdown === "string" ? markdown : "");
      const text = DomUtils.getText(parseDocument(html).children);
      notices.push(
        parsePaddlePage(html, text, source + ", page " + (notices.length + 1)),
      );
    }
  }
  if (!notices.length) throw new Error("Empty Paddle result");
  return mergeNotices(notices);
}
