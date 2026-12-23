import { useEffect, useRef, useState } from "react";
import { importLecture, type Lecture } from "./files";
import { loadSource, ready, transcribe, type Stage } from "./local-client";
import { parseSource, pastedCaptions, type Source } from "./sources";

const empty: Lecture = { cues: [], slides: [] };
const limit = 4 * 1024 ** 3;

export function useRecording() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [youtube, setYoutube] = useState("");
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [lecture, setLecture] = useState(empty);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState("");
  const [job, setJob] = useState<{ stage: Stage; seconds: number; duration: number } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const hasText = lecture.cues.length + lecture.slides.length > 0;
  const unsaved = !!job || dirty || editing !== null;

  async function check() {
    setConnected(null);
    setConnected(await ready());
  }
  useEffect(() => {
    void check();
    return () => controller.current?.abort();
  }, []);
  useEffect(() => {
    if (!file) {
      setUrl("");
      return;
    }
    const source = URL.createObjectURL(file);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [file]);
  useEffect(() => {
    if (!unsaved) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function replaceAllowed() {
    return !dirty || window.confirm("Замінити поточний текст? Незбережені зміни буде втрачено.");
  }
  function clear() {
    if (job || editing !== null || !replaceAllowed()) return;
    setLecture(empty);
    setDirty(false);
    setFile(null);
    setYoutube("");
    setStatus("");
    setName("");
  }
  async function open(input: File) {
    if (controller.current || editing !== null) return;
    const subtitle = /\.(json|srt|vtt)$/i.test(input.name);
    setStatus("");
    try {
      if (subtitle) {
        if (input.size > 12 * 1024 ** 2) throw new Error("Файл тексту має бути до 12 МБ.");
        const parsed = importLecture(await input.text());
        if (controller.current || !replaceAllowed()) return;
        setLecture(parsed);
        setDirty(false);
        setRevision((n) => n + 1);
      } else {
        if (!/\.(mp4|webm|m4a|wav|mp3|mov|mkv|ogg|flac)$/i.test(input.name))
          throw new Error("Виберіть запис пари, субтитри SRT, VTT або файл JSON.");
        if (!input.size || input.size > limit)
          throw new Error("Виберіть непорожній запис до 4 ГБ.");
        if ((file || youtube) && hasText) {
          if (!replaceAllowed()) return;
          setLecture(empty);
          setDirty(false);
        }
        setYoutube("");
        setFile(input);
      }
      setName(input.name.replace(/(?:\.lecture)?\.[^.]+$/i, ""));
    } catch (error) {
      setStatus(
        error instanceof SyntaxError
          ? "Не вдалося прочитати JSON."
          : String((error as Error).message),
      );
    }
  }
  async function perform(stage: Stage, work: (signal: AbortSignal) => Promise<void>) {
    if (controller.current || editing !== null) return;
    const task = new AbortController();
    controller.current = task;
    setJob({ stage, seconds: 0, duration: 0 });
    setStatus("");
    try {
      await work(task.signal);
    } catch (error) {
      if (task.signal.aborted) setStatus("Розпізнавання зупинено.");
      else if (error instanceof TypeError) {
        setStatus("Не вдалося отримати дані. Перевірте зв’язок із локальним модулем.");
        void check();
      } else setStatus((error as Error).message);
    } finally {
      setJob(null);
      controller.current = null;
    }
  }

  async function analyze(input: File, withSlides: boolean, signal: AbortSignal) {
    let duration = 0;
    let started = false;
    await transcribe(input, withSlides, signal, (event) => {
      if (signal.aborted) return;
      if (event.stage === "done") {
        setLecture((current) => ({
          cues: event.cues ?? (started ? current.cues : []),
          slides: event.slides,
        }));
        setDirty(true);
        setStatus(
          event.warning ||
            (withSlides && !event.slides.length ? "Слайдів із чітким текстом не знайдено." : ""),
        );
        return;
      }
      if (event.stage === "speech") {
        duration = event.duration ?? duration;
        if (event.cues.length) {
          if (!started) {
            setLecture({ cues: event.cues, slides: [] });
            setRevision((n) => n + 1);
            started = true;
          } else {
            setLecture((current) => ({ ...current, cues: current.cues.concat(event.cues) }));
          }
          setDirty(true);
        }
      }
      setJob({ stage: event.stage, seconds: event.seconds, duration });
    });
  }

  function run(withSlides: boolean) {
    if (file && replaceAllowed()) {
      return perform("upload", (signal) => analyze(file, withSlides, signal));
    }
  }

  function acceptText(data: Lecture) {
    setLecture(data);
    setDirty(true);
    setRevision((n) => n + 1);
  }

  function paste(raw: string) {
    if (controller.current || editing !== null) return;
    try {
      const parsed = pastedCaptions(raw);
      if (!replaceAllowed()) return;
      setStatus("");
      acceptText(parsed);
    } catch (error) {
      setStatus((error as Error).message);
    }
  }

  async function openLink(address: string) {
    if (controller.current || editing !== null || file || youtube) return;
    let source: Source;
    try {
      source = parseSource(address);
    } catch (error) {
      setStatus((error as Error).message);
      return;
    }
    if (source.provider === "youtube") {
      setYoutube(source.id);
      setName("YouTube-" + source.id);
      if (hasText || !connected) {
        setStatus("");
        return;
      }
    } else if (!connected) {
      setStatus("Для завантаження з Google Диска запустіть локальний модуль або оберіть файл.");
      return;
    }
    await perform(source.provider, async (signal) => {
      const result = await loadSource(source, signal);
      if (signal.aborted) return;
      if (result instanceof File) {
        setFile(result);
        setName("Google Drive");
        if (!hasText) await analyze(result, result.type.startsWith("video/"), signal);
      } else acceptText(result);
    });
  }
  function edit(section: keyof Lecture, index: number, text: string) {
    setLecture((current) => ({
      ...current,
      [section]: current[section].map((row, i) =>
        i === index ? { ...row, text, review: undefined, lexicalCoverage: undefined } : row,
      ),
    }));
    setDirty(true);
  }
  return {
    connected,
    check,
    file,
    url,
    name,
    lecture,
    job,
    hasText,
    youtube,
    openLink,
    paste,
    unsaved,
    status,
    open,
    run,
    clear,
    edit,
    editing,
    setEditing,
    revision,
    cancel: () => controller.current?.abort(),
    saved: () => setDirty(false),
  };
}
