
import sharp, { type Metadata, type Sharp } from "sharp";

import { AppError } from "@/server/errors";

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "heif", "avif"]);
const MAX_INPUT_PIXELS = 60_000_000;

export type ProcessedImage = {
  large: Buffer;
  small: Buffer;
  width: number;
  height: number;
  blurDataUrl: string;
  dhash: bigint;
};

/**
 * Computes a 64-bit difference hash (dHash): robust to resizing / re-encoding,
 * so re-uploaded photos of the same car produce near-identical hashes.
 * Returned as a signed 64-bit integer (Postgres bigint).
 */
export async function computeDHash(input: Buffer | Sharp): Promise<bigint> {
  const pipeline = Buffer.isBuffer(input) ? sharp(input) : input.clone();
  const { data } = await pipeline
    .rotate()
    .greyscale()
    .resize(9, 8, { fit: "fill", kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let hash = BigInt(0);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const left = data[row * 9 + col]!;
      const right = data[row * 9 + col + 1]!;
      hash = (hash << BigInt(1)) | (left > right ? BigInt(1) : BigInt(0));
    }
  }
  return BigInt.asIntN(64, hash);
}

export function hammingDistance(a: bigint, b: bigint): number {
  let x = BigInt.asUintN(64, a ^ b);
  let count = 0;
  while (x > BigInt(0)) {
    count += Number(x & BigInt(1));
    x >>= BigInt(1);
  }
  return count;
}

/**
 * Validates and normalises an uploaded vehicle photo:
 *  - verifies the real format from the file contents (not the extension / MIME)
 *  - auto-rotates using EXIF orientation, then strips ALL metadata (GPS etc.)
 *  - produces WebP renditions (1600px + 640px), a tiny blur placeholder and a dHash
 */
export async function processVehicleImage(buffer: Buffer): Promise<ProcessedImage> {
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new AppError("UPLOAD_FAILED", "File size out of range");
  }

  let meta: Metadata;
  try {
    meta = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch (error) {
    throw new AppError("UPLOAD_FAILED", "Unreadable image", { cause: error });
  }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
    throw new AppError("UPLOAD_FAILED", `Unsupported format ${meta.format}`);
  }
  if (!meta.width || !meta.height || meta.width < 320 || meta.height < 240) {
    throw new AppError("UPLOAD_FAILED", "Image too small");
  }

  const base = sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" }).rotate();

  const largeResult = await base
    .clone()
    .resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80, effort: 4 })
    .toBuffer({ resolveWithObject: true });

  const small = await base
    .clone()
    .resize({ width: 640, height: 480, fit: "cover", position: "attention" })
    .webp({ quality: 72, effort: 4 })
    .toBuffer();

  const blur = await base.clone().resize(16, 12, { fit: "cover" }).webp({ quality: 40 }).toBuffer();
  const dhash = await computeDHash(base);

  return {
    large: largeResult.data,
    small,
    width: largeResult.info.width,
    height: largeResult.info.height,
    blurDataUrl: `data:image/webp;base64,${blur.toString("base64")}`,
    dhash,
  };
}

/** Square-cropped avatar / logo (512px WebP, metadata stripped). */
export async function processSquareImage(buffer: Buffer, size = 512): Promise<Buffer> {
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new AppError("UPLOAD_FAILED", "File size out of range");
  }
  try {
    const meta = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) throw new Error("format");
    return await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(size, size, { fit: "cover", position: "attention" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (error) {
    throw new AppError("UPLOAD_FAILED", "Unreadable image", { cause: error });
  }
}

/** Wide cover image (1600×500 WebP). */
export async function processCoverImage(buffer: Buffer): Promise<Buffer> {
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new AppError("UPLOAD_FAILED", "File size out of range");
  }
  try {
    return await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(1600, 500, { fit: "cover", position: "attention" })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (error) {
    throw new AppError("UPLOAD_FAILED", "Unreadable image", { cause: error });
  }
}
