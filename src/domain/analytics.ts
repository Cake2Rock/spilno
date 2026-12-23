export const analyticsPages = {
  overview: "Огляд",
  schedule: "Розклад",
  subjects: "Предмети",
  deadlines: "Дедлайни",
  lectures: "Конспект",
  students: "Студенти",
  teachers: "Викладачі",
  attendance: "Відвідуваність",
  classroom: "Google Classroom",
  settings: "Налаштування",
  backups: "Резервні копії",
  slots: "Часові слоти",
  semesters: "Семестри",
};
export type AnalyticsPage = keyof typeof analyticsPages;
export function validAnalyticsEvent(
  value: unknown,
): value is { page: AnalyticsPage; entry: boolean } {
  return (
    !!value &&
    typeof value === "object" &&
    "page" in value &&
    typeof value.page === "string" &&
    Object.hasOwn(analyticsPages, value.page) &&
    "entry" in value &&
    typeof value.entry === "boolean"
  );
}
export function analyticsDateOffset(date: string, offset: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export function summarizeAnalytics(
  rows: { key: string; value: string }[],
  today: string,
  count: number,
) {
  const days = Array.from({ length: count }, (_, i) => ({
    date: analyticsDateOffset(today, i - count + 1),
    views: 0,
    entries: 0,
  }));
  const totals = new Map<AnalyticsPage, number>();
  for (const row of rows) {
    const [, date, page] = row.key.split(":");
    const day = days.find((d) => d.date === date);
    if (!day || !Object.hasOwn(analyticsPages, page)) continue;
    let value;
    try {
      value = JSON.parse(row.value);
    } catch {
      continue;
    }
    const views = Number.isSafeInteger(value.views) && value.views > 0 ? value.views : 0;
    const entries =
      Number.isSafeInteger(value.entries) && value.entries > 0 ? Math.min(value.entries, views) : 0;
    day.views += views;
    day.entries += entries;
    totals.set(page as AnalyticsPage, (totals.get(page as AnalyticsPage) || 0) + views);
  }
  return {
    today,
    days,
    views: days.reduce((n, d) => n + d.views, 0),
    entries: days.reduce((n, d) => n + d.entries, 0),
    pages: [...totals]
      .map(([page, views]) => ({ page, label: analyticsPages[page], views }))
      .sort((a, b) => b.views - a.views),
  };
}
