"use client";
import { useMemo } from "react";
import { canManage } from "../domain/access";
import type { Entity, Kind } from "../domain/models";
import usePageAnalytics from "../features/analytics/use-page-analytics";
import { useJournal } from "../features/attendance/use-journal";
import { selectDeadlines } from "../features/deadlines/deadline-query";
import { selectSchedule } from "../features/schedule/schedule-query";
import { useBackups } from "../features/settings/use-backups";
import { api } from "../shared/api/client";
import { canViewPage } from "./navigation";
import { confirmRemoval } from "./removal";
import { useNavigation } from "./use-navigation";
import useSiteUpdates from "./use-site-updates";
import type { ReadyWorkspace } from "./use-workspace";

export function useDashboardController(workspace: ReadyWorkspace, birthdayStudents: Entity[]) {
  const { payload, now, run, busy, notify } = workspace;
  const journal = useJournal(workspace);
  const navigation = useNavigation(now.date, journal.setJournalLesson);
  const { page, go, setModal } = navigation;
  const isAdmin = canManage(payload.role);
  const backups = useBackups(page === "backups" && isAdmin, notify);
  const data = journal.preview;
  const { date, semester, subject } = navigation;
  const { date: today, time } = now;
  const schedule = useMemo(
    () => selectSchedule(payload.data, { date: today, time }, { date, semester, subject }),
    [payload.data, today, time, date, semester, subject],
  );
  const deadlines = useMemo(
    () => selectDeadlines(payload.data, { date: today, time }),
    [payload.data, today, time],
  );
  usePageAnalytics(page, payload.role);
  const updatePending = useSiteUpdates(
    busy ||
      journal.savingAttendance ||
      journal.pendingAttendance > 0 ||
      !!navigation.modal ||
      !!journal.screenshotLesson ||
      ["settings", "classroom", "backups"].includes(page),
  );

  function edit(kind: Kind, value: Record<string, unknown> = {}) {
    setModal({ type: "form", kind, value });
  }

  function openJournal(lesson: Entity) {
    if (!isAdmin) return;
    setModal(null);
    go("attendance");
    navigation.setSemester(lesson.semesterId);
    navigation.setSubject(lesson.subjectId);
    journal.setJournalLesson(lesson.id);
    navigation.setFrom("");
    navigation.setTo("");
  }

  async function remove(kind: Kind, record: Entity, confirmedRevision?: number) {
    if (busy || journal.savingAttendance) return;
    if (confirmedRevision === undefined) {
      const confirmation = confirmRemoval(kind, record, payload, journal.draft);
      if (confirmation) {
        setModal(confirmation);
        return;
      }
      if (!window.confirm("Видалити запис?")) return;
    }
    const removed = await run(() =>
      api("change", {
        action: "delete",
        kind,
        id: record.id,
        deleteRelated: kind === "lessons",
        revision: confirmedRevision ?? payload.revision,
      }),
    );
    if (!removed) return;
    if (kind === "lessons") journal.forgetLesson(record.id);
    setModal(null, { saved: true });
  }
  return {
    ...workspace,
    ...navigation,
    ...schedule,
    ...deadlines,
    ...backups,
    ...journal,
    data,
    birthdayStudents,
    isAdmin,
    privatePage: !canViewPage(page, payload.role),
    updatePending,
    edit,
    remove,
    openJournal,
  };
}
