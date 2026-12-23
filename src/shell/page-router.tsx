import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { isManagementPage } from "./navigation";
import { LockKeyhole } from "lucide-react";
import { DeadlinesPage } from "../features/deadlines/deadlines-page.tsx";
import { OverviewPage } from "../features/overview/overview-page.tsx";
import { SchedulePage } from "../features/schedule/schedule-page.tsx";
import { SubjectsPage } from "../features/subjects/subjects-page.tsx";
import { PlannerOverview } from "../features/overview/planner-overview";
import { Button, Empty } from "../shared/ui/primitives";
import type { DashboardModel } from "./model";

const ManagementPage = lazy(() => import("./management-page"));
const LecturePage = lazy(() => import("../features/lectures/lecture-page"));

type PageProps = { model: DashboardModel };
const pages: Record<string, ComponentType<PageProps>> = {
  schedule: SchedulePage,
  subjects: SubjectsPage,
  deadlines: DeadlinesPage,
};

function AccessNotice({ model }: PageProps) {
  const { page, payload, setModal } = model;
  return (
    <Empty
      icon={LockKeyhole}
      title={page === "analytics" ? "Аналітика доступна власнику" : "Тут керує староста"}
      text={
        page === "attendance"
          ? "Журнал доступний лише старості. Увійдіть у свій обліковий запис."
          : "Увійдіть, щоб змінювати дані групи."
      }
      action={
        <Button
          primary
          onClick={() =>
            setModal({
              type: payload.setupRequired ? "setup" : "login",
            })
          }
        >
          Увійти
        </Button>
      }
    />
  );
}

export function PageRouter({ model, planner }: PageProps & { planner: boolean }) {
  const active = model.page === "lectures";
  const [visited, setVisited] = useState(active);
  useEffect(() => {
    if (active) setVisited(true);
  }, [active]);
  return (
    <>
      {(visited || active) && (
        <div hidden={!active}>
          <Suspense fallback={<p role="status">Завантаження…</p>}>
            <LecturePage active={active} />
          </Suspense>
        </div>
      )}
      {!active && <WorkspacePage model={model} planner={planner} />}
    </>
  );
}

function WorkspacePage({ model, planner }: PageProps & { planner: boolean }) {
  if (model.privatePage) return <AccessNotice model={model} />;
  if (isManagementPage(model.page)) {
    return (
      <Suspense fallback={<p role="status">Завантаження…</p>}>
        <ManagementPage model={model} />
      </Suspense>
    );
  }
  const overview = planner ? PlannerOverview : OverviewPage;
  const Page = pages[model.page] ?? overview;
  return <Page model={model} />;
}
