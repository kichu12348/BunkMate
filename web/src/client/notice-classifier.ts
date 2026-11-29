import "@tensorflow/tfjs-backend-cpu";
import {
  argMax,
  getBackend,
  matMul,
  setBackend,
  softmax,
  tensor2d,
  tidy,
} from "@tensorflow/tfjs-core";
import {
  emptyRoom,
  normalizeRegisterId,
  type DraftRoom,
  type SubjectRoster,
} from "../domain/exam-seating";
import {
  readNoticeMetadata,
  type ScannedNotice,
} from "../domain/notice-import";
export type { ScannedNotice } from "../domain/notice-import";

export interface NoticeLine {
  text: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  confidence: number;
  slope?: number;
}

export interface NoticePage {
  source: string;
  width: number;
  lines: NoticeLine[];
  text: string;
  dividers?: { y: number; slope: number }[];
}

const roles = [
  "subject",
  "registration",
  "room",
  "total",
  "header",
  "other",
] as const;
const subjectPattern =
  /^[|_~\s]*(?:([0-9Il])\s*[).:\-|]*\s*)?SUB[JI1 ]E?C[T7]\s*[:.;\-]?\s*([A-Z][A-Z0-9]{2,23})\s*(?:[-–—:]?\s*(\d{1,3})\s*(?:N[O0][S5]?\b)?)?/i;
const roomPattern =
  /^[|_\s]*(?:ROOM\s+(?:NO\.?\s*)?)?([1-5]\d{2}[A-Z]?)(?:\b|$)/i;
const namedRoomPattern =
  /^(?:(?:MAIN|MINI|CENTRAL|NEW|OLD)\s+)?(?:SEMINAR\s+HALL|AUDITORIUM|DRAWING\s+HALL|EXAM\s+HALL|CONFERENCE\s+HALL|LIBRARY|LAB(?:ORATORY)?(?:\s+[A-Z0-9-]+)?)(?:\b|$)/i;
const blockPattern = /\b(OLD|NEW|MAIN|ACADEMIC)\s+BL[O0]CK\b/i;

function header(text: string) {
  return /\b(?:EXAM\s*DATE|SEATING\s+ALLOCATION|SCHEME\s*:|REGISTER\s+NUMBER|KTU\s+EXAM|COLLEGE\s+OF)\b/i.test(
    text,
  );
}

function registrations(text: string) {
  const normalized = text.toUpperCase();
  const campus = normalized.match(/L?CHN\s*\d{2}\s*[A-Z]{2}\s*\d{3}(?!\d)/g);
  const matches =
    campus ?? normalized.match(/\b[A-Z]{2,6}\d{2}[A-Z]{2,4}\d{3,5}\b/g) ?? [];
  return matches.map(normalizeRegisterId).filter(Boolean);
}

function subjectLine(text: string) {
  const match = subjectPattern.exec(text.trim());
  if (!match) return;
  return {
    order: match[1] ? Number(match[1]) || 1 : undefined,
    subject: match[2].toUpperCase(),
    printedCount: match[3] ? Number(match[3]) : null,
  };
}

export function isSubjectHeading(text: string) {
  return Boolean(subjectLine(text));
}

function median(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// Columns are subject, registration, room, room total, heading, and other.
// Text features carry the broad decision. Position helps distinguish adjacent table cells.
const roleWeights = [
  [9, -3, -2, -1, -2, -3],
  [-2, 9, -3, -3, -1, -3],
  [-2, -3, 8, -3, -2, -1],
  [-2, -3, -2, 8, -2, -1],
  [-1, -2, -2, -2, 8, -2],
  [1, 1, -1, -1, 0, 0],
  [-1, -1, 1, 0, 0, 0],
  [-1, -1, 0, 1, 0, 0],
  [0, 0, 0, 0, 0, 3],
];

async function classify(page: NoticePage) {
  if (!page.lines.length) return [];
  if (getBackend() !== "cpu") await setBackend("cpu");
  const features = page.lines.map((line) => {
    const text = line.text.trim();
    const x = line.left / page.width;
    return [
      Number(Boolean(subjectLine(text))),
      Number(registrations(text).length > 0),
      Number(roomPattern.test(text) || namedRoomPattern.test(text)),
      Number(/^\d{1,3}$/.test(text) && Number(text) < 100),
      Number(header(text)),
      Number(x > 0.36),
      Number(x < 0.4),
      Number(x > 0.2 && x < 0.52),
      1,
    ];
  });
  const labels = tidy(() => {
    const input = tensor2d(features);
    const model = tensor2d(roleWeights);
    return Array.from(argMax(softmax(matMul(input, model)), 1).dataSync());
  });
  const slopes = page.lines
    .filter(
      (line) =>
        registrations(line.text).length >= 2 && line.slope !== undefined,
    )
    .map((line) => line.slope!)
    .filter((slope) => Math.abs(slope) < 0.25);
  const slope = median(slopes) ?? 0;
  return page.lines
    .map((line, index) => ({
      ...line,
      role: roles[labels[index]],
      y: (line.top + line.bottom) / 2 - slope * (line.left - page.width / 2),
    }))
    .sort((a, b) => a.y - b.y || a.left - b.left);
}

interface CollectedRoom {
  first: number;
  last: number;
  groups: SubjectRoster[];
  band?: number;
}

function tableBand(page: NoticePage, line: NoticeLine) {
  const y = (line.top + line.bottom) / 2;
  return (page.dividers ?? []).filter(
    (divider) => y > divider.y + divider.slope * (line.left - page.width / 2),
  ).length;
}

export async function classifyNotice(
  pages: NoticePage[],
): Promise<ScannedNotice> {
  const rooms: DraftRoom[] = [];
  const warnings = new Set<string>();
  const metadata = pages.map((page) => readNoticeMetadata(page.text));
  const dates = new Set(
    metadata.flatMap((page) => (page.date ? [page.date] : [])),
  );
  const sessions = new Set(
    metadata.flatMap((page) => (page.session ? [page.session] : [])),
  );
  const mixed = dates.size > 1 || sessions.size > 1;
  for (const page of pages) {
    const lines = await classify(page);
    const subjects = lines.filter((line) => line.role === "subject");
    const firstRosterX =
      median(subjects.map((line) => line.left)) ??
      median(
        lines
          .filter((line) => line.role === "registration")
          .map((line) => line.left),
      ) ??
      page.width * 0.45;
    // Subject and ID columns are well separated from room labels on the printed notices.
    const leftEdge = firstRosterX - page.width * 0.09;
    const roomLabels = lines.filter(
      (line) => line.role === "room" && line.left < leftEdge,
    );
    const totalLabels = lines.filter(
      (line) =>
        line.role === "total" &&
        line.left < leftEdge &&
        line.left >= firstRosterX - page.width * 0.22,
    );
    const blocks = lines.filter(
      (line) => blockPattern.test(line.text) && line.left < leftEdge,
    );
    const collected: CollectedRoom[] = [];
    const roomByBand = new Map<number, CollectedRoom>();
    let current: CollectedRoom | undefined;
    let roster: SubjectRoster | undefined;
    let lowConfidence = false;
    const useBands = Boolean(page.dividers?.length);

    for (const line of lines) {
      if (line.left < leftEdge) continue;
      if (line.role !== "subject" && line.role !== "registration") continue;
      const band = useBands ? tableBand(page, line) : undefined;
      if (band !== undefined && current?.band !== band) {
        current = roomByBand.get(band);
        roster = current?.groups.at(-1);
      }
      if (line.role === "subject") {
        const subject = subjectLine(line.text);
        if (!subject) continue;
        if (
          !current ||
          (!useBands &&
            ((subject.order === 1 && current.groups.length) ||
              (subject.order !== 2 &&
                subject.order !== 3 &&
                current.groups[0]?.subject === subject.subject)))
        ) {
          current = { first: line.y, last: line.y, groups: [], band };
          collected.push(current);
          if (band !== undefined) roomByBand.set(band, current);
        }
        if (roster?.subject === subject.subject && !roster.registrationList) {
          roster.printedCount ??= subject.printedCount;
          continue;
        }
        roster = {
          subject: subject.subject,
          printedCount: subject.printedCount,
          registrationList: "",
        };
        current.groups.push(roster);
        current.last = line.y;
      } else if (line.role === "registration") {
        const ids = registrations(line.text);
        if (!ids.length) continue;
        if (!current) {
          current = { first: line.y, last: line.y, groups: [], band };
          collected.push(current);
          if (band !== undefined) roomByBand.set(band, current);
        }
        if (!roster) {
          roster = { subject: "", printedCount: null, registrationList: "" };
          current.groups.push(roster);
        }
        if (line.confidence < 75) lowConfidence = true;
        roster.registrationList +=
          (roster.registrationList ? "\n" : "") + ids.join(", ");
        current.last = line.y;
      }
    }

    if (!collected.length)
      warnings.add(
        page.source +
          " — no room rosters were recognized. Upload a clearer crop or add the room manually.",
      );
    if (lowConfidence)
      warnings.add(
        page.source +
          " — review the registration IDs against the photo. Some lines were hard to read.",
      );
    for (const [index, section] of collected.entries()) {
      const minimum =
        index === 0
          ? section.first - page.width * 0.035
          : (collected[index - 1].last + section.first) / 2;
      const maximum =
        index + 1 === collected.length
          ? section.last + page.width * 0.045
          : (section.last + collected[index + 1].first) / 2;
      const center = (section.first + section.last) / 2;
      const inSection = <T extends NoticeLine & { y: number }>(items: T[]) =>
        items
          .filter((line) =>
            useBands
              ? tableBand(page, line) === section.band
              : line.y >= minimum && line.y < maximum,
          )
          .sort((a, b) => Math.abs(a.y - center) - Math.abs(b.y - center));
      const candidates = inSection(roomLabels);
      const label = (line: NoticeLine) =>
        line.text.match(roomPattern)?.[1] ??
        line.text.match(namedRoomPattern)?.[0] ??
        "";
      const roomLabel = candidates[0];
      const roomsFound = new Set(
        candidates.map((line) => label(line).toUpperCase()).filter(Boolean),
      );
      const room = roomLabel && roomsFound.size === 1 ? label(roomLabel) : "";
      const block =
        roomLabel?.text.match(blockPattern)?.[1] ??
        inSection(blocks)[0]?.text.match(blockPattern)?.[1];
      const groupsTotal = section.groups.reduce(
        (sum, group) => sum + (group.printedCount ?? 0),
        0,
      );
      const total = inSection(totalLabels).find(
        (line) =>
          Number(line.text.trim()) >= 10 ||
          Number(line.text.trim()) === groupsTotal,
      );
      const entry = emptyRoom(room);
      entry.block = block
        ? block[0].toUpperCase() + block.slice(1).toLowerCase() + " Block"
        : "";
      entry.groups = section.groups;
      entry.printedTotal = total ? Number(total.text.trim()) : null;
      if (!room)
        warnings.add(
          page.source +
            " — a room label was hidden or unreadable. Fill it in before publishing.",
        );
      rooms.push(entry);
    }
  }
  if (mixed)
    warnings.add(
      "These pages appear to belong to different exam dates or sessions. Import one sitting at a time.",
    );
  return {
    rooms,
    warnings: [...warnings],
    mixed,
    date: dates.size === 1 ? [...dates][0] : undefined,
    session: sessions.size === 1 ? [...sessions][0] : undefined,
    startsAt: metadata.find((page) => page.startsAt)?.startsAt,
    title: metadata.find((page) => page.title)?.title,
  };
}
