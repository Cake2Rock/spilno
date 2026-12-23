"use client";
import { useEffect, useState } from "react";
import type { summarizeAnalytics } from "../../domain/analytics.ts";
type Report = ReturnType<typeof summarizeAnalytics> & { startedAt: string | null };
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
function isReport(v: unknown): v is Report {
  return (
    record(v) &&
    typeof v.today === "string" &&
    count(v.views) &&
    count(v.entries) &&
    (v.startedAt === null || typeof v.startedAt === "string") &&
    Array.isArray(v.days) &&
    v.days.every(
      (d) => record(d) && typeof d.date === "string" && count(d.views) && count(d.entries),
    ) &&
    Array.isArray(v.pages) &&
    v.pages.every(
      (p) =>
        record(p) && typeof p.page === "string" && typeof p.label === "string" && count(p.views),
    )
  );
}
export default function AnalyticsPanel() {
  const [period, setPeriod] = useState("30"),
    [report, setReport] = useState<Report | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setReport(null);
    fetch("/api/analytics?days=" + period, { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        const v: unknown = await r.json();
        if (!r.ok)
          throw new Error(
            record(v) && typeof v.error === "string" ? v.error : "Не вдалося завантажити",
          );
        if (!isReport(v)) throw new Error("Некоректна відповідь статистики");
        return v;
      })
      .then(setReport)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [period]);
  const max = Math.max(1, ...(report?.days.map((d) => d.views) || []));
  return (
    <div className="analytics-panel">
      <div className="analytics-toolbar">
        <p>Відвідування за київським часом</p>
        <select
          aria-label="Період аналітики"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          <option value="7">7 днів</option>
          <option value="30">30 днів</option>
          <option value="90">90 днів</option>
        </select>
      </div>
      {error ? (
        <div className="notice error" role="alert">
          {error}
        </div>
      ) : !report ? (
        <div className="notice" role="status">
          Завантаження аналітики…
        </div>
      ) : (
        <>
          <dl className="analytics-summary">
            {[
              ["Відкриття сайту", report.entries],
              ["Перегляди розділів", report.views],
              ["Переглядів сьогодні", report.days.at(-1)?.views || 0],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="analytics-columns">
            <section className="analytics-chart">
              <h2>Активність за днями</h2>
              {report.views > 0 ? (
                <div
                  className="analytics-bars"
                  role="img"
                  aria-label={`Переглядів за обраний період: ${report.views}`}
                >
                  {report.days.map((d) => (
                    <div
                      key={d.date}
                      title={`${d.date}: ${d.views} переглядів, ${d.entries} відкриттів`}
                    >
                      <i
                        style={{ height: `${d.views ? Math.max(3, (d.views / max) * 100) : 0}%` }}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="analytics-empty">За цей період переглядів немає.</p>
              )}
              <div className="analytics-chart-dates">
                <span>{report.days[0]?.date}</span>
                <span>{report.today}</span>
              </div>
              <details>
                <summary>Дані за днями</summary>
                <table>
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Відкриття</th>
                      <th>Перегляди</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.days.map((d) => (
                      <tr key={d.date}>
                        <td>{d.date}</td>
                        <td>{d.entries}</td>
                        <td>{d.views}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </section>
            <section className="analytics-pages">
              <h2>Популярні розділи</h2>
              {!report.pages.length ? (
                <p>Переглядів ще немає.</p>
              ) : (
                report.pages.map((p) => (
                  <div key={p.page}>
                    <span>{p.label}</span>
                    <meter
                      min={0}
                      max={Math.max(1, report.views)}
                      value={p.views}
                      aria-label={p.label}
                    />
                    <strong>{p.views}</strong>
                  </div>
                ))
              )}
            </section>
          </div>
          <details className="analytics-note">
            <summary>Як рахуємо відвідування</summary>
            <p>
              Кожне завантаження сайту гостем рахується як відкриття. Власника й старосту не
              враховуємо.{" "}
              {report.startedAt
                ? `Початок збору: ${report.startedAt}.`
                : "Статистика почне збиратися після першого відвідування."}{" "}
              Дані зберігаються 90 днів. Імена, IP-адреси й вміст форм у статистику не записуються.
            </p>
          </details>
        </>
      )}
    </div>
  );
}
