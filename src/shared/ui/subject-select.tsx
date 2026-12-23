import type { DashboardModel } from "../../shell/model";
export type SubjectFilter = Pick<
  DashboardModel,
  "data" | "subject" | "setSubject" | "setJournalLesson"
>;

export function SubjectSelect({ model }: { model: SubjectFilter }) {
  const { data, subject, setSubject, setJournalLesson } = model;
  return (
    <select
      aria-label="Предмет"
      value={subject}
      onChange={(e) => {
        setSubject(e.target.value);
        setJournalLesson("");
      }}
    >
      <option value="">Усі предмети</option>
      {data.subjects.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  );
}
