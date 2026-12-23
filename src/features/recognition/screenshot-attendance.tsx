"use client";
import { useState, useEffect, useMemo } from "react";
import type { AttendanceEdit } from "../../domain/attendance.ts";
import { eligible, type Data, type Entity } from "../../domain/index.ts";
import { attendanceFromScreenshots, type OcrRule } from "./domain/matching.ts";
import { nextUncertain, reviewSummary } from "./domain/review.ts";
import { useScreenshotScan } from "./browser/use-screenshot-scan.ts";
import { useCaptionReview, type RuleActions } from "./use-caption-review.ts";
import { ReviewDialog } from "./review-dialog.tsx";
import { ScanControls } from "./scan-controls.tsx";
import { ScreenshotWorkspace } from "./screenshot-workspace.tsx";
import { RuleEditor, SavedRules } from "./rule-editor.tsx";
import { AttendanceRoster, AttendanceFooter } from "./attendance-review.tsx";

type Props = RuleActions & {
  data: Data;
  lesson: Entity;
  onClose: () => void;
  onApply: (edits: AttendanceEdit[]) => void;
};
export default function ScreenshotAttendance({
  data,
  lesson,
  onClose,
  onApply,
  saveRule,
  deleteRule,
}: Props) {
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [rules, setRules] = useState<OcrRule[]>(data.settings.ocrRules || []);
  useEffect(() => setRules(data.settings.ocrRules || []), [data.settings.ocrRules]);
  const [allParticipants, setAllParticipants] = useState(false),
    [manualPresence, setManualPresence] = useState<Record<string, boolean>>({});

  const students = useMemo(
    () =>
      data.students
        .filter((s) => eligible(s, lesson))
        .sort((a, b) => Number(a.order) - Number(b.order)),
    [data.students, lesson],
  );

  const scanner = useScreenshotScan({ students, rules, setStatus, setError });
  const review = useCaptionReview({
    scanner,
    students,
    rules,
    setRules,
    setStatus,
    setError,
    saveRule,
    deleteRule,
  });
  const { present, uncertain } = useMemo(
    () => reviewSummary(review.analyzed, manualPresence),
    [review.analyzed, manualPresence],
  );
  const busy = scanner.working || review.saving;
  function reviewNext() {
    const next = nextUncertain(uncertain, review.selectedId);
    if (next) review.selectRegion(next.region, next.photoId);
  }
  const apply = () => {
    const decisions = Array.from(present, (id) => ({ state: "matched" as const, studentId: id }));
    onApply(attendanceFromScreenshots(lesson.id, students, decisions, allParticipants));
    onClose();
  };
  const subject = data.subjects.find((s) => s.id === lesson.subjectId);

  return (
    <ReviewDialog
      lesson={lesson}
      subject={subject}
      onClose={onClose}
      hasWork={scanner.working || scanner.photos.length > 0}
      footer={
        <AttendanceFooter
          presentCount={present.size}
          reviewCount={uncertain.length}
          busy={busy}
          allParticipants={allParticipants}
          setAllParticipants={setAllParticipants}
          cancelled={lesson.status === "cancelled"}
          apply={apply}
        />
      }
    >
      <ScanControls scanner={scanner} saving={review.saving} status={status} error={error} />
      <ScreenshotWorkspace
        visible={review.visible}
        analyzed={review.analyzed}
        photo={review.photo}
        selectedId={review.selectedId}
        busy={busy}
        selectPhoto={review.selectPhoto}
        removePhoto={review.removePhoto}
        selectRegion={review.selectRegion}
        reviewCount={uncertain.length}
        onNext={reviewNext}
      >
        <RuleEditor {...review.editorProps} />
      </ScreenshotWorkspace>
      {review.visible && (
        <AttendanceRoster
          students={students}
          present={present}
          busy={busy}
          onChange={(id, attended) =>
            setManualPresence((previous) => ({ ...previous, [id]: attended }))
          }
        />
      )}
      <SavedRules
        rules={rules}
        students={data.students}
        busy={busy}
        onEdit={review.editRule}
        onForget={review.forget}
      />
    </ReviewDialog>
  );
}
