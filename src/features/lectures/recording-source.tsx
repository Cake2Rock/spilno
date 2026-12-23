import { useState } from "react";
import { Button } from "../../shared/ui/primitives";
import { clock } from "./files";
import type { useRecording } from "./use-recording";

type Recording = ReturnType<typeof useRecording>;

export function LinkForm({ recording }: { recording: Recording }) {
  const [value, setValue] = useState("");
  const { connected, editing, hasText, openLink } = recording;
  return (
    <form
      className="lecture-link"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) void openLink(value);
      }}
    >
      <label htmlFor="lecture-url">YouTube або Google Диск</label>
      <div>
        <input
          id="lecture-url"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="Вставте посилання на запис"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={editing !== null}
        />
        <Button primary disabled={!value.trim() || connected === null || editing !== null}>
          {hasText || !connected ? "Відкрити" : "Аналізувати"}
        </Button>
      </div>
    </form>
  );
}

export function PastedTranscript({ paste }: Pick<Recording, "paste">) {
  const [value, setValue] = useState("");
  return (
    <form
      className="lecture-paste"
      onSubmit={(e) => {
        e.preventDefault();
        paste(value);
      }}
    >
      <label htmlFor="lecture-caption-input">Текст із часовими мітками</label>
      <textarea
        id="lecture-caption-input"
        value={value}
        maxLength={2000000}
        rows={5}
        onChange={(e) => setValue(e.target.value)}
        placeholder={"0:00 Вступ\n1:25 Перше питання"}
      />
      <Button primary disabled={!value.trim()}>
        Знайти важливі моменти
      </Button>
    </form>
  );
}

const labels = {
  drive: "Завантажуємо запис із Google Диска",
  youtube: "Отримуємо субтитри YouTube",
  upload: "Відкриваємо запис",
  speech: "Розпізнаємо мовлення",
  slides: "Зчитуємо слайди",
};
export function Processing({ recording }: { recording: Recording }) {
  const { job, cancel } = recording;
  if (!job) return null;
  const progress = job.duration
    ? Math.min(100, Math.round((100 * job.seconds) / job.duration))
    : undefined;
  return (
    <div className="lecture-progress">
      <div className="lecture-controls">
        <p role="status">
          {labels[job.stage]} {progress !== undefined && progress + " %"}
        </p>
        <Button onClick={cancel}>Зупинити</Button>
      </div>
      <progress aria-label={labels[job.stage]} max="100" value={progress} />
      {job.duration > 0 && (
        <span>
          {clock(job.seconds)} / {clock(job.duration)}
        </span>
      )}
    </div>
  );
}
