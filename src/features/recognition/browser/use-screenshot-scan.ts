import { useEffect, useState, useRef } from "react";
import type { OcrRule, OcrStudent } from "../domain/matching.ts";
import { validateScreenshots, type Photo } from "../domain/review.ts";
import {
  controlled,
  createOcrWorker,
  readScreenshot,
  recognizeScreenshot,
  type OcrWorker,
} from "./ocr-worker-client.ts";

type ScanOptions = {
  students: OcrStudent[];
  rules: OcrRule[];
  setStatus: (message: string) => void;
  setError: (message: string) => void;
};

export function useScreenshotScan({ students, rules, setStatus, setError }: ScanOptions) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoId, setPhotoId] = useState("");
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState(0);
  const worker = useRef<OcrWorker | null>(null);
  const controller = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const mounted = useRef(true);
  const refining = useRef(false);

  function stop() {
    controller.current?.abort();
    void worker.current?.terminate();
    worker.current = null;
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stop();
      urls.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  function removePhoto(id: string) {
    const removed = photos.find((p) => p.id === id);
    if (!removed || working) return;
    URL.revokeObjectURL(removed.url);
    urls.current = urls.current.filter((url) => url !== removed.url);
    setPhotos((previous) => previous.filter((p) => p.id !== id));

    if (photoId === id) setPhotoId("");
    return removed;
  }

  async function getWorker(abort: AbortController) {
    if (worker.current) return worker.current;
    const loading = createOcrWorker((value, phase) => {
      if (mounted.current && !abort.signal.aborted && !refining.current) {
        setProgress(value);
        setStatus(
          phase === "recognizing text" ? "Розпізнавання тексту…" : "Завантаження мовних моделей…",
        );
      }
    });
    loading
      .then((instance) => {
        if (abort.signal.aborted || !mounted.current) void instance.terminate();
      })
      .catch(() => {});
    worker.current = await controlled(loading, abort.signal);

    return worker.current;
  }

  async function analyzeFile(
    file: File,
    activeWorker: OcrWorker,
    signal: AbortSignal,
    seen: Set<string>,
  ) {
    const prepared = await readScreenshot(file);
    try {
      if (seen.has(prepared.hash)) return "duplicate";
      refining.current = false;
      const captions = await recognizeScreenshot(activeWorker, prepared, signal, {
        students,
        rules,
        onProgress: (done, total) => {
          refining.current = true;
          if (mounted.current && !signal.aborted) {
            setStatus(`Розпізнавання підписів: ${done}/${total}`);
            setProgress(total ? done / total : 0);
          }
        },
      });
      if (!mounted.current || signal.aborted) return "cancelled";
      seen.add(prepared.hash);
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      const entry: Photo = {
        id: crypto.randomUUID(),
        name: file.name,
        url,
        width: prepared.width,
        height: prepared.height,
        hash: prepared.hash,
        captions,
      };
      setPhotos((previous) => [...previous, entry]);
      setPhotoId((current) => current || entry.id);
      return "added";
    } finally {
      prepared.canvas.width = 0;
      prepared.canvas.height = 0;
    }
  }

  async function scan(files: FileList | File[] | null) {
    if (!files?.length || working) return;
    const batch = Array.from(files);
    const message = validateScreenshots(batch, photos.length);
    if (message) {
      setError(message);
      return;
    }
    setWorking(true);
    setError("");
    setProgress(0);
    setStatus("Підготовка розпізнавання…");
    const abort = new AbortController();
    controller.current = abort;
    const seen = new Set(photos.map((p) => p.hash));
    let duplicates = 0;
    try {
      const activeWorker = await getWorker(abort);
      for (let index = 0; index < batch.length; index++) {
        if (abort.signal.aborted) break;
        const file = batch[index];
        setStatus(`${index + 1}/${batch.length} · ${file.name}`);
        setProgress(0);
        const result = await analyzeFile(file, activeWorker, abort.signal, seen);
        if (result === "duplicate") duplicates++;
        if (result === "cancelled") break;
      }
      if (mounted.current)
        setStatus(
          abort.signal.aborted
            ? "Зупинено. Готові скріни залишились."
            : duplicates
              ? `Готово. Повторних файлів пропущено: ${duplicates}`
              : "Готово. Перевірте червоні рамки.",
        );
    } catch (e) {
      void worker.current?.terminate();
      worker.current = null;
      if (mounted.current)
        setError(
          abort.signal.aborted
            ? "Розпізнавання зупинено. Готові скріни залишились."
            : (e as Error).message,
        );
    } finally {
      refining.current = false;
      if (mounted.current) {
        setWorking(false);
        setProgress(0);
      }
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  return { photos, photoId, setPhotoId, working, progress, fileInput, scan, stop, removePhoto };
}
