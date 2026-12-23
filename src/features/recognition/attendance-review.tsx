import { ScanText } from "lucide-react";
import { studentName, type OcrStudent } from "./domain/matching.ts";

type RosterProps = {
  students: OcrStudent[];
  present: ReadonlySet<string>;
  busy: boolean;
  onChange: (id: string, attended: boolean) => void;
};

export function AttendanceRoster({ students, present, busy, onChange }: RosterProps) {
  return (
    <details className="ocr-roster">
      <summary>
        Перевірити список · знайдено {present.size} із {students.length}
      </summary>
      <p className="ocr-hint">Можна вручну додати людину, підпис якої OCR пропустив.</p>
      <div>
        {students.map((s) => (
          <label key={s.id}>
            <input
              type="checkbox"
              checked={present.has(s.id)}
              disabled={busy}
              onChange={(e) => onChange(s.id, e.target.checked)}
            />
            {studentName(s)}
            <small>{present.has(s.id) ? "Є на парі" : "Не знайдено"}</small>
          </label>
        ))}
      </div>
    </details>
  );
}
type FooterProps = {
  presentCount: number;
  reviewCount: number;
  busy: boolean;
  allParticipants: boolean;
  setAllParticipants: (all: boolean) => void;
  cancelled: boolean;
  apply: () => void;
};
export function AttendanceFooter({
  presentCount,
  reviewCount,
  busy,
  allParticipants,
  setAllParticipants,
  cancelled,
  apply,
}: FooterProps) {
  return (
    <footer className="ocr-footer">
      <div>
        <strong>
          Підтверджено: {presentCount} · Перевірити зон: {reviewCount}
        </strong>
        <label>
          <input
            type="checkbox"
            checked={allParticipants}
            disabled={busy}
            onChange={(e) => setAllParticipants(e.target.checked)}
          />
          На скрінах є всі учасники. Іншим поставити «Н».
        </label>
        <small>
          {allParticipants
            ? "Перед перенесенням перевірте всі сторінки учасників."
            : "Буде прибрано «Н» лише для підтверджених. Решта відміток не зміниться."}
        </small>
      </div>
      <button className="btn primary" disabled={busy || !presentCount || cancelled} onClick={apply}>
        <ScanText size={18} />
        Перенести у чернетку
      </button>
    </footer>
  );
}
