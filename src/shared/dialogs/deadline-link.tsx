"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { hasConflict } from "../forms/form-rules.ts";
import { Button } from "../ui/primitives.tsx";
import type { DialogContext, DialogDescriptor } from "./types";
type Props = Pick<DialogContext, "busy" | "change" | "close" | "d" | "m" | "setModal">;

function DeadlineLinkForm({ busy, change, close, d, m, setModal }: Props) {
  const original = m.value || {};
  const [title, setTitle] = useState(original.title || "");
  const [url, setUrl] = useState(original.url || "");
  const dirty = title !== (original.title || "") || url !== (original.url || "");
  const conflict = hasConflict(original, d.settings.deadlineLinks || []);
  return (
    <form
      className="auth-form"
      data-editor-state={busy ? "saving" : dirty ? "dirty" : undefined}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || conflict) return;
        if (
          await change({
            action: "deadline-link",
            operation: "save",
            value: { title, url, ...(original.id ? { id: original.id } : {}) },
          })
        )
          setModal(null, { saved: true });
      }}
    >
      <label>
        Назва посилання
        <input
          name="title"
          required
          maxLength={120}
          value={title}
          disabled={busy}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Наприклад, Розподілення на групи"
        />
      </label>
      <label>
        Посилання
        <input
          name="url"
          type="url"
          required
          maxLength={2048}
          value={url}
          disabled={busy}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://…"
        />
      </label>
      {conflict && !busy && (
        <p className="form-error" role="alert">
          Посилання змінили або видалили. Скопіюйте свої правки й відкрийте форму знову.
        </p>
      )}
      <div className="modal-actions">
        <Button type="button" disabled={busy} onClick={close}>
          Скасувати
        </Button>
        <Button primary type="submit" disabled={busy || conflict}>
          <Check size={15} />
          {busy ? "Збереження…" : "Зберегти"}
        </Button>
      </div>
    </form>
  );
}

export function buildDeadlineLink(context: Props): DialogDescriptor {
  return {
    title: context.m.value?.id ? "Редагувати посилання" : "Додати посилання",
    content: <DeadlineLinkForm {...context} />,
  };
}
