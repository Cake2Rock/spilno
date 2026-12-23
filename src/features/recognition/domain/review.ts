import type { OcrCaption, OcrChoice, OcrDecision, OcrRegion } from "./matching.ts";

export type Photo = {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  hash: string;
  captions: OcrCaption[];
};

export type AnalyzedPhoto = Photo & { regions: OcrRegion[] };
type ReviewItem = { photoId: string; region: OcrRegion };

export const REVIEW = "__review__";
export const IGNORE = "__ignore__";

export function choiceFromValue(value: string): OcrChoice {
  if (value === IGNORE) return { type: "ignore" };
  if (value === REVIEW) return { type: "review" };
  return { type: "alias", studentId: value };
}

export function valueForRegion(region: OcrDecision) {
  if (region.state === "ignored") return IGNORE;
  if (region.state === "matched" && region.studentId) return region.studentId;
  return REVIEW;
}

export function reviewSummary(photos: AnalyzedPhoto[], manualPresence: Record<string, boolean>) {
  const present = new Set<string>();
  const uncertain: ReviewItem[] = [];
  for (const photo of photos) {
    for (const region of photo.regions) {
      if (region.state === "review") uncertain.push({ photoId: photo.id, region });
      if (region.state === "matched" && region.studentId) present.add(region.studentId);
    }
  }
  for (const [id, attended] of Object.entries(manualPresence)) {
    if (attended) present.add(id);
    else present.delete(id);
  }
  return { present, uncertain };
}

export function nextUncertain(items: ReviewItem[], selectedId: string): ReviewItem | undefined {
  const index = items.findIndex(({ region }) => region.id === selectedId);
  return items[index + 1] ?? items[0];
}

const allowedImages = ["image/png", "image/jpeg", "image/webp"];
export const acceptedImageTypes = allowedImages.join(",");
export function validateScreenshots(files: Pick<File, "type" | "size">[], existingCount: number) {
  if (files.length + existingCount > 10) return "Для однієї пари можна додати до 10 скрінів.";
  if (files.some((file) => file.size > 10 * 1024 * 1024 || !allowedImages.includes(file.type)))
    return "Додайте PNG, JPG або WebP, кожен до 10 МБ.";
  return "";
}
