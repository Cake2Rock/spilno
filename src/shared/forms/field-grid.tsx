import { useMemo } from "react";
import { BirthdayField } from "../../features/birthdays/birthday-celebration.tsx";
import type { Kind } from "../../domain/models.ts";
import { lessonChoices, taskDateRequired } from "./form-rules.ts";
import type { Draft, Field, FormProps } from "./types.ts";

function showField(kind: Kind, name: string, draft: Draft) {
  if (kind === "tasks" && name === "dueTime") return Boolean(draft.dueDate);
  if (kind !== "lessons") return true;
  if (name === "start" || name === "end") return false;
  if (name === "room") return draft.locationMode === "offline";
  if (name === "link") return draft.locationMode !== "offline";
  return true;
}

type ControlProps = {
  field: Field;
  value: string | number | boolean | undefined;
  onChange: (value: string | boolean) => void;
};

function Control({ field, value, onChange }: ControlProps) {
  const text = String(value ?? "");
  if (field.type === "birthday") return <BirthdayField value={text} onChange={onChange} />;
  if (field.type === "checkbox")
    return (
      <label className={field.wide ? "span-two checkbox-label" : "checkbox-label"}>
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
        {field.label}
        {field.hint && <small>{field.hint}</small>}
      </label>
    );
  return (
    <label className={field.wide ? "span-two" : ""}>
      {field.label}
      {field.required && <span className="required">*</span>}
      {field.type === "textarea" ? (
        <textarea
          rows={3}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          maxLength={6000}
        />
      ) : field.type === "select" ? (
        <select value={text} required={field.required} onChange={(e) => onChange(e.target.value)}>
          {field.options?.map((option) => (
            <option value={option.id} key={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={field.type || "text"}
          value={text}
          required={field.required}
          min={field.type === "number" ? 1 : undefined}
          maxLength={field.type === "text" || !field.type ? 250 : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {field.hint && <small>{field.hint}</small>}
    </label>
  );
}

type Props = Pick<FormProps, "kind" | "fields" | "data"> & {
  initial: Draft;
  draft: Draft;
  lessonType?: string;
  update: (name: string, value: string | boolean) => void;
};

export function FieldGrid({ kind, fields, data, initial, draft, lessonType, update }: Props) {
  const choices = useMemo(
    () => (kind === "tasks" ? lessonChoices(data, draft.subjectId) : undefined),
    [kind, data, draft.subjectId],
  );
  return (
    <div className="form-grid">
      {fields
        .filter((field) => showField(kind, field.name, draft))
        .map((field) => {
          if (choices && field.name === "lessonId") field = { ...field, options: choices };
          if (kind === "tasks" && field.name === "dueDate")
            field = { ...field, required: taskDateRequired(initial, draft) };
          if (kind === "subjects" && field.name === "link" && draft.typeLinks?.length)
            field = { ...field, label: "Посилання для інших типів занять" };
          const value =
            kind === "lessons" && field.name === "type"
              ? lessonType || "Заняття"
              : draft[field.name];
          return (
            <Control
              key={field.name}
              field={field}
              value={value}
              onChange={(next) => update(field.name, next)}
            />
          );
        })}
    </div>
  );
}
