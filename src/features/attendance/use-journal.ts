import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { canManage } from "../../domain/access";
import {
  applyAttendanceDraft,
  indexAbsences,
  stageAttendance,
  type AttendanceDraft,
  type AttendanceEdit,
} from "../../domain/attendance";
import { api } from "../../shared/api/client";
import { errorMessage, responseStatus } from "../../shared/api/workspace";
import type { ReadyWorkspace } from "../../shell/use-workspace";

export function useJournal({ payload, refresh, notify, acceptChanges }: ReadyWorkspace) {
  const [draft, setDraft] = useState<AttendanceDraft>({});
  const [savingAttendance, setSaving] = useState(false);
  const [attendanceError, setError] = useState("");
  const [journalLesson, setJournalLesson] = useState("");
  const [screenshotLesson, setScreenshotLesson] = useState("");
  const pendingAttendance = Object.keys(draft).length;
  const { data, revision, role } = payload;
  const editable = canManage(role);
  const saved = useMemo(() => indexAbsences(data.attendance), [data.attendance]);

  function discardDraft() {
    setDraft({});
    setError("");
  }

  useEffect(() => {
    if (editable) return;
    discardDraft();
    setJournalLesson("");
    setScreenshotLesson("");
  }, [editable]);

  useEffect(() => {
    if (!pendingAttendance) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pendingAttendance]);

  function stageMarks(edits: AttendanceEdit[]) {
    if (!editable || savingAttendance) return;
    setDraft((current) => stageAttendance(current, saved, edits));
    setError("");
  }

  function forgetLesson(id: string) {
    setDraft((current) =>
      Object.fromEntries(Object.entries(current).filter(([, mark]) => mark.lessonId !== id)),
    );
    if (journalLesson === id) setJournalLesson("");
  }

  async function refreshIfStale(error: unknown) {
    const status = responseStatus(error);
    if (status === 401 || status === 409) await refresh();
  }

  async function saveAttendance() {
    if (!editable || savingAttendance || !pendingAttendance) return;
    setSaving(true);
    setError("");
    try {
      const result = await api(
        "change",
        { action: "attendance-batch", entries: Object.values(draft), revision },
        { signal: AbortSignal.timeout(20_000) },
      );
      acceptChanges(result);
      discardDraft();
      notify("Відмітки збережено");
    } catch (error) {
      setError(
        responseStatus(error)
          ? errorMessage(error)
          : "Не вдалося зберегти. Перевірте з’єднання й спробуйте ще раз.",
      );
      await refreshIfStale(error);
    } finally {
      setSaving(false);
    }
  }

  async function changeOcrRule(command: Record<string, unknown>) {
    try {
      await api("change", { action: "ocr-rule", ...command, revision });
      const current = await refresh();
      if (!current) throw new Error("Правило збережено. Оновіть сторінку для синхронізації.");
      return current.data.settings.ocrRules || [];
    } catch (error) {
      await refreshIfStale(error);
      throw error;
    }
  }

  function exportSavedAttendance(event: MouseEvent<HTMLAnchorElement>) {
    if (!pendingAttendance) return;
    event.preventDefault();
    notify("Спочатку збережіть відмітки журналу");
  }
  const preview = useMemo(
    () =>
      editable && pendingAttendance
        ? { ...data, attendance: applyAttendanceDraft(data.attendance, draft) }
        : data,
    [data, draft, editable, pendingAttendance],
  );
  return {
    draft,
    preview,
    forgetLesson,
    discardDraft,
    attendanceError,
    savingAttendance,
    pendingAttendance,
    journalLesson,
    setJournalLesson,
    screenshotLesson,
    setScreenshotLesson,
    stageMarks,
    saveAttendance,
    changeOcrRule,
    exportSavedAttendance,
  };
}
