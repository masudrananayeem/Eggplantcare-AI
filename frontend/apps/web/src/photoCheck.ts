/**
 * Advisory photo check in the browser. It reads a downscaled copy only to warn
 * about obviously unusable photos; the uploaded file is never modified.
 * Thresholds are simple UI heuristics (not derived from the thesis test set).
 */
export type PhotoIssue =
  | { id: "small"; width: number; height: number }
  | { id: "dark" }
  | { id: "bright" };

const MIN_SHORT_SIDE = 400;
const DARK_MEAN = 45;      // mean luma on 0–255
const BRIGHT_CLIP = 0.35;  // share of near-white pixels

export async function checkPhoto(file: File): Promise<PhotoIssue[]> {
  if (typeof createImageBitmap !== "function") return [];
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { return []; }
  const issues: PhotoIssue[] = [];
  const { width, height } = bitmap;
  if (Math.min(width, height) < MIN_SHORT_SIDE) issues.push({ id: "small", width, height });

  const scale = 128 / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx) {
    ctx.drawImage(bitmap, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    let sum = 0, clipped = 0;
    const n = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sum += y;
      if (y > 245) clipped++;
    }
    if (sum / n < DARK_MEAN) issues.push({ id: "dark" });
    if (clipped / n > BRIGHT_CLIP) issues.push({ id: "bright" });
  }
  bitmap.close();
  return issues;
}
