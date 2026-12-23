import { useState } from "react";
import type { Entity } from "../../domain/models.ts";
import type { Draft } from "./types.ts";

type Props = {
  slots: Entity[];
  value: Draft;
  onChange: (times: { start: string; end: string }) => void;
};

export function LessonTime({ slots, value, onChange }: Props) {
  const current = slots.find((slot) => slot.start === value.start && slot.end === value.end);
  const [manual, setManual] = useState(!current);
  function selectSlot(slot?: Entity) {
    if (!slot) return;
    setManual(false);
    onChange({ start: slot.start, end: slot.end });
  }
  return (
    <fieldset className="slot-presets">
      <legend>Час заняття</legend>
      <div className="segmented time-mode" aria-label="Спосіб вибору часу">
        <button
          type="button"
          className={!manual ? "active" : ""}
          aria-pressed={!manual}
          onClick={() => selectSlot(current ?? slots[0])}
          disabled={!slots.length}
        >
          Стандартна пара
        </button>
        <button
          type="button"
          className={manual ? "active" : ""}
          aria-pressed={manual}
          onClick={() => setManual(true)}
        >
          Свій час
        </button>
      </div>
      {manual ? (
        <div className="form-grid custom-time-fields">
          <label>
            Початок
            <input
              type="time"
              step="60"
              required
              value={value.start || ""}
              onChange={(e) => onChange({ start: e.target.value, end: value.end })}
            />
          </label>
          <label>
            Завершення
            <input
              type="time"
              step="60"
              required
              value={value.end || ""}
              onChange={(e) => onChange({ start: value.start, end: e.target.value })}
            />
          </label>
        </div>
      ) : (
        <label>
          Стандартний інтервал
          <select
            value={current?.id || slots[0]?.id || ""}
            onChange={(e) => selectSlot(slots.find((slot) => slot.id === e.target.value))}
          >
            {slots.map((slot) => (
              <option key={slot.id} value={slot.id}>
                {slot.name} · {slot.start}–{slot.end}
              </option>
            ))}
          </select>
        </label>
      )}
    </fieldset>
  );
}
