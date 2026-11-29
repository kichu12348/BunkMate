import { useEffect, useState } from "react";
import { api, message } from "../../../../client/api";
import { Notice, Sheet, ui } from "../../../../components/Ui";
import type { Gif } from "../../functions/messages";
import styles from "./GifPicker.module.css";

/** Debounced GIF search and selection bottom sheet powered by KLIPY. */
export function GifPicker({
  account,
  close,
  select,
}: {
  account: string;
  close: () => void;
  select: (gif: Gif) => void;
}) {
  const [query, setQuery] = useState("");
  const [gifs, setGifs] = useState<Gif[]>([]);
  const [state, setState] = useState({ loading: true, error: "" });

  useEffect(() => {
    const current = new AbortController();
    const timeout = setTimeout(
      async () => {
        setState({ loading: true, error: "" });
        try {
          const matches = await api<Gif[]>(
            `forum/gifs?${new URLSearchParams({ q: query.trim() })}`,
            undefined,
            current.signal,
            account,
          );
          if (!current.signal.aborted) {
            setGifs(matches);
            setState({ loading: false, error: "" });
          }
        } catch (problem) {
          if (!current.signal.aborted)
            setState({ loading: false, error: message(problem) });
        }
      },
      query ? 275 : 0,
    );
    return () => {
      clearTimeout(timeout);
      current.abort();
    };
  }, [account, query]);

  return (
    <Sheet title="Choose a GIF" close={close}>
      <div className={ui.stack}>
        <label>
          Search GIFs
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={100}
          />
        </label>
        {state.error && <Notice error>{state.error}</Notice>}
        {state.loading && (
          <p className={ui.muted} role="status">
            Loading GIFs…
          </p>
        )}
        {!state.loading && !state.error && !gifs.length && (
          <Notice>No matching GIFs.</Notice>
        )}
        <div className={styles.grid}>
          {gifs.map((gif) => (
            <button type="button" key={gif.url} onClick={() => select(gif)}>
              <img
                src={gif.url}
                alt={gif.title}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </button>
          ))}
        </div>
        <small className={ui.muted}>GIFs by KLIPY</small>
      </div>
    </Sheet>
  );
}
