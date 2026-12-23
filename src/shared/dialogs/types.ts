import type { ReactNode } from "react";
import type { Data } from "../../domain/models";
import type { DashboardModel } from "../../shell/model";
import type { Modal } from "../forms/types";
import type { useDialogController } from "./use-dialog-controller";
export type DialogProps = Pick<
  DashboardModel,
  | "isAdmin"
  | "busy"
  | "payload"
  | "setModal"
  | "edit"
  | "remove"
  | "change"
  | "run"
  | "tasks"
  | "taskStatus"
  | "date"
  | "active"
> & { modal: Modal; close: () => void; data: Data; journal: DashboardModel["openJournal"] };
export type DialogContext = ReturnType<typeof useDialogController>;
export type DialogDescriptor = { title: string; content: ReactNode };
