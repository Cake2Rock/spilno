import { useCallback, useEffect, useRef, useState } from "react";
import { kyivNow } from "../domain/calendar";
import { api } from "../shared/api/client";
import {
  errorMessage,
  fetchWorkspace,
  mergeSnapshot,
  responseStatus,
  type Snapshot,
  type WorkspaceSnapshot,
} from "../shared/api/workspace";

const refreshIntervalMs = 30_000;
export type ReadyWorkspace = ReturnType<typeof useWorkspace> & { payload: WorkspaceSnapshot };

export function useWorkspace() {
  const [payload, setPayload] = useState<WorkspaceSnapshot | null>(null);
  const [now, setNow] = useState(() => kyivNow());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeRequest = useRef<symbol | null>(null);
  const previous = useRef<WorkspaceSnapshot | null>(null);
  useEffect(() => {
    previous.current = payload;
  }, [payload]);

  const load = useCallback(async (known?: WorkspaceSnapshot) => {
    // Manual refreshes after sign-in or edits take priority over background polls.
    const request = Symbol();
    activeRequest.current = request;
    try {
      const snapshot = await fetchWorkspace(known);
      if (request !== activeRequest.current) return;
      setPayload((current) => mergeSnapshot(current, snapshot));
      setError("");
      return snapshot;
    } catch (error) {
      if (request === activeRequest.current) setError(errorMessage(error));
    } finally {
      if (request === activeRequest.current) activeRequest.current = null;
    }
  }, []);

  const refresh = useCallback(() => load(), [load]);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      setNow(kyivNow());
      if (document.visibilityState === "visible" && !activeRequest.current)
        void load(previous.current ?? undefined);
    }, refreshIntervalMs);
    return () => window.clearInterval(timer);
  }, [load, refresh]);

  function acceptChanges(snapshot: Snapshot) {
    setError("");
    setPayload((current) => {
      if (!current || current.role !== payload?.role || current.revision > snapshot.revision)
        return current;
      return { ...current, data: snapshot.data, revision: snapshot.revision };
    });
  }

  async function run(action: () => Promise<unknown>, message = "Збережено") {
    setBusy(true);
    try {
      await action();
      await refresh();
      setToast(message);
      return true;
    } catch (error) {
      setToast(errorMessage(error));
      if (responseStatus(error) === 409) await refresh();
      return false;
    } finally {
      setBusy(false);
    }
  }

  function change(command: Record<string, unknown>) {
    return run(() => api("change", { ...command, revision: payload?.revision }));
  }
  return {
    payload,
    now,
    error,
    refresh,
    busy,
    setBusy,
    toast,
    notify: setToast,
    acceptChanges,
    run,
    change,
  };
}
