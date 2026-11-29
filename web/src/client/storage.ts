import { slotKey } from "@bunkmate/core/attendance";
import type {
  AttendanceSnapshot,
  ManualMark,
  Slot,
} from "@bunkmate/core/attendance-types";
import type { Account, DutyLeave } from "../domain/models";

let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open("bunkmate", 1);
    opening.onupgradeneeded = () => {
      const db = opening.result;
      db.createObjectStore("app");
      db.createObjectStore("snapshots");
      const marks = db.createObjectStore("marks");
      marks.createIndex("account", "account");
      const leave = db.createObjectStore("dutyLeave");
      leave.createIndex("account", "account");
    };
    opening.onsuccess = () => {
      opening.result.onversionchange = () => {
        opening.result.close();
        database = undefined;
      };
      resolve(opening.result);
    };
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () =>
      reject(new Error("Close other BunkMate tabs to open local storage."));
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

async function transact<T>(
  store: string,
  mode: IDBTransactionMode,
  perform: (data: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = perform(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () =>
      reject(
        transaction.error ??
          request.error ??
          new Error("Could not save to this device."),
      );
  });
}

interface OfflineProfile {
  profile: Account;
  verifiedAt: number;
}
export async function getOfflineProfile(): Promise<Account | undefined> {
  const value = await transact<OfflineProfile | undefined>(
    "app",
    "readonly",
    (store) => store.get("active"),
  );
  if (!value || Date.now() - value.verifiedAt >= 14 * 24 * 60 * 60 * 1000) {
    return undefined;
  }
  const { id, name, username } = value.profile;
  return { id, name, username };
}
export function setOfflineProfile(account?: Account) {
  if (account)
    return transact("app", "readwrite", (store) =>
      store.put(
        {
          profile: {
            id: account.id,
            name: account.name,
            username: account.username,
          },
          verifiedAt: Date.now(),
        },
        "active",
      ),
    );
  return transact("app", "readwrite", (store) => store.delete("active"));
}

export function getProfilePhoto(account: string) {
  return transact<Blob | undefined>("app", "readonly", (store) =>
    store.get(["profile-photo", account]),
  );
}

export function saveProfilePhoto(account: string, photo?: Blob) {
  const key = ["profile-photo", account];
  return photo
    ? transact("app", "readwrite", (store) => store.put(photo, key))
    : transact("app", "readwrite", (store) => store.delete(key));
}

export function getSnapshot(account: string) {
  return transact<AttendanceSnapshot | undefined>(
    "snapshots",
    "readonly",
    (store) => store.get(account),
  );
}
export function putSnapshot(account: string, snapshot: AttendanceSnapshot) {
  return transact("snapshots", "readwrite", (store) =>
    store.put(snapshot, account),
  );
}

export function getMarks(account: string) {
  return transact<Array<ManualMark & { account: string }>>(
    "marks",
    "readonly",
    (store) => store.index("account").getAll(account),
  );
}

export async function putMark(account: string, mark: ManualMark) {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("marks", "readwrite");
    const store = transaction.objectStore("marks");
    const key = [account, slotKey(mark)];
    const existing = store.get(key);
    let conflict = false;
    existing.onsuccess = () => {
      if (existing.result && existing.result.subjectId !== mark.subjectId) {
        conflict = true;
        transaction.abort();
        return;
      }
      store.put({ ...mark, account }, key);
    };
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        conflict
          ? new Error(
              "Another subject already has a manual entry for this hour.",
            )
          : (transaction.error ?? new Error("Could not save attendance.")),
      );
  });
}

export function deleteMark(account: string, slot: Slot) {
  return transact("marks", "readwrite", (store) =>
    store.delete([account, slotKey(slot)]),
  );
}
interface LegacyDutyLeave {
  id: string;
  from: string;
  to: string;
  reason: string;
  document?: Blob;
}

export async function getDutyLeaves(account: string) {
  const entries = await transact<(DutyLeave | LegacyDutyLeave)[]>(
    "dutyLeave",
    "readonly",
    (store) => store.index("account").getAll(account),
  );
  return entries.map((entry): DutyLeave =>
    "date" in entry
      ? entry
      : {
          id: entry.id,
          date: entry.from,
          ...(entry.from !== entry.to ? { endDate: entry.to } : {}),
          reason: entry.reason,
          document: entry.document,
          documentName:
            entry.document instanceof File ? entry.document.name : undefined,
          hours: "full_day",
          approved: false,
          createdAt: 0,
        },
  );
}
export function saveDutyLeave(account: string, leave: DutyLeave) {
  return transact("dutyLeave", "readwrite", (store) =>
    store.put({ ...leave, account }, [account, leave.id]),
  );
}
export function deleteDutyLeave(account: string, id: string) {
  return transact("dutyLeave", "readwrite", (store) =>
    store.delete([account, id]),
  );
}
