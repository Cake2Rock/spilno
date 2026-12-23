import { canManage, isOwner } from "../domain/access";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Flag,
  GraduationCap,
  LayoutGrid,
  NotebookPen,
  TableProperties,
  Users,
} from "lucide-react";
import { isSettingsPage, settingsSections } from "../features/settings/settings-navigation.tsx";

export const nav = [
  ["overview", "Огляд", LayoutGrid],
  ["schedule", "Розклад", CalendarDays],
  ["subjects", "Предмети", BookOpen],
  ["deadlines", "Дедлайни", Flag],
  ["lectures", "Конспект", NotebookPen],
  ["attendance", "Відвідуваність", TableProperties],
] as const;

export const adminNav = [
  ["analytics", "Аналітика", BarChart3],
  ["classroom", "Google Classroom", BookOpen],
  ["students", "Студенти", Users],
  ["teachers", "Викладачі", GraduationCap],
  ...settingsSections.map(
    ([key, label, icon]) => [key, key === "settings" ? "Налаштування" : label, icon] as const,
  ),
] as const;

export const dayNames = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];

export function isManagementPage(page: string) {
  return page === "attendance" || adminNav.some(([key]) => key === page);
}

export function canViewPage(page: string, role: string) {
  if (page === "analytics") return isOwner(role);
  if (isManagementPage(page)) return canManage(role);
  return true;
}

export function managementLinks(role: string) {
  return adminNav.filter(
    ([key]) => canViewPage(key, role) && (!isSettingsPage(key) || key === "settings"),
  );
}

export function pageTitle(page: string) {
  if (isSettingsPage(page)) return "Налаштування";
  return [...nav, ...adminNav].find(([key]) => key === page)?.[1] ?? "Огляд";
}
