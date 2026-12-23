"use client";
import { ChevronRight, Trash2 } from "lucide-react";
import { isOwner } from "../../domain/access.ts";
import { api } from "../../shared/api/client.ts";
import { Button } from "../../shared/ui/primitives.tsx";
import type { DashboardModel } from "../../shell/model";
type Props = { model: Pick<DashboardModel, "busy" | "change" | "data" | "go" | "payload" | "run"> };
export function SettingsPage({ model }: Props) {
  const { busy, change, data, go, payload, run } = model;
  return (
    <div className="preferences">
      <section className="preference-row">
        <div>
          <h2>Група</h2>
          <p>Часовий пояс · Europe/Kyiv</p>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const v = Object.fromEntries(new FormData(e.currentTarget));
            await change({ action: "settings", value: v });
          }}
        >
          <label>
            Назва групи
            <input name="group" defaultValue={data.settings.group} required maxLength={40} />
          </label>
          <label>
            Факультет
            <input name="faculty" defaultValue={data.settings.faculty} required maxLength={120} />
          </label>

          <Button primary disabled={busy} type="submit">
            Зберегти зміни
          </Button>
        </form>
      </section>
      <section className="preference-row">
        <div>
          <h2>{isOwner(payload?.role) ? "Пароль власника" : "Пароль старости"}</h2>
          <p>Щонайменше 12 символів.</p>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.currentTarget;
            if (
              await run(
                () => api("password", Object.fromEntries(new FormData(f))),
                "Пароль змінено",
              )
            )
              f.reset();
          }}
        >
          <label>
            Поточний пароль
            <input name="current" type="password" autoComplete="current-password" required />
          </label>
          <label>
            Новий пароль
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={256}
              required
            />
          </label>
          <Button disabled={busy} type="submit">
            Змінити пароль
          </Button>
        </form>
      </section>
      <section className="preference-row">
        <h2>Резервні копії</h2>
        <div>
          <strong>{payload.backupSchedule || "Автоматичне копіювання не підключено"}</strong>
          <p>
            {payload.backupSchedule
              ? "У хмарі зберігаються 30 останніх щоденних копій та Excel-журнали."
              : "Копії можна створювати вручну."}
          </p>
          <button type="button" className="preferences-link" onClick={() => go("backups")}>
            Керувати копіями <ChevronRight size={16} />
          </button>
        </div>
      </section>
      {data.settings.demo && (
        <section className="preference-row demo-reset">
          <h2>Демонстраційні дані</h2>
          <div>
            <p>
              Після створення захисної копії видалимо приклади предметів, викладачів, пар і завдань.
              Семестр і час пар залишаться.
            </p>
            <Button
              disabled={busy}
              onClick={async () => {
                if (
                  window.confirm(
                    "Видалити демонстраційні навчальні дані й почати з порожньої групи?",
                  )
                )
                  await change({ action: "clear-demo" });
              }}
            >
              <Trash2 size={15} />
              Прибрати демонстраційні дані
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
