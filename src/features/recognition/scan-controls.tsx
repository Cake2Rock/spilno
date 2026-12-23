import { ShieldCheck, Upload } from "lucide-react";
import type { useScreenshotScan } from "./browser/use-screenshot-scan.ts";
import { acceptedImageTypes } from "./domain/review.ts";

type Props = {
  scanner: ReturnType<typeof useScreenshotScan>;
  saving: boolean;
  status: string;
  error: string;
};
export function ScanControls({ scanner, saving, status, error }: Props) {
  const { working, scan, progress, stop, fileInput } = scanner;
  return (
    <>
      <div className="ocr-intro">
        <span>
          <ShieldCheck size={18} />
          Фото обробляються на цьому пристрої
        </span>
        <span>1. Додайте скріни → 2. Перевірте рамки → 3. Перенесіть у журнал</span>
      </div>
      <label
        className={"ocr-dropzone " + (working ? "is-working" : "")}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!saving) void scan(e.dataTransfer.files);
        }}
      >
        <input
          type="file"
          multiple
          accept={acceptedImageTypes}
          aria-label="Скріни учасників"
          ref={fileInput}
          disabled={working || saving}
          onChange={(e) => void scan(e.target.files)}
        />
        <Upload size={23} />
        <strong>{working ? "Розпізнавання…" : "Додати скріни учасників"}</strong>
        <span>Перетягніть сюди або оберіть файли · до 10 фото однієї пари</span>
      </label>
      <div className="ocr-status" aria-live="polite">
        {status}
        {working && (
          <>
            <progress value={progress} max={1} />
            <button className="btn" onClick={stop}>
              Зупинити
            </button>
          </>
        )}
      </div>
      {error && (
        <div className="notice ocr-error" role="alert">
          {error}
        </div>
      )}
    </>
  );
}
