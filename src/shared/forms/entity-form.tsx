"use client";
import { Check, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../ui/primitives.tsx";
import { DeadlineFiles } from "./deadline-files.tsx";
import { FieldGrid } from "./field-grid.tsx";
import { changeField, isDirty, prepareValue, previewLesson } from "./form-rules.ts";
import { LessonSeries, MeetingPreview } from "./lesson-options.tsx";
import { LessonTime } from "./lesson-time.tsx";
import { TimeLinks, TypeLinks } from "./subject-links.tsx";
import type { Draft, FileChanges, FormProps, LessonOptions } from "./types.ts";

export function EntityForm({
  kind,
  fields,
  defaults,
  data,
  busy,
  conflict,
  close,
  remove,
  save,
}: FormProps) {
  const [initial] = useState(defaults);
  const [value, setValue] = useState(initial);
  const [uploads, setUploads] = useState<FileChanges>({ files: [], removeFiles: [] });
  const [series, setSeries] = useState<LessonOptions>({
    repeat: "none",
    repeatUntil: "",
    scope: "single",
    homework: { title: "", dueDate: "", dueTime: "23:59" },
  });
  const preview = kind === "lessons" ? previewLesson(value, data) : null;
  const dirty = isDirty(initial, value, uploads, series);

  function updateField(name: string, next: string | boolean) {
    setValue((previous) => changeField(kind, previous, name, next, data));
  }

  function patch(changes: Draft) {
    setValue((previous) => ({ ...previous, ...changes }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || conflict) return;
    save({ value: prepareValue(kind, value, data), ...series, ...uploads });
  }

  return (
    <form
      className="entity-form"
      data-editor-state={busy ? "saving" : dirty ? "dirty" : undefined}
      onSubmit={submit}
    >
      {kind === "lessons" && !data.subjects.length && (
        <div className="notice">Спочатку створіть предмет у розділі «Предмети».</div>
      )}
      {kind === "lessons" && <LessonTime slots={data.slots} value={value} onChange={patch} />}
      <FieldGrid
        kind={kind}
        fields={fields}
        data={data}
        initial={initial}
        draft={value}
        lessonType={preview?.type}
        update={updateField}
      />
      {kind === "tasks" && (
        <DeadlineFiles
          attachments={value.attachments ?? []}
          changes={uploads}
          onChange={setUploads}
          busy={busy}
        />
      )}
      {preview && value.subjectId && value.locationMode !== "offline" && (
        <MeetingPreview preview={preview} />
      )}
      {kind === "subjects" && (
        <>
          <TypeLinks
            links={value.typeLinks ?? []}
            defaultLink={value.link ?? ""}
            defaultType={value.type}
            onChange={(typeLinks) => patch({ typeLinks })}
          />
          <TimeLinks links={value.timeLinks ?? []} onChange={(timeLinks) => patch({ timeLinks })} />
        </>
      )}
      {kind === "lessons" && (
        <LessonSeries
          value={value}
          semesters={data.semesters}
          options={series}
          onChange={setSeries}
        />
      )}
      {conflict && !busy && (
        <p className="form-error" role="alert">
          Запис змінили або видалили. Скопіюйте свої правки й відкрийте форму знову.
        </p>
      )}
      <div className="form-footer">
        {value.id && (
          <button
            className="text-btn danger"
            type="button"
            disabled={busy || conflict}
            onClick={remove}
          >
            <Trash2 size={15} />
            Видалити
          </button>
        )}
        <span />
        <Button type="button" disabled={busy} onClick={close}>
          Скасувати
        </Button>
        <Button primary type="submit" disabled={busy || conflict}>
          {busy ? (
            "Збереження…"
          ) : (
            <>
              <Check size={16} />
              Зберегти
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
