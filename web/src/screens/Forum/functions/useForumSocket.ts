import { useEffect, useRef, useState } from "react";
import type { Message } from "@bunkmate/core/api-types";
import { readForumMessage } from "@bunkmate/core/campus";
import { api, message } from "../../../client/api";
import { mergeMessages, type Gif, type Page } from "./messages";

/** Manages forum WebSocket connectivity, history pagination, scroll anchoring, and viewport height. */
export function useForumSocket({
  account,
  offline,
  onSent,
}: {
  account: string;
  offline: boolean;
  onSent: () => void;
}) {
  const [items, setItems] = useState<Message[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [error, setError] = useState("");
  const [connection, setConnection] = useState<
    "connecting" | "online" | "disconnected"
  >("connecting");
  const [retry, setRetry] = useState(0);
  const [sending, setSending] = useState(false);

  const socket = useRef<WebSocket | undefined>(undefined);
  const scrollArea = useRef<HTMLDivElement>(null);
  const forumRef = useRef<HTMLElement>(null);
  const scrollTarget = useRef<
    "bottom" | { height: number; top: number } | undefined
  >(undefined);
  const active = useRef<AbortController | undefined>(undefined);
  const onSentRef = useRef(onSent);
  onSentRef.current = onSent;

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () =>
      forumRef.current?.style.setProperty(
        "--forum-height",
        `${viewport.height}px`,
      );
    resize();
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    const list = scrollArea.current;
    if (list && scrollTarget.current) {
      list.scrollTop =
        scrollTarget.current === "bottom"
          ? list.scrollHeight
          : scrollTarget.current.top +
            list.scrollHeight -
            scrollTarget.current.height;
      scrollTarget.current = undefined;
    }
  }, [items]);

  useEffect(() => {
    if (offline) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setHistoryError("");
    api<Page>("forum/history", undefined, controller.signal, account)
      .then((page) => {
        scrollTarget.current = "bottom";
        setItems((previous) => mergeMessages(previous, page.messages));
        setNext(page.next);
      })
      .catch((problem) => {
        if (!controller.signal.aborted) setHistoryError(message(problem));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    let closed = false;
    let reconnect: ReturnType<typeof setTimeout>;
    let attempt = 0;

    function connect() {
      const url = new URL("/api/forum/socket", location.href);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("account", account);
      const current = new WebSocket(url);
      socket.current = current;

      current.addEventListener("open", () => {
        if (closed) return;
        setConnection("online");
        if (attempt) {
          void api<Page>("forum/history", undefined, controller.signal, account)
            .then((page) => {
              if (!controller.signal.aborted)
                setItems((previous) => mergeMessages(previous, page.messages));
            })
            .catch(() => undefined);
        }
        attempt = 0;
      });

      current.addEventListener("message", ({ data }) => {
        if (closed || typeof data !== "string") return;
        try {
          const packet = JSON.parse(data);
          if (packet.type === "error" && typeof packet.message === "string") {
            setError(packet.message);
            setSending(false);
            return;
          }
          const item = readForumMessage(packet.item);
          if (!item) return;
          const list = scrollArea.current;
          if (
            packet.type === "sent" ||
            (list &&
              list.scrollHeight - list.scrollTop - list.clientHeight < 120)
          ) {
            scrollTarget.current = "bottom";
          }
          setItems((previous) => mergeMessages(previous, [item]));
          if (packet.type === "sent") {
            setSending(false);
            onSentRef.current();
          }
        } catch {
          // Skip malformed messages.
        }
      });

      current.addEventListener("close", () => {
        if (closed) return;
        setSending(false);
        setConnection("disconnected");
        if (attempt < 4) reconnect = setTimeout(connect, 2000 * ++attempt);
      });
    }

    setConnection("connecting");
    connect();

    return () => {
      controller.abort();
      closed = true;
      clearTimeout(reconnect);
      socket.current?.close();
      socket.current = undefined;
    };
  }, [account, offline, retry]);

  async function loadOlder() {
    if (next === null || loading) return;
    setLoading(true);
    setHistoryError("");
    const signal = active.current?.signal;
    try {
      const page = await api<Page>(
        `forum/history?offset=${next}`,
        undefined,
        signal,
        account,
      );
      if (signal?.aborted) return;
      const list = scrollArea.current;
      if (list)
        scrollTarget.current = {
          height: list.scrollHeight,
          top: list.scrollTop,
        };
      setItems((previous) => mergeMessages(previous, page.messages));
      setNext(page.next);
    } catch (problem) {
      if (!signal?.aborted) setHistoryError(message(problem));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  function transmit(
    payload: { content: string; image?: string } | { gif?: Gif },
  ) {
    if (sending || socket.current?.readyState !== WebSocket.OPEN) return;
    setError("");
    try {
      socket.current.send(JSON.stringify(payload));
      setSending(true);
    } catch {
      setError("Your message could not be sent. Reconnect and try again.");
    }
  }

  return {
    items,
    next,
    loading,
    historyError,
    error,
    setError,
    connection,
    sending,
    scrollArea,
    forumRef,
    reconnect: () => setRetry((count) => count + 1),
    loadOlder,
    transmit,
  };
}
