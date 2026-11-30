/**
 * Browser-side photo preparation: downscale and re-encode large images before
 * upload. Saves mobile data and keeps every upload under serverless request
 * limits (Netlify/Vercel functions accept ~4.5 MB of binary per request).
 */
export const TARGET_UPLOAD_BYTES = 4 * 1024 * 1024;

const ATTEMPTS = [
  { edge: 2560, quality: 0.88 },
  { edge: 2048, quality: 0.82 },
  { edge: 1600, quality: 0.78 },
] as const;

function encode(bitmap: ImageBitmap, edge: number, quality: number): Promise<Blob | null> {
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** Returns the original file when it is already small, otherwise a JPEG under the target size when possible. */
export async function prepareImageForUpload(file: File, maxEdge = 2560): Promise<Blob> {
  if (file.size < 1.5 * 1024 * 1024) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file; // e.g. HEIC on browsers that cannot decode it — the server validates.
  }
  try {
    let best: Blob | null = null;
    for (const attempt of ATTEMPTS) {
      const blob = await encode(bitmap, Math.min(attempt.edge, maxEdge), attempt.quality);
      if (!blob) continue;
      best = blob;
      if (blob.size <= TARGET_UPLOAD_BYTES) break;
    }
    return best && best.size < file.size ? best : file;
  } finally {
    bitmap.close();
  }
}
