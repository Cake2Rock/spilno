"use client";
import type { ReactNode } from "react";
import { Entity, Kind, kyivNow, lessonTypes } from "../../domain/index.ts";
import { api } from "../api/client.ts";
import { EntityForm } from "../forms/entity-form.tsx";
import { hasConflict } from "../forms/form-rules.ts";
import { titles } from "../forms/entity-labels.ts";
import { Field } from "../forms/types.ts";
import type { DialogContext, DialogDescriptor } from "./types";
export function buildEntityEditor(
  context: Pick<
    DialogContext,
    | "active"
    | "busy"
    | "change"
    | "close"
    | "d"
    | "date"
    | "m"
    | "payload"
    | "remove"
    | "run"
    | "setModal"
  >,
): DialogDescriptor {
  const { active, busy, change, close, d, date, m, payload, remove, run } = context;
  const finish = () => context.setModal(null, { saved: true });
  let title = "";
  let content: ReactNode = null;

  if (!m.kind) return { title: "Редагування", content: null };
  const kind: Kind = m.kind,
    v = m.value || {};
  title = (v.id ? "Редагувати " : "Додати ") + titles[kind];
  let fields: Field[] = [];
  let defaults: any = { ...v };
  if (kind === "subjects") {
    defaults = { type: "Лекція", color: "#849f87", ...v };
    fields = [
      { name: "name", label: "Назва предмета", required: true, wide: true },
      {
        name: "teacherId",
        label: "Викладач",
        type: "select",
        options: [
          { id: "", name: "Не вказано" },
          ...d.teachers.map(({ id, name }) => ({ id, name: String(name) })),
        ],
      },
      {
        name: "type",
        label: "Тип заняття",
        type: "select",
        options: lessonTypes.map((name) => ({ id: name, name })),
      },
      {
        name: "link",
        label: "Основне посилання на пару",
        type: "url",
        wide: true,
      },
      {
        name: "accessCode",
        label: "Код конференції (за потреби)",
        wide: true,
      },
      {
        name: "description",
        label: "Опис предмета",
        type: "textarea",
        wide: true,
      },
      {
        name: "instruction",
        label: "Постійне завдання / інструкція",
        type: "textarea",
        wide: true,
      },
      {
        name: "classroom",
        label: "Google Classroom / платформа",
        type: "url",
        wide: true,
      },
      {
        name: "materials",
        label: "Посилання на навчальні матеріали",
        type: "url",
        wide: true,
      },
      { name: "color", label: "Колір предмета", type: "color" },
      {
        name: "archived",
        label: "Архівувати предмет",
        type: "checkbox",
        wide: true,
      },
    ];
  }
  if (kind === "teachers")
    fields = [
      { name: "name", label: "ПІБ викладача", required: true, wide: true },
      { name: "email", label: "Електронна пошта", type: "email", wide: true },
      {
        name: "note",
        label: "Кафедра / додаткова інформація",
        type: "textarea",
        wide: true,
      },
    ];
  if (kind === "students") {
    defaults = { joined: kyivNow().date, order: d.students.length + 1, ...v };
    fields = [
      { name: "lastName", label: "Прізвище", required: true },
      { name: "firstName", label: "Ім’я", required: true },
      { name: "middleName", label: "По батькові" },
      { name: "birthday", label: "День народження", type: "birthday", wide: true },
      {
        name: "order",
        label: "Номер у групі",
        type: "number",
        required: true,
      },
      { name: "joined", label: "У групі з", type: "date", required: true },
      { name: "isMonitor", label: "Староста", type: "checkbox", wide: true },
      {
        name: "left",
        label: "Дата вибуття / архівування",
        type: "date",
        hint: "Порожньо — студент навчається.",
      },
    ];
  }
  if (kind === "slots") {
    defaults = { order: d.slots.length + 1, ...v };
    fields = [
      { name: "name", label: "Назва слота", required: true },
      { name: "order", label: "Порядок", type: "number", required: true },
      { name: "start", label: "Початок", type: "time", required: true },
      { name: "end", label: "Завершення", type: "time", required: true },
    ];
  }
  if (kind === "semesters") {
    defaults = { active: false, ...v };
    fields = [
      { name: "name", label: "Назва семестру", required: true, wide: true },
      {
        name: "start",
        label: "Початок семестру",
        type: "date",
        required: true,
      },
      {
        name: "end",
        label: "Завершення семестру",
        type: "date",
        required: true,
      },
      {
        name: "active",
        label: "Поточний семестр",
        type: "checkbox",
        wide: true,
      },
    ];
  }
  if (kind === "lessons") {
    defaults = {
      date,
      semesterId: active?.id || "",
      start: d.slots[0]?.start || "08:30",
      end: d.slots[0]?.end || "09:50",
      status: "scheduled",
      locationMode:
        v.locationMode ||
        (v.room && !/онлайн|online|zoom|meet/i.test(v.room) ? "offline" : "online"),
      ...v,
    };
    fields = [
      {
        name: "subjectId",
        label: "Предмет",
        type: "select",
        required: true,
        wide: true,
        options: [
          { id: "", name: "Оберіть предмет" },
          ...d.subjects
            .filter((s: Entity) => !s.archived || s.id === v.subjectId)
            .map(({ id, name }) => ({ id, name: String(name) })),
        ],
      },
      { name: "date", label: "Дата", type: "date", required: true },
      {
        name: "semesterId",
        label: "Семестр",
        type: "select",
        required: true,
        options: d.semesters.map(({ id, name }) => ({ id, name: String(name) })),
      },
      { name: "start", label: "Початок", type: "time", required: true },
      { name: "end", label: "Завершення", type: "time", required: true },
      {
        name: "type",
        label: "Тип заняття",
        type: "select",
        options: lessonTypes.map((name) => ({ id: name, name })),
      },
      {
        name: "locationMode",
        label: "Формат",
        type: "select",
        options: [
          { id: "online", name: "Онлайн" },
          { id: "offline", name: "Офлайн" },
        ],
      },
      { name: "room", label: "Аудиторія / кабінет", required: true },
      {
        name: "status",
        label: "Статус",
        type: "select",
        options: [
          { id: "scheduled", name: "За розкладом" },
          { id: "cancelled", name: "Скасовано" },
        ],
      },
      {
        name: "teacherId",
        label: "Інший викладач лише для цієї пари",
        type: "select",
        wide: true,
        options: [
          { id: "", name: "Успадкувати з предмета" },
          ...d.teachers.map(({ id, name }) => ({ id, name: String(name) })),
        ],
      },
      {
        name: "link",
        label: "Інше посилання лише для цієї пари",
        type: "url",
        wide: true,
      },
      {
        name: "comment",
        label: "Коментар до заняття",
        type: "textarea",
        wide: true,
      },
    ];
  }
  if (kind === "tasks") {
    title = v.id ? "Редагувати дедлайн" : "Додати дедлайн";
    const lesson = d.lessons.find((l: Entity) => l.id === v.lessonId);
    defaults = {
      lessonId: "",
      dueDate: v.id ? "" : kyivNow().date,
      dueTime: "23:59",
      ...v,
      subjectId: lesson?.subjectId || v.subjectId || "",
      ...(!v.id && lesson ? { dueDate: lesson.date, dueTime: lesson.start } : {}),
    };
    fields = [
      { name: "title", label: "Назва дедлайну", required: true, wide: true },
      { name: "dueDate", label: "Дата дедлайну", type: "date", required: true },
      { name: "dueTime", label: "Час дедлайну (Київ)", type: "time", required: true },
      {
        name: "subjectId",
        label: "Предмет",
        type: "select",
        wide: true,
        options: [
          { id: "", name: "Загальний дедлайн" },
          ...d.subjects.map(({ id, name }) => ({ id, name: String(name) })),
        ],
      },
      {
        name: "lessonId",
        label: "Прив’язка до пари (необов’язково)",
        type: "select",
        wide: true,
        options: [{ id: "", name: "Без прив’язки до пари" }],
      },
      { name: "description", label: "Опис", type: "textarea", wide: true },
      {
        name: "materialUrl",
        label: "Посилання на матеріали",
        type: "url",
        wide: true,
      },
      {
        name: "comment",
        label: "Додатковий коментар",
        type: "textarea",
        wide: true,
      },
    ];
  }
  content = (
    <EntityForm
      key={kind + (v.id || "new")}
      kind={kind}
      fields={fields}
      defaults={defaults}
      data={d}
      busy={busy}
      conflict={hasConflict(v, d[kind])}
      close={close}
      remove={() => remove(kind, v)}
      save={async (b) => {
        if (kind === "tasks") {
          const form = new FormData();
          form.set("value", JSON.stringify(b.value));
          form.set("revision", String(payload.revision));
          form.set("removeFiles", JSON.stringify(b.removeFiles));
          for (const file of b.files) form.append("files", file);
          if (await run(() => api("task-save", undefined, { method: "POST", body: form })))
            finish();
          return;
        }
        if (await change({ action: "save", kind, ...b })) finish();
      }}
    />
  );

  return { title, content };
}
