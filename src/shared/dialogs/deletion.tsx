"use client";
import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../ui/primitives.tsx";
import type { DialogContext, DialogDescriptor } from "./types";
export function buildDeletion(
  context: Pick<DialogContext, "busy" | "close" | "m" | "remove">,
): DialogDescriptor {
  const { busy, close, m, remove } = context;
  let title = "";
  let content: ReactNode = null;

  title = m.type === "delete-task" ? "Видалити дедлайн?" : "Видалити пару?";
  content = (
    <>
      <p className="delete-lesson-message">{m.value.message}</p>
      <div className="modal-actions">
        <Button disabled={busy} onClick={close}>
          Скасувати
        </Button>
        <Button
          primary
          disabled={busy}
          onClick={() =>
            remove(m.type === "delete-task" ? "tasks" : "lessons", m.value.lesson, m.value.revision)
          }
        >
          <Trash2 size={16} />
          {busy ? "Видалення…" : "Так, видалити"}
        </Button>
      </div>
    </>
  );

  return { title, content };
}
