import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { computeDHash, hammingDistance, processSquareImage, processVehicleImage } from "@/modules/vehicles/images";

async function gradientJpeg(width: number, height: number, invert = false, withGps = false) {
  const channels = 3;
  const data = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = Math.round(((x + y) / (width + height)) * 255);
      const i = (y * width + x) * channels;
      data[i] = invert ? 255 - v : v;
      data[i + 1] = invert ? v : 255 - v;
      data[i + 2] = (x * 7) % 255;
    }
  }
  let img = sharp(data, { raw: { width, height, channels } });
  if (withGps) {
    img = img.withExif({
      IFD0: { Artist: "secret-owner" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "41/1 18/1 0/1" },
    });
  }
  return img.jpeg({ quality: 90 }).toBuffer();
}

describe("image processing", () => {
  it("produces WebP renditions and strips metadata (EXIF/GPS)", async () => {
    const input = await gradientJpeg(1200, 900, false, true);
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const out = await processVehicleImage(input);
    const large = await sharp(out.large).metadata();
    const small = await sharp(out.small).metadata();
    expect(large.format).toBe("webp");
    expect(large.width).toBeLessThanOrEqual(1600);
    expect(small.width).toBe(640);
    expect(large.exif).toBeUndefined();
    expect(out.blurDataUrl.startsWith("data:image/webp;base64,")).toBe(true);
  });

  it("rejects non-images, tiny images and empty files", async () => {
    await expect(processVehicleImage(Buffer.from("<?php system($_GET['x']); ?>"))).rejects.toMatchObject({
      code: "UPLOAD_FAILED",
    });
    await expect(processVehicleImage(await gradientJpeg(100, 80))).rejects.toMatchObject({ code: "UPLOAD_FAILED" });
    await expect(processVehicleImage(Buffer.alloc(0))).rejects.toMatchObject({ code: "UPLOAD_FAILED" });
  });

  it("perceptual hash survives resizing/re-encoding but differs for other photos", async () => {
    const original = await gradientJpeg(1200, 900);
    const resized = await sharp(original).resize(600).jpeg({ quality: 60 }).toBuffer();
    const other = await gradientJpeg(1200, 900, true);
    const [a, b, c] = await Promise.all([computeDHash(original), computeDHash(resized), computeDHash(other)]);
    expect(hammingDistance(a, b)).toBeLessThanOrEqual(5);
    expect(hammingDistance(a, c)).toBeGreaterThan(10);
  });

  it("crops avatars to squares", async () => {
    const out = await processSquareImage(await gradientJpeg(800, 400), 256);
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([256, 256, "webp"]);
  });
});
