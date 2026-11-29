import { createClientOnlyFn } from "@tanstack/react-start";
import type { DraftRoom } from "../../../../../domain/exam-seating";
import type { ScannedNotice } from "../../../../../domain/notice-import";

export interface RoomEditor {
  key: string;
  room: DraftRoom;
}

export const addEditor = (room: DraftRoom): RoomEditor => ({
  key: crypto.randomUUID(),
  room: {
    ...room,
    layout: { ...room.layout, order: "columns", rosterOrder: "departments" },
  },
});

export const inputNumber = (value: string): number | null =>
  value === "" ? null : Number(value);

export const readNotices = createClientOnlyFn(
  async (
    files: File[],
    account: string,
    signal: AbortSignal,
    progress: (message: string) => void,
    onNotice: (notice: ScannedNotice, file: File) => void,
  ) => {
    const { readPaddleNotices } =
      await import("../../../../../client/paddle-ocr");
    return readPaddleNotices(files, account, signal, progress, onNotice);
  },
);
