export type KyivTime = { date: string; time: string };

export function kyivNow(date = new Date()): KyivTime {
  const p = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return { date: p.slice(0, 10), time: p.slice(11, 16) };
}

export function addDays(d: string, n: number) {
  const x = new Date(d + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

export function monday(d: string) {
  const day = new Date(d + "T12:00:00Z").getUTCDay();
  return addDays(d, -(day === 0 ? 6 : day - 1));
}

export function weekNumber(d: string, start: string) {
  return Math.floor((Date.parse(monday(d)) - Date.parse(monday(start))) / 604800000) + 1;
}

export function datesForSeries(date: string, end: string, repeat: string, semesterStart: string) {
  const dates: string[] = [];
  for (let d = date; d <= end && dates.length < 120; d = addDays(d, 7)) {
    const week = weekNumber(d, semesterStart);
    if (
      repeat === "weekly" ||
      repeat === "none" ||
      (repeat === "even" && week % 2 === 0) ||
      (repeat === "odd" && week % 2 !== 0)
    )
      dates.push(d);
    if (repeat === "none") break;
  }
  return dates;
}
