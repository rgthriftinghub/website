/**
 * Shrinks a photo in the browser before it is uploaded.
 *
 * Phone photos are often 3–8 MB and 4000px wide, which is the main reason
 * admin uploads feel slow on a mobile connection. Resizing to at most 1600px
 * and re-encoding as WebP (or JPEG when the browser cannot encode WebP)
 * usually brings them under 400 KB. Existing images are never touched.
 */

const MAX_EDGE = 1600;
const QUALITY = 0.82;
// Small images that are already within limits are uploaded as they are.
const SKIP_BELOW_BYTES = 300 * 1024;

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

export async function compressImage(file: File): Promise<File> {
  if (typeof window === "undefined" || typeof createImageBitmap !== "function") return file;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= SKIP_BELOW_BYTES) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    let blob = await canvasToBlob(canvas, "image/webp");
    // Browsers that cannot encode WebP silently return PNG instead.
    if (!blob || blob.type !== "image/webp") blob = await canvasToBlob(canvas, "image/jpeg");
    if (!blob || blob.size >= file.size) return file;
    const extension = blob.type === "image/webp" ? "webp" : "jpg";
    const name = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${name}.${extension}`, { type: blob.type });
  } catch {
    // Any decoding problem: fall back to the original file, which the server validates.
    return file;
  }
}

/** Runs async jobs with a small concurrency limit, keeping result order. */
export async function runLimited<T, R>(items: T[], limit: number, job: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await job(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
