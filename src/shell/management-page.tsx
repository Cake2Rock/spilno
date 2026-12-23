import type { ComponentType } from "react";
import AnalyticsPanel from "../features/analytics/analytics-panel.tsx";
import { AttendancePage } from "../features/attendance/attendance-page.tsx";
import ClassroomPanel from "../features/classroom/classroom-panel.tsx";
import { StudentsPage } from "../features/members/students-page.tsx";
import { BackupsPage } from "../features/settings/backups-page.tsx";
import { SemestersPage } from "../features/settings/semesters-page.tsx";
import { SettingsPage } from "../features/settings/settings-page.tsx";
import { SlotsPage } from "../features/settings/slots-page.tsx";
import { TeachersPage } from "../features/teachers/teachers-page.tsx";
import type { DashboardModel } from "./model";

type PageProps = { model: DashboardModel };
const pages: Record<string, ComponentType<PageProps>> = {
  attendance: AttendancePage,
  students: StudentsPage,
  teachers: TeachersPage,
  slots: SlotsPage,
  semesters: SemestersPage,
  backups: BackupsPage,
  settings: SettingsPage,
  analytics: AnalyticsPanel,
  classroom: ({ model }) => (
    <ClassroomPanel subjects={model.data.subjects} refresh={model.refresh} />
  ),
};

export default function ManagementPage({ model }: PageProps) {
  const Page = pages[model.page];
  return <Page model={model} />;
}
