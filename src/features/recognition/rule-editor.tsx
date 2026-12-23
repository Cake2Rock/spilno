import { Check, Trash2 } from "lucide-react";
import type { RefObject } from "react";
import { studentName, type OcrRegion, type OcrRule, type OcrStudent } from "./domain/matching.ts";
import { REVIEW, IGNORE } from "./domain/review.ts";
type EditorProps = {
  editor: RefObject<HTMLElement | null>;
  students: OcrStudent[];
  selected: OcrRegion | undefined;
  editingRule: string;
  text: string;
  decision: string;
  setText: (text: string) => void;
  setDecision: (decision: string) => void;
  applyRegion: (remember: boolean) => Promise<void>;
  working: boolean;
  saving: boolean;
};
export function RuleEditor({
  editor,
  students,
  selected,
  editingRule,
  text,
  decision,
  setText,
  setDecision,
  applyRegion,
  working,
  saving,
}: EditorProps) {
  return (
    <aside className="ocr-editor" ref={editor}>
      <h3>{editingRule ? "Редагування правила" : "Виправлення підпису"}</h3>
      {selected || editingRule ? (
        <>
          <p className="ocr-raw-text">{selected?.text || text}</p>
          {selected && <small>{selected.reason}</small>}
          <label>
            Кому належить підпис
            <select
              aria-label="Рішення для підпису"
              value={decision}
              disabled={working || saving}
              onChange={(e) => setDecision(e.target.value)}
            >
              <option value={REVIEW}>Потрібна перевірка</option>
              <option value={IGNORE}>Ігнорувати — це не ім’я</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {studentName(s)}
                </option>
              ))}
            </select>
          </label>
          {selected?.candidates
            .filter((c) => c.score >= 0.45)
            .map((candidate) => (
              <button
                key={candidate.id}
                className="ocr-candidate"
                disabled={working || saving}
                onClick={() => setDecision(candidate.id)}
              >
                {candidate.name}
                <small>{Math.round(candidate.score * 100)}% схожості</small>
              </button>
            ))}
          {selected &&
            selected.candidates.length > 1 &&
            selected.candidates[0].score - selected.candidates[1].score < 0.1 && (
              <p className="ocr-hint">
                Є кілька схожих кандидаток. Якщо нікнейм спільний, оберіть «Лише ця зона».
              </p>
            )}
          <label>
            Напис для наступних скрінів
            <input
              aria-label="Напис для правила"
              value={text}
              maxLength={120}
              readOnly={!!editingRule}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <p className="ocr-hint">
            Правило застосовується до такого самого напису. Зіставлення не використовує обличчя.
          </p>
          {selected && (
            <button
              className="btn"
              disabled={working || saving}
              onClick={() => void applyRegion(false)}
            >
              Лише ця зона
            </button>
          )}
          <button
            className="btn primary"
            disabled={working || saving || decision === REVIEW || !text.trim()}
            onClick={() => void applyRegion(true)}
          >
            <Check size={16} />
            {saving ? "Збереження…" : "Запам’ятати правило"}
          </button>
        </>
      ) : (
        <p className="ocr-hint">
          Натисніть рамку на скріні. Можна обрати студентку, позначити ігнор або зберегти
          відповідність нікнейма.
        </p>
      )}
    </aside>
  );
}
type SavedRulesProps = {
  rules: OcrRule[];
  students: OcrStudent[];
  busy: boolean;
  onEdit: (rule: OcrRule) => void;
  onForget: (id: string) => Promise<void>;
};
export function SavedRules({ rules, students, busy, onEdit, onForget }: SavedRulesProps) {
  return (
    <details className="ocr-rules">
      <summary>Збережені правила · {rules.length}</summary>
      {!rules.length ? (
        <p>Поки немає правил. Додайте їх натисканням на рамку.</p>
      ) : (
        rules.map((rule) => (
          <div key={rule.id}>
            <span>
              <strong>{rule.text}</strong>
              <small>
                {rule.type === "ignore"
                  ? "Ігнор"
                  : studentName(
                      students.find((s) => s.id === rule.studentId) || {
                        id: "",
                        name: "Архівна студентка",
                      },
                    )}
              </small>
            </span>
            <button className="btn" disabled={busy} onClick={() => onEdit(rule)}>
              Змінити
            </button>
            <button
              className="icon-btn"
              disabled={busy}
              aria-label={"Забути правило " + rule.text}
              onClick={() => void onForget(rule.id)}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))
      )}
    </details>
  );
}
