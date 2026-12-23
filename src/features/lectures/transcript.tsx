import { useEffect, useMemo, useState } from "react";
import { Download, Pencil } from "lucide-react";
import { Button } from "../../shared/ui/primitives";
import { clock, download, subtitles, type Lecture } from "./files";
import { extractNotes, type Cue, type Mode } from "./notes";
import { extractMoments, type Moment } from "./moments";
import { MomentList } from "./moment-list";
import type { useRecording } from "./use-recording";

const labels = { moments: "Важливі моменти", cues: "Текст", slides: "Слайди", notes: "Тези" };
const modes = { adaptive: "Адаптивний відбір", fixed: "Фіксована вага", speech: "Лише мовлення" };
type Section = keyof typeof labels;
type Props = {
  recording: ReturnType<typeof useRecording>;
  time: number;
  seek?: (t: number, stopAt?: number) => void;
};
type Note = ReturnType<typeof extractNotes>[number];
type Row = Cue & Partial<Note>;
const pageSize = 60;

function playbackTime(row: Row) {
  return row.spokenAt ?? row.start;
}

function noteLabel(row: Row) {
  if (row.kind === "assignment") return "Завдання";
  if (row.kind === "definition") return "Пояснення";
  return row.source === "slide" ? "Слайд" : "";
}

function textLine(row: Row) {
  const label = noteLabel(row);
  const slide = row.spokenAt !== undefined ? " (слайд " + clock(row.start) + ")" : "";
  return (
    "[" + clock(playbackTime(row)) + "]" + slide + " " + (label ? label + " · " : "") + row.text
  );
}

function TimeLinks({ row, seek }: { row: Row; seek: Props["seek"] }) {
  function link(at: number, slide = false) {
    const stamp = clock(at);
    const title = slide
      ? "Початок слайда"
      : row.spokenAt !== undefined
        ? "Пояснення в записі"
        : "Перейти до";
    const label = slide ? "Слайд " + stamp : stamp;
    return seek ? (
      <button
        className="lecture-stamp"
        onClick={() => seek(at)}
        aria-label={title + " " + stamp}
        title={title + " " + stamp}
      >
        {label}
      </button>
    ) : (
      <time>{label}</time>
    );
  }
  const at = playbackTime(row);
  return (
    <div className="lecture-times">
      {link(at)}
      {clock(at) !== clock(row.start) && link(row.start, true)}
    </div>
  );
}

function Editor({
  row,
  preview,
  save,
  cancel,
}: {
  row: Row;
  preview?: Props["seek"];
  save: (value: string) => void;
  cancel: () => void;
}) {
  const [draft, setDraft] = useState(row.text);
  return (
    <form
      className="lecture-edit"
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.trim()) save(draft.trim());
      }}
    >
      <textarea
        autoFocus
        aria-label="Текст фрагмента"
        value={draft}
        rows={Math.min(12, 3 + Math.floor(draft.length / 55))}
        onKeyDown={(e) => {
          if (e.key === "Escape") cancel();
        }}
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="lecture-controls">
        <Button primary disabled={!draft.trim()}>
          Зберегти
        </Button>
        <Button type="button" onClick={cancel}>
          Скасувати
        </Button>
        {preview && (
          <button type="button" onClick={() => preview(Math.max(0, row.start - 0.25), row.end)}>
            Прослухати фрагмент
          </button>
        )}
      </div>
    </form>
  );
}

function Export({
  recording,
  notes,
  moments,
  locked,
}: {
  recording: Props["recording"];
  notes: Row[];
  moments?: Moment[];
  locked: boolean;
}) {
  const [format, choose] = useState(moments?.length ? "moments" : "json");
  const { name, lecture, job } = recording;
  const captioned = lecture.cues.length > 0;
  const files: Record<string, string> = {
    ...(moments?.length ? { moments: "Таймкоди · TXT" } : {}),
    json: "Проєкт · JSON",
    txt: "Текст · TXT",
    srt: "Субтитри · SRT",
    notes: "Тези · TXT",
    slides: "Слайди · TXT",
  };
  const allowed = Object.keys(files).filter(
    (key) =>
      key === "json" ||
      key === "moments" ||
      (key === "notes" ? notes.length : key === "slides" ? lecture.slides.length : captioned),
  );
  const selected = allowed.includes(format) ? format : "json";
  function save() {
    if (selected === "moments" && moments) {
      download(
        name + " - Таймкоди.txt",
        moments.map((m) => clock(m.start) + "  " + m.title).join("\n"),
      );
    } else if (selected === "json") {
      download(name + ".lecture.json", JSON.stringify(lecture, null, 2));
      if (!job) recording.saved();
    } else if (selected === "srt") {
      download(name + ".srt", subtitles(lecture.cues));
    } else {
      const rows =
        selected === "notes" ? notes : selected === "slides" ? lecture.slides : lecture.cues;
      download(
        name + " - " + files[selected].split(" ·")[0] + ".txt",
        rows.map(textLine).join("\n\n"),
      );
    }
  }
  return (
    <div className="lecture-controls lecture-export">
      <select
        aria-label="Формат збереження"
        value={selected}
        onChange={(e) => choose(e.target.value)}
      >
        {allowed.map((key) => (
          <option key={key} value={key}>
            {files[key]}
          </option>
        ))}
      </select>
      <Button primary disabled={locked} onClick={save}>
        <Download size={16} aria-hidden /> Завантажити
      </Button>
    </div>
  );
}

function indexAt(rows: Row[], time: number) {
  let lo = 0,
    hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (playbackTime(rows[mid]) <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && rows[lo - 1].end > time ? lo - 1 : -1;
}

export function Transcript({ recording, time, seek }: Props) {
  const { lecture, job, edit } = recording;
  const [mode, setMode] = useState<Mode>("adaptive");
  const [budget, setBudget] = useState(10);
  const [section, setSection] = useState<Section>("moments");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [follow, setFollow] = useState(false);
  const [reviewOnly, setReviewOnly] = useState(false);
  const { editing, setEditing } = recording;
  const [results, setResults] = useState<{
    lecture: Lecture;
    mode: Mode;
    budget: number;
    rows: Row[];
  } | null>(null);
  const { cues, slides } = lecture;
  const moments = useMemo(() => (job ? [] : extractMoments(cues, slides)), [job, cues, slides]);
  const reviewCount = useMemo(() => cues.filter((c) => c.review).length, [cues]);
  const currentMode = slides.length ? mode : "speech";
  const notesReady =
    results?.lecture === lecture && results.mode === currentMode && results.budget === budget;
  const notes = notesReady ? results.rows : [];
  const tab =
    !cues.length && section === "cues" && slides.length
      ? "slides"
      : (section === "slides" && !slides.length) ||
          ((section === "notes" || section === "moments") && job)
        ? "cues"
        : section;
  const rows: Row[] =
    tab === "slides" ? slides : tab === "notes" ? notes : tab === "moments" ? [] : cues;
  const search = query.trim().toLocaleLowerCase("uk");
  const reviewing = tab === "cues" && reviewOnly && reviewCount > 0;
  const matches = useMemo(
    () =>
      rows
        .map((row, index) => ({ row, index }))
        .filter(
          ({ row }) =>
            (!reviewing || row.review) &&
            (!search || row.text.toLocaleLowerCase("uk").includes(search)),
        ),
    [search, rows, reviewing],
  );
  const active = indexAt(rows, time);
  const last = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const offset = Math.min(page, last) * pageSize;
  const locked = editing !== null;
  const syncing =
    follow && !!seek && tab !== "notes" && tab !== "moments" && !search && !locked && !reviewing;
  useEffect(() => {
    if (!syncing || active < 0) return;
    const current = Math.floor(active / pageSize);
    if (current !== page) {
      setPage(current);
      return;
    }
    const list = document.getElementById("lecture-list");
    const row = list?.querySelector<HTMLElement>('[aria-current="time"]');
    if (list && row) {
      const bounds = list.getBoundingClientRect(),
        position = row.getBoundingClientRect();
      if (position.top < bounds.top || position.bottom > bounds.bottom)
        list.scrollTop += position.top - bounds.top - list.clientHeight / 3;
    }
  }, [syncing, active, page, tab]);
  useEffect(() => {
    if (job || notesReady) return;
    const timer = setTimeout(() => {
      setResults({
        lecture,
        mode: currentMode,
        budget,
        rows: extractNotes(cues, slides, currentMode, budget),
      });
    }, 120);
    return () => clearTimeout(timer);
  }, [job, lecture, cues, slides, budget, currentMode, notesReady]);
  function select(key: Section) {
    setReviewOnly(false);
    setSection(key);
    setQuery("");
    setPage(0);
  }
  function jump(index: number) {
    setFollow(false);
    setPage(index);
    document.getElementById("lecture-list")?.scrollTo(0, 0);
  }
  const totals = {
    moments: moments.length,
    cues: cues.length,
    slides: slides.length,
    notes: notes.length,
  };
  const tabs = (
    <div className="lecture-tabs" role="group" aria-label="Матеріали запису">
      {(Object.keys(labels) as Section[]).map((key) => {
        if (
          (key === "cues" && !cues.length) ||
          (key === "slides" && !slides.length) ||
          ((key === "notes" || key === "moments") && job)
        )
          return null;
        return (
          <button
            key={key}
            disabled={locked}
            aria-pressed={tab === key}
            onClick={() => select(key)}
          >
            {labels[key]} <span>{totals[key]}</span>
          </button>
        );
      })}
    </div>
  );
  if (tab === "moments") {
    return (
      <div className="lecture-reader chapter-view">
        {tabs}
        <MomentList moments={moments} time={time} seek={seek} />
        <Export
          key="moments"
          recording={recording}
          moments={moments}
          notes={notes}
          locked={locked}
        />
      </div>
    );
  }
  return (
    <div className="lecture-reader" data-lecture-unsaved={locked ? "true" : undefined}>
      {tabs}
      {tab === "notes" && (
        <div className="lecture-controls lecture-mode">
          {slides.length > 0 && cues.length > 0 && (
            <select
              aria-label="Спосіб відбору"
              value={mode}
              onChange={(e) => setMode(e.target.value as Mode)}
            >
              {(Object.keys(modes) as Mode[]).map((m) => (
                <option key={m} value={m}>
                  {modes[m]}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Кількість тез"
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
          >
            {[5, 10, 15, 25, 40].map((n) => (
              <option key={n} value={n}>
                До {n} тез
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="lecture-search">
        <input
          type="search"
          aria-label="Пошук у тексті"
          placeholder="Знайти слово або фразу"
          disabled={locked}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            jump(0);
          }}
        />
        {tab === "cues" && reviewCount > 0 && (
          <button
            type="button"
            className="lecture-review"
            aria-pressed={reviewing}
            aria-controls="lecture-list"
            disabled={locked}
            onClick={() => {
              setReviewOnly(!reviewing);
              jump(0);
            }}
          >
            Перевірити · {reviewCount}
          </button>
        )}
        {seek && tab !== "notes" && !search && !reviewing && (
          <label className="lecture-scan">
            <input
              type="checkbox"
              disabled={locked}
              checked={follow}
              onChange={(e) => setFollow(e.target.checked)}
            />
            За записом
          </label>
        )}
      </div>
      <div className="lecture-list" id="lecture-list" key={tab}>
        {matches.slice(offset, offset + pageSize).map(({ row, index }) => {
          const label = tab === "notes" ? noteLabel(row) : "";
          const uncertain = tab === "cues" && row.review;
          return (
            <div
              key={index}
              className="lecture-line"
              data-review={uncertain || undefined}
              aria-current={active === index ? "time" : undefined}
            >
              <TimeLinks row={row} seek={seek} />
              {editing === index && tab !== "notes" ? (
                <Editor
                  row={row}
                  preview={tab === "cues" ? seek : undefined}
                  save={(text) => {
                    edit(tab, index, text);
                    setEditing(null);
                    if (reviewing && reviewCount === 1) {
                      setReviewOnly(false);
                      jump(0);
                    }
                  }}
                  cancel={() => setEditing(null)}
                />
              ) : (
                <>
                  <p>
                    {label && <strong>{label} · </strong>}
                    {row.text}
                  </p>
                  {tab !== "notes" && !job && (
                    <button
                      className="lecture-pencil"
                      aria-label={
                        "Редагувати " +
                        clock(row.start) +
                        (uncertain ? " · Потребує перевірки" : "")
                      }
                      title={uncertain ? "Перевірити розпізнавання" : "Редагувати"}
                      disabled={locked}
                      onClick={() => setEditing(index)}
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
        {!matches.length && (
          <p role="status">
            {tab === "notes" && !notesReady
              ? "Відбираємо тези…"
              : search
                ? "Збігів немає."
                : "Немає тексту для цього розділу."}
          </p>
        )}
      </div>
      {last > 0 && (
        <div className="lecture-controls lecture-paging">
          <button disabled={!offset || locked} onClick={() => jump(offset / pageSize - 1)}>
            Назад
          </button>
          <span>
            {offset + 1}–{Math.min(matches.length, offset + pageSize)} з {matches.length}
          </span>
          <button
            disabled={offset / pageSize === last || locked}
            onClick={() => jump(offset / pageSize + 1)}
          >
            Далі
          </button>
        </div>
      )}
      <Export recording={recording} notes={notes} locked={locked} />
    </div>
  );
}
