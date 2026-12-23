import { Video } from "lucide-react";
import type { Entity } from "../../domain/models.ts";
import type { Draft, LessonOptions } from "./types.ts";
import type { previewLesson } from "./form-rules.ts";

export function MeetingPreview({ preview }: { preview: ReturnType<typeof previewLesson> }) {
  return (
    <div className="meeting-preview">
      <Video size={18} />
      <div>
        <strong>{preview.type} · Онлайн</strong>
        {preview.link ? (
          <a href={preview.link} target="_blank" rel="noopener noreferrer">
            {preview.link}
          </a>
        ) : (
          <span>Додайте посилання в предметі або для цієї пари.</span>
        )}
        {preview.accessCode && <small>Код: {preview.accessCode}</small>}
      </div>
    </div>
  );
}

type Props = {
  value: Draft;
  semesters: Entity[];
  options: LessonOptions;
  onChange: (options: LessonOptions) => void;
};

export function LessonSeries({ value, semesters, options, onChange }: Props) {
  const { repeat, repeatUntil, homework, scope } = options;
  function updateHomework(key: keyof typeof homework, text: string) {
    onChange({ ...options, homework: { ...homework, [key]: text } });
  }
  if (value.id) {
    if (!value.seriesId) return null;
    return (
      <label className="form-section">
        Застосувати зміни
        <select value={scope} onChange={(e) => onChange({ ...options, scope: e.target.value })}>
          <option value="single">Лише ця пара</option>
          <option value="series">Ця та наступні пари серії (крім дати)</option>
        </select>
      </label>
    );
  }
  return (
    <div className="form-section">
      <h3>Повторення</h3>
      <div className="form-grid">
        <label>
          Як повторювати
          <select value={repeat} onChange={(e) => onChange({ ...options, repeat: e.target.value })}>
            <option value="none">Не повторювати</option>
            <option value="weekly">Щотижня</option>
            <option value="even">За парними тижнями</option>
            <option value="odd">За непарними тижнями</option>
          </select>
        </label>
        {repeat !== "none" && (
          <label>
            Повторювати до
            <input
              type="date"
              value={repeatUntil}
              onChange={(e) => onChange({ ...options, repeatUntil: e.target.value })}
              required
              min={value.date}
              max={semesters.find((s) => s.id === value.semesterId)?.end}
            />
          </label>
        )}
      </div>
      <h3>
        Завдання до першої пари <span className="muted small">необов’язково</span>
      </h3>
      <label>
        Назва завдання
        <input value={homework.title} onChange={(e) => updateHomework("title", e.target.value)} />
      </label>
      {homework.title && (
        <div className="form-grid">
          <label>
            Дедлайн
            <input
              type="date"
              value={homework.dueDate}
              onChange={(e) => updateHomework("dueDate", e.target.value)}
            />
          </label>
          <label>
            Час здачі
            <input
              type="time"
              value={homework.dueTime}
              onChange={(e) => updateHomework("dueTime", e.target.value)}
            />
          </label>
        </div>
      )}
    </div>
  );
}
