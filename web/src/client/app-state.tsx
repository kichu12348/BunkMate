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

function useAppState() {
  const [profile, setProfile] = useState<Profile | null>();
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
      setProfile(current);
      setOffline(false);
      await storage.setOfflineProfile(current).catch(() => undefined);
    } catch (error) {
      if (signal?.aborted) return;
      if (error instanceof ApiError && error.status === 401) {
        await storage.setOfflineProfile().catch(() => undefined);
        setProfile(null);
      } else if (error instanceof TypeError && !navigator.onLine) {
        const cached = await storage.getOfflineProfile().catch(() => undefined);
        if (!signal?.aborted) {
          setProfile(cached ?? null);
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

  const selectProfile = useCallback(
    (current: Profile) => {
      if (profile?.id !== current.id) {
        ++iteration.current;
        pending.current?.abort();
        setSnapshot(undefined);
        setManual([]);
        setReportError("");
      }
      setProfile(current);
      setOffline(false);
      void storage.setOfflineProfile(current).catch(() => undefined);
    },
    [profile?.id],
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
            storage.getSnapshot(current).catch(() => undefined),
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
        void storage.putSnapshot(current, fresh).catch(() => undefined);
      } catch (error) {
        if (id !== iteration.current || controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          await storage.setOfflineProfile().catch(() => undefined);
          if (id === iteration.current) setProfile(null);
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
    if (profile) void refresh(profile, true);
    return () => {
      ++iteration.current;
      pending.current?.abort();
    };
  }, [profile, refresh]);

  useEffect(() => {
    function reconnect() {
      if (profile) void refresh(profile);
      else void loadSession();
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
  }, [profile, refresh, loadSession]);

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
    selectProfile(
      await api<Profile>(
        "preferences",
        { field, value },
        undefined,
        profile?.id,
      ),
    );
  }

  async function logout() {
    await api("logout", {}, undefined, profile?.id);
    ++iteration.current;
    pending.current?.abort();
    setProfile(null);
    setSnapshot(undefined);
    setManual([]);
    await storage.setOfflineProfile().catch(() => undefined);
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
