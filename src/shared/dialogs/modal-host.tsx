"use client";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { buildAuthentication } from "./authentication";
import { buildDeadlineLink } from "./deadline-link";
import { buildDeletion } from "./deletion";
import { buildEntityEditor } from "./entity-editor";
import { buildLessonDetails } from "./lesson-details";
import { WorkspaceSearch } from "./search";
import { buildSubjectDetails } from "./subject-details";
import { buildTaskDetails } from "./task-details";
import type { DialogProps } from "./types";
import { useDialogController } from "./use-dialog-controller";
export default function ModalView(props: DialogProps) {
  const context = useDialogController(props);
  const { close, isAdmin, m } = context;
  let title = "";
  let content: ReactNode = null;
  if (["login", "setup", "owner-setup"].includes(m.type))
    ({ title, content } = buildAuthentication(context));
  if (["delete-lesson", "delete-task"].includes(m.type) && isAdmin)
    ({ title, content } = buildDeletion(context));
  if (m.type === "deadline-link") ({ title, content } = buildDeadlineLink(context));
  if (m.type === "form") ({ title, content } = buildEntityEditor(context));
  if (m.type === "lesson") ({ title, content } = buildLessonDetails(context));
  if (m.type === "subject") ({ title, content } = buildSubjectDetails(context));
  if (m.type === "task") ({ title, content } = buildTaskDetails(context));
  if (m.type === "search") {
    title = "Знайти у просторі";
    content = <WorkspaceSearch d={context.d} tasks={context.tasks} setModal={context.setModal} />;
  }
  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className={"modal " + (m.type === "form" ? "wide-modal" : "")}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <header className="modal-header">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-btn" aria-label="Закрити" onClick={close}>
            <X size={20} />
          </button>
        </header>
        <div className="modal-body">{content}</div>
      </section>
    </div>
  );
}
