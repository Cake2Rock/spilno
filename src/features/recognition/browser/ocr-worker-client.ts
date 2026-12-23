import type { OcrCaption, OcrRule, OcrStudent } from "../domain/matching.ts";

type Progress = (done: number, total: number) => void;
type PpWorker = {
  run: (pixels: ImageData, progress?: Progress) => Promise<OcrCaption[]>;
  terminate: () => Promise<void>;
};
export async function createOcrWorker(
  progress: (value: number, status: string) => void,
): Promise<PpWorker> {
  const worker = new Worker("/ocr-ppv5/worker.js?v=1");
  let next = 0,
    stopped = false;
  const jobs = new Map<
    number,
    { resolve: (value: OcrCaption[]) => void; reject: (error: Error) => void; progress?: Progress }
  >();
  let readyResolve: () => void = () => {},
    readyReject: (error: Error) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  const fail = (error: Error) => {
    readyReject(error);
    for (const job of jobs.values()) job.reject(error);
    jobs.clear();
  };
  worker.onerror = () => {
    fail(new Error("Не вдалося запустити розпізнавання. Оновіть браузер і повторіть спробу."));
    worker.terminate();
  };
  worker.onmessage = (event) => {
    const value = event.data;
    if (value.type === "ready") {
      readyResolve();
      return;
    }
    const job = jobs.get(value.id);
    if (value.type === "error") {
      const error = new Error(value.error || "Помилка розпізнавання");
      if (job) {
        job.reject(error);
        jobs.delete(value.id);
      } else fail(error);
      return;
    }
    if (value.type === "progress") {
      progress(value.total ? value.done / value.total : 0, "recognizing text");
      job?.progress?.(value.done, value.total);
      return;
    }
    if (value.type === "result" && job) {
      jobs.delete(value.id);
      job.resolve(value.captions);
    }
  };
  try {
    await ready;
  } catch (error) {
    worker.terminate();
    throw error;
  }
  return {
    run: (pixels, onProgress) =>
      new Promise((resolve, reject) => {
        if (stopped) {
          reject(new Error("Розпізнавання скасовано"));
          return;
        }
        const id = ++next;
        jobs.set(id, { resolve, reject, progress: onProgress });
        worker.postMessage(
          { id, width: pixels.width, height: pixels.height, buffer: pixels.data.buffer },
          [pixels.data.buffer],
        );
      }),
    terminate: async () => {
      stopped = true;
      worker.terminate();
      fail(new Error("Розпізнавання скасовано"));
    },
  };
}
export function controlled<T>(task: Promise<T>, signal: AbortSignal, timeout = 120000): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new Error("Розпізнавання скасовано"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      reject(new Error("Час розпізнавання вичерпано. Спробуйте менший скрін."));
    }, timeout);
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    task.then(resolve, reject).finally(() => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    });
  });
}
export async function readScreenshot(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw new Error("Додайте PNG, JPG або WebP до 10 МБ");
  const bytes = await file.arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    if (bitmap.width * bitmap.height > 25000000)
      throw new Error("Зображення завелике — зменшіть його до 25 мегапікселів");
    const factor = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height)),
      canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * factor));
    canvas.height = Math.max(1, Math.round(bitmap.height * factor));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Браузер не підтримує обробку зображень");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return {
      canvas,
      width: bitmap.width,
      height: bitmap.height,
      scaleX: canvas.width / bitmap.width,
      scaleY: canvas.height / bitmap.height,
      hash,
    };
  } finally {
    bitmap.close();
  }
}
export async function recognizeScreenshot(
  worker: PpWorker,
  prepared: Awaited<ReturnType<typeof readScreenshot>>,
  signal: AbortSignal,
  options?: { students: OcrStudent[]; rules: OcrRule[]; onProgress?: Progress },
): Promise<OcrCaption[]> {
  const pixels = prepared.canvas
    .getContext("2d")!
    .getImageData(0, 0, prepared.canvas.width, prepared.canvas.height);
  const captions = await controlled(worker.run(pixels, options?.onProgress), signal);
  return captions.map((c) => ({
    ...c,
    bbox: {
      x0: c.bbox.x0 / prepared.scaleX,
      y0: c.bbox.y0 / prepared.scaleY,
      x1: c.bbox.x1 / prepared.scaleX,
      y1: c.bbox.y1 / prepared.scaleY,
    },
  }));
}
export type OcrWorker = PpWorker;
