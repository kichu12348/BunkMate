import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, api, message } from "./api";
import * as storage from "./storage";
import {
  mergeLessons,
  slotKey,
  transformAttendance,
} from "@bunkmate/core/attendance";
import type {
  AttendanceSnapshot,
  AttendanceWire,
  ManualMark,
  Slot,
} from "@bunkmate/core/attendance-types";
import type { Profile } from "../domain/models";

type SessionState =
  | { profile: Profile; readCache: boolean }
  | { profile: null; readCache: false }
  | undefined;

function useAppState() {
  const [session, setSession] = useState<SessionState>();
  const profile = session === undefined ? undefined : session.profile;
  const [sessionError, setSessionError] = useState("");
  const [snapshot, setSnapshot] = useState<AttendanceSnapshot>();
  const [manual, setManual] = useState<ManualMark[]>([]);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const [reportError, setReportError] = useState("");
  const [reportSelection, setReportSelection] = useState<{
    account: string;
    dates: string[];
  }>();
  const iteration = useRef(0);
  const pending = useRef<AbortController | undefined>(undefined);

  const loadSession = useCallback(async (signal?: AbortSignal) => {
    setSessionError("");
    try {
      const current = await api<Profile>("session", undefined, signal);
      if (signal?.aborted) return;
      setSession({ profile: current, readCache: true });
      setOffline(false);
      await storage.setOfflineProfile(current).catch(() => undefined);
    } catch (error) {
      if (signal?.aborted) return;
      if (error instanceof ApiError && error.status === 401) {
        await storage.setOfflineProfile().catch(() => undefined);
        setSession({ profile: null, readCache: false });
      } else if (error instanceof TypeError && !navigator.onLine) {
        const cached = await storage.getOfflineProfile().catch(() => undefined);
        if (!signal?.aborted) {
          setSession(
            cached
              ? {
                  profile: { ...cached, year: "0", semester: "0" },
                  readCache: true,
                }
              : { profile: null, readCache: false },
          );
          setOffline(true);
        }
      } else {
        setSessionError(message(error));
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSession(controller.signal);
    return () => controller.abort();
  }, [loadSession]);

  const clearActiveData = useCallback(() => {
    ++iteration.current;
    pending.current?.abort();
    setLoading(false);
    setSnapshot(undefined);
    setManual([]);
    setReportError("");
  }, []);

  const selectProfile = useCallback(
    (current: Profile) => {
      if (profile?.id !== current.id) clearActiveData();
      setSession({ profile: current, readCache: true });
      setOffline(false);
      void storage.setOfflineProfile(current).catch(() => undefined);
    },
    [profile?.id, clearActiveData],
  );

  const refresh = useCallback(
    async (current: Profile, readCache = false) => {
      const id = ++iteration.current;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      setLoading(true);
      setReportError("");
      if (readCache) {
        setSnapshot(undefined);
        setManual([]);
      }
      try {
        if (readCache) {
          const [cached, marks] = await Promise.all([
            storage.getSnapshot(current.id).catch(() => undefined),
            storage.getMarks(current.id).catch(() => []),
          ]);
          if (id !== iteration.current) return;
          setSnapshot(cached);
          setManual(marks);
        }
        const fresh = transformAttendance(
          await api<AttendanceWire>(
            "attendance",
            undefined,
            controller.signal,
            current.id,
          ),
        );
        if (id !== iteration.current) return;
        setSnapshot(fresh);
        setOffline(false);
        void storage.putSnapshot(current.id, fresh).catch(() => undefined);
      } catch (error) {
        if (id !== iteration.current || controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          await storage.setOfflineProfile().catch(() => undefined);
          if (id === iteration.current)
            setSession({ profile: null, readCache: false });
        } else if (error instanceof ApiError && error.status === 409) {
          setSnapshot(undefined);
          setManual([]);
          await loadSession(controller.signal);
        } else {
          setOffline(!navigator.onLine);
          setReportError(message(error));
        }
      } finally {
        if (id === iteration.current) setLoading(false);
      }
    },
    [loadSession],
  );

  useEffect(() => {
    if (session?.profile) void refresh(session.profile, session.readCache);
    return () => {
      ++iteration.current;
      pending.current?.abort();
    };
  }, [session, refresh]);

  useEffect(() => {
    function reconnect() {
      if (!profile || offline) void loadSession();
      else void refresh(profile);
    }
    function disconnect() {
      setOffline(true);
    }
    addEventListener("online", reconnect);
    addEventListener("offline", disconnect);
    return () => {
      removeEventListener("online", reconnect);
      removeEventListener("offline", disconnect);
    };
  }, [profile, offline, refresh, loadSession]);

  const schedule = useMemo(
    () =>
      snapshot
        ? mergeLessons(
            snapshot.lessons,
            manual.filter((mark) =>
              snapshot.subjects.some(
                (subject) => subject.id === mark.subjectId,
              ),
            ),
          )
        : [],
    [snapshot, manual],
  );

  async function saveMark(mark: ManualMark) {
    if (!profile || !snapshot) throw new Error("Open your attendance first.");
    const other = schedule.find(
      (lesson) =>
        lesson.subjectId !== mark.subjectId &&
        slotKey(lesson) === slotKey(mark),
    );
    if (other)
      throw new Error(
        "This hour already belongs to " +
          (snapshot.subjects.find((subject) => subject.id === other.subjectId)
            ?.name ?? "another subject") +
          ".",
      );
    await storage.putMark(profile.id, mark);
    setManual((previous) => [
      ...previous.filter((item) => slotKey(item) !== slotKey(mark)),
      mark,
    ]);
  }

  async function removeMark(slot: Slot) {
    if (!profile) return;
    await storage.deleteMark(profile.id, slot);
    setManual((previous) =>
      previous.filter((item) => slotKey(item) !== slotKey(slot)),
    );
  }

  async function updatePreference(field: "year" | "semester", value: string) {
    const updated = await api<Profile>(
      "preferences",
      { field, value },
      undefined,
      profile?.id,
    );
    ++iteration.current;
    pending.current?.abort();
    setSnapshot(undefined);
    setReportError("");
    setSession({ profile: updated, readCache: false });
    setOffline(false);
  }

  async function logout() {
    const result = await api<{ profile?: Profile | null }>(
      "logout",
      {},
      undefined,
      profile?.id,
    );
    const nextProfile = result?.profile ?? null;
    clearActiveData();
    setOffline(false);
    setReportSelection(undefined);
    if (nextProfile) {
      setSession({ profile: nextProfile, readCache: true });
      await storage.setOfflineProfile(nextProfile).catch(() => undefined);
    } else {
      setSession({ profile: null, readCache: false });
      await storage.setOfflineProfile().catch(() => undefined);
    }
  }

  return {
    profile,
    sessionError,
    snapshot,
    schedule,
    loading,
    offline,
    reportError,
    reportDates:
      reportSelection?.account === profile?.id
        ? (reportSelection?.dates ?? [])
        : [],
    setReportDates: (dates: string[]) => {
      if (profile) setReportSelection({ account: profile.id, dates });
    },
    selectProfile,
    saveMark,
    removeMark,
    updatePreference,
    logout,
    retrySession: () => loadSession(),
    reload: () => profile && refresh(profile),
  };
}

const AppState = createContext<ReturnType<typeof useAppState> | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <AppState.Provider value={useAppState()}>{children}</AppState.Provider>
  );
}
export function useApp() {
  const state = useContext(AppState);
  if (!state) throw new Error("BunkMate state is missing.");
  return state;
}
