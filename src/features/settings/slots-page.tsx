"use client";
import { Pencil } from "lucide-react";
import { minutes } from "../../shared/format.ts";
import type { DashboardModel } from "../../shell/model";
type Props = { model: Pick<DashboardModel, "data" | "edit"> };
export function SlotsPage({ model }: Props) {
  const { data, edit } = model;
  return (
    <div className="settings-list">
      {[...data.slots]
        .sort((a, b) => Number(a.order) - Number(b.order))
        .map((s) => (
          <div className="setting-entry slot-row" key={s.id}>
            <span className="muted">{s.order}</span>
            <div>
              <h2>{s.name}</h2>
              <p>
                {s.start} — {s.end}
              </p>
            </div>
            <span className="muted">{minutes(s.end) - minutes(s.start)} хв</span>
            <button
              className="icon-btn"
              aria-label={`Редагувати слот ${s.name}`}
              onClick={() => edit("slots", s)}
            >
              <Pencil size={16} />
            </button>
          </div>
        ))}
      <div className="slot-note">Зміни часу діятимуть лише для нових пар.</div>
    </div>
  );
}
