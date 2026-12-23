import { AlertCircle, CheckCircle2, RotateCcw, X } from "lucide-react";
import { Button } from "../shared/ui/primitives";
import { lazy, Suspense } from "react";
import type { DashboardModel } from "./model";

const ModalView = lazy(() => import("../shared/dialogs/modal-host"));

type Props = { model: DashboardModel };

export function UpdateNotice({ model: { updatePending } }: Props) {
  if (!updatePending) return null;
  return (
    <div className="notice update-notice" role="status">
      <RotateCcw size={16} />Є оновлення. Застосуємо після завершення роботи.
    </div>
  );
}

export function LoadError({ model: { error, refresh } }: Props) {
  if (!error) return null;
  return (
    <div className="notice error">
      <AlertCircle size={18} />
      {error}
      <button onClick={refresh}>Повторити</button>
    </div>
  );
}

export function PendingMarks({ model }: Props) {
  const { isAdmin, page, pendingAttendance, go, savingAttendance, saveAttendance } = model;
  if (!isAdmin || page === "attendance" || !pendingAttendance) return null;
  return (
    <div className="attendance-savebar">
      <Button onClick={() => go("attendance")}>
        Журнал: {pendingAttendance} незбережених відміток
      </Button>
      <Button primary disabled={savingAttendance} onClick={saveAttendance}>
        {savingAttendance ? "Збереження…" : "Зберегти"}
      </Button>
    </div>
  );
}

export function DashboardDialogs({ model }: Props) {
  const {
    toast,
    notify,
    modal,
    setModal,
    data,
    isAdmin,
    busy,
    payload,
    edit,
    remove,
    change,
    run,
    tasks,
    taskStatus,
    date,
    selectedSemester,
    active,
    openJournal,
  } = model;
  return (
    <>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {toast}
          <button aria-label="Закрити повідомлення" onClick={() => notify("")}>
            <X size={14} />
          </button>
        </div>
      )}
      {modal && (
        <Suspense
          fallback={
            <div className="toast" role="status">
              Завантаження…
            </div>
          }
        >
          <ModalView
            modal={modal}
            close={() => setModal(null)}
            data={data}
            isAdmin={isAdmin}
            busy={busy}
            payload={payload}
            setModal={setModal}
            edit={edit}
            remove={remove}
            change={change}
            run={run}
            tasks={tasks}
            taskStatus={taskStatus}
            date={date}
            active={selectedSemester || active}
            journal={openJournal}
          />
        </Suspense>
      )}
    </>
  );
}
