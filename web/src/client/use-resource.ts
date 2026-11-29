import { useEffect, useState } from "react";
import { api, message } from "./api";
import { useApp } from "./app-state";

export function useResource<T>(path: string) {
  const { profile } = useApp();
  const account = profile?.id;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    path: string;
    account?: string;
    data?: T;
    error?: string;
  }>();
  useEffect(() => {
    const abort = new AbortController();
    void api<T>(path, undefined, abort.signal, account).then(
      (data) => {
        if (!abort.signal.aborted) setResult({ path, account, data });
      },
      (error: unknown) => {
        if (!abort.signal.aborted)
          setResult({ path, account, error: message(error) });
      },
    );
    return () => abort.abort();
  }, [path, attempt, account]);
  const current =
    result?.path === path && result.account === account ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: !current,
    retry: () => {
      setResult(undefined);
      setAttempt((previous) => previous + 1);
    },
  };
}
