import { ZoomIn, ZoomOut, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { AnalyzedPhoto } from "./domain/review.ts";
import type { OcrRegion } from "./domain/matching.ts";
const stateNames = { matched: "Зіставлено", review: "Потрібна перевірка", ignored: "Ігнор" };

type WorkspaceProps = {
  analyzed: AnalyzedPhoto[];
  photo: AnalyzedPhoto | undefined;
  selectedId: string;
  busy: boolean;
  selectPhoto: (id: string) => void;
  removePhoto: (id: string) => void;
  selectRegion: (region: OcrRegion) => void;
  reviewCount: number;
  onNext: () => void;
  children: ReactNode;
  visible: boolean;
};

export function ScreenshotWorkspace({
  analyzed,
  photo,
  selectedId,
  busy,
  selectPhoto,
  removePhoto,
  selectRegion,
  reviewCount,
  onNext,
  children,
  visible,
}: WorkspaceProps) {
  const [zoom, setZoom] = useState(1);
  const [showIgnored, setShowIgnored] = useState(false);
  if (!visible) return null;
  return (
    <>
      <div className="ocr-toolbar">
        <div className="ocr-photo-tabs" aria-label="Скріни">
          {analyzed.map((p, index) => (
            <div className="ocr-photo-pill" key={p.id}>
              <button
                className={"btn " + (p.id === photo?.id ? "primary" : "")}
                title={p.name}
                onClick={() => selectPhoto(p.id)}
              >
                Скрін {index + 1}{" "}
                <small>{p.regions.filter((r) => r.state === "review").length} ?</small>
              </button>
              <button
                className="icon-btn"
                aria-label={"Прибрати скрін " + (index + 1)}
                disabled={busy}
                onClick={() => removePhoto(p.id)}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
        <div className="ocr-zoom">
          <button
            className="icon-btn"
            aria-label="Зменшити скрін"
            onClick={() => setZoom((v) => Math.max(1, v - 0.5))}
          >
            <ZoomOut size={18} />
          </button>
          <span>{zoom * 100}%</span>
          <button
            className="icon-btn"
            aria-label="Збільшити скрін"
            onClick={() => setZoom((v) => Math.min(3, v + 0.5))}
          >
            <ZoomIn size={18} />
          </button>
        </div>
      </div>
      <div className="ocr-legend">
        <span>
          <i className="matched" />
          Зіставлено
        </span>
        <span>
          <i className="review" />
          Перевірити: {reviewCount}
        </span>
        <label>
          <input
            type="checkbox"
            checked={showIgnored}
            onChange={(e) => setShowIgnored(e.target.checked)}
          />
          <i className="ignored" />
          Показати ігнор
        </label>
        <button className="btn" disabled={!reviewCount} onClick={onNext}>
          Наступна червона
        </button>
      </div>
      <div className="ocr-workspace">
        <div className="ocr-image-scroll">
          <div className="ocr-image-stage" style={{ width: `${zoom * 100}%` }}>
            {!photo && (
              <div className="ocr-no-photo">Додайте скріни, щоб перевірити правило на фото</div>
            )}
            {photo && (
              <>
                <img
                  src={photo.url}
                  width={photo.width}
                  height={photo.height}
                  alt={"Учасники — " + photo.name}
                />
                {photo.regions
                  .filter((r) => showIgnored || r.state !== "ignored")
                  .map((region) => (
                    <button
                      key={region.id}
                      className={`ocr-region ${region.state} ${selectedId === region.id ? "is-selected" : ""}`}
                      aria-label={`${stateNames[region.state]}: ${region.text}`}
                      title={`${stateNames[region.state]}: ${region.text}`}
                      onClick={() => selectRegion(region)}
                      style={{
                        left: `${(region.bbox.x0 / photo.width) * 100}%`,
                        top: `${(region.bbox.y0 / photo.height) * 100}%`,
                        width: `${((region.bbox.x1 - region.bbox.x0) / photo.width) * 100}%`,
                        height: `${((region.bbox.y1 - region.bbox.y0) / photo.height) * 100}%`,
                      }}
                    />
                  ))}
              </>
            )}
          </div>
        </div>

        {children}
      </div>
    </>
  );
}
