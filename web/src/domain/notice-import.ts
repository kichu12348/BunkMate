import {
  validExamDate,
  type DraftRoom,
  type ExamSession,
} from "./exam-seating";

export interface ScannedNotice {
  date?: string;
  session?: ExamSession;
  startsAt?: string;
  title?: string;
  rooms: DraftRoom[];
  warnings: string[];
  mixed: boolean;
}

export function readNoticeMetadata(text: string) {
  const line = text.split(/\r?\n/).find((row) => /EXAM\s*DATE/i.test(row));
  const date = (line ?? text).match(
    /\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})\b/,
  );
  const iso = date
    ? [date[3], date[2].padStart(2, "0"), date[1].padStart(2, "0")].join("-")
    : "";
  const nearbyHeader = text.split(/\r?\n/).slice(0, 28).join(" ");
  const time =
    (line ?? "").match(/\b(\d{1,2})\s*[:.]\s*(\d{2})\s*(AM|PM)\b/i) ??
    (date
      ? nearbyHeader.match(/\b(\d{1,2})\s*[:.]\s*(\d{2})\s*(AM|PM)\b/i)
      : undefined);
  const hour = time
    ? (Number(time[1]) % 12) + (time[3].toUpperCase() === "PM" ? 12 : 0)
    : undefined;
  const shift = (
    line?.match(/\b(FN|AN)\b/i)?.[1] ??
    (date ? nearbyHeader.match(/\(\s*(FN|AN)\s*\)/i)?.[1] : undefined)
  )?.toUpperCase();
  const session =
    shift === "FN" || shift === "AN"
      ? shift
      : hour === undefined
        ? undefined
        : hour < 12
          ? "FN"
          : "AN";
  return {
    date: validExamDate(iso) ? iso : undefined,
    session: session as ExamSession | undefined,
    startsAt:
      hour !== undefined &&
      time &&
      Number(time[1]) >= 1 &&
      Number(time[1]) <= 12 &&
      Number(time[2]) < 60
        ? String(hour).padStart(2, "0") + ":" + time[2]
        : undefined,
    title: text
      .match(/(?:^|\n)\s*SCHEME\s*:\s*([^\r\n]+)/i)?.[1]
      ?.trim()
      .slice(0, 140),
  };
}

export function mergeNotices(notices: ScannedNotice[]): ScannedNotice {
  const dates = new Set(
    notices.flatMap((notice) => (notice.date ? [notice.date] : [])),
  );
  const sessions = new Set(
    notices.flatMap((notice) => (notice.session ? [notice.session] : [])),
  );
  const times = new Set(
    notices.flatMap((notice) => (notice.startsAt ? [notice.startsAt] : [])),
  );
  const mixed =
    notices.some((notice) => notice.mixed) ||
    dates.size > 1 ||
    sessions.size > 1 ||
    times.size > 1;
  return {
    date: dates.size === 1 ? [...dates][0] : undefined,
    session: sessions.size === 1 ? [...sessions][0] : undefined,
    startsAt: times.size === 1 ? [...times][0] : undefined,
    title: notices.find((notice) => notice.title)?.title,
    rooms: notices.flatMap((notice) => notice.rooms),
    warnings: [
      ...notices.flatMap((notice) => notice.warnings),
      ...(mixed
        ? [
            "These pages contain different exam dates or sessions. Import one sitting at a time.",
          ]
        : []),
    ],
    mixed,
  };
}

export interface NoticeJob {
  id: string;
  state: "pending" | "running" | "done";
  result?: ScannedNotice;
}
