import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays } from "../../domain/calendar";
import { fmt } from "../../shared/format";
import type { DashboardModel } from "../../shell/model";

const fullDate = { day: "numeric", month: "long", year: "numeric" } as const;

function compactDate(date: string) {
  return fmt(date, { day: "2-digit", month: "2-digit", year: "numeric" });
}

function compactWeek(days: string[]) {
  const [, firstMonth, firstDay] = days[0].split("-");
  const [year, lastMonth, lastDay] = days[6].split("-");
  return firstMonth === lastMonth
    ? firstDay + "–" + compactDate(days[6])
    : `${firstDay}.${firstMonth}–${lastDay}.${lastMonth}.${year.slice(-2)}`;
}

function weekLabel(days: string[]) {
  const first = days[0];
  const last = days[6];
  if (first.slice(0, 7) === last.slice(0, 7)) {
    return Number(first.slice(-2)) + "–" + fmt(last, fullDate);
  }
  const includeYear = first.slice(0, 4) !== last.slice(0, 4);
  const start = fmt(first, {
    day: "numeric",
    month: "short",
    year: includeYear ? "numeric" : undefined,
  });
  return start + " – " + fmt(last, { ...fullDate, month: "short" });
}

export function DateNavigation({
  model,
}: {
  model: Pick<DashboardModel, "view" | "date" | "setDate" | "now" | "weekDays">;
}) {
  const { view, date, setDate, now, weekDays } = model;
  const step = view === "week" ? 7 : 1;
  return (
    <div className="schedule-dates">
      <button aria-label="Попередній період" onClick={() => setDate(addDays(date, -step))}>
        <ChevronLeft size={18} aria-hidden />
      </button>
      <button aria-label="Наступний період" onClick={() => setDate(addDays(date, step))}>
        <ChevronRight size={18} aria-hidden />
      </button>
      <label className="schedule-date">
        <span className="schedule-date-full" aria-live="polite">
          {view === "week" ? weekLabel(weekDays) : fmt(date, fullDate)}
        </span>
        <span className="schedule-date-short" aria-live="polite">
          {view === "week" ? compactWeek(weekDays) : compactDate(date)}
        </span>
        <CalendarDays size={16} aria-hidden />
        <input
          aria-label="Вибрати дату"
          type="date"
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
      </label>
      <button className="schedule-today" onClick={() => setDate(now.date)}>
        Сьогодні
      </button>
    </div>
  );
}
