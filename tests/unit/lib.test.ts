import { describe, expect, it } from "vitest";

import {
  formatCompactUzs,
  formatDate,
  formatMileage,
  formatPrice,
  formatRelative,
  groupDigits,
  maskVin,
  toUsd,
  toUzs,
} from "@/lib/format";
import { formatUzPhone, isValidUzPhone, maskUzPhone, normalizeUzPhone } from "@/lib/phone";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { parseVehicleNumber, slugify, vehiclePath, vehicleSlug } from "@/lib/slug";

const NBSP = " ";

describe("phone", () => {
  it.each([
    ["+998 90 123 45 67", "+998901234567"],
    ["998901234567", "+998901234567"],
    ["90-123-45-67", "+998901234567"],
    ["(93) 555 00 11", "+998935550011"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeUzPhone(input)).toBe(expected);
  });

  it.each(["+7 912 345 67 89", "12345", "+998 10 123 45 67", ""])("rejects %s", (input) => {
    expect(normalizeUzPhone(input)).toBeNull();
    expect(isValidUzPhone(input)).toBe(false);
  });

  it("formats and masks", () => {
    expect(formatUzPhone("+998901234567")).toBe("+998 90 123 45 67");
    expect(maskUzPhone("+998901234567")).toBe("+998 90 123 •• ••");
    expect(formatUzPhone(null)).toBe("");
  });
});

describe("format", () => {
  it("groups digits with non-breaking spaces", () => {
    expect(groupDigits(1234567)).toBe(`1${NBSP}234${NBSP}567`);
    expect(groupDigits(999)).toBe("999");
  });

  it("formats prices per currency and locale", () => {
    expect(formatPrice(12500, "USD")).toBe(`$12${NBSP}500`);
    expect(formatPrice(150000000, "UZS", "uz")).toBe(`150${NBSP}000${NBSP}000${NBSP}so‘m`);
    expect(formatPrice(1000, "UZS", "ru")).toBe(`1${NBSP}000${NBSP}сум`);
    expect(formatCompactUzs(152_400_000, "uz")).toBe(`152,4${NBSP}mln${NBSP}so‘m`);
  });

  it("converts currencies", () => {
    expect(toUsd(128_000_000, "UZS", 12800)).toBe(10000);
    expect(toUsd(5000, "USD", 12800)).toBe(5000);
    expect(toUzs(1000, "USD", 12800)).toBe(12_800_000);
  });

  it("formats mileage and masks VIN", () => {
    expect(formatMileage(45000, "uz")).toBe(`45${NBSP}000${NBSP}km`);
    expect(formatMileage(45000, "ru")).toBe(`45${NBSP}000${NBSP}км`);
    expect(maskVin("XWB4A11BVDA123456")).toBe("XWB••••••••123456");
  });

  it("formats Uzbek dates deterministically (Asia/Tashkent)", () => {
    expect(formatDate("2026-11-21T20:30:00Z", "uz")).toBe("22-noyabr 2026");
    expect(formatDate("2026-01-05T08:00:00Z", "uz", { year: undefined })).toBe("5-yanvar");
  });

  it("formats Uzbek relative time", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    expect(formatRelative(new Date("2026-11-30T11:59:30Z"), "uz", now)).toBe("hozirgina");
    expect(formatRelative(new Date("2026-11-30T09:00:00Z"), "uz", now)).toBe("3 soat oldin");
    expect(formatRelative(new Date("2026-11-29T12:00:00Z"), "uz", now)).toBe("kecha");
    expect(formatRelative(new Date("2026-11-26T12:00:00Z"), "uz", now)).toBe("4 kun oldin");
  });
});

describe("slug", () => {
  it("transliterates Cyrillic and strips apostrophes", () => {
    expect(slugify("Toshkent shahri")).toBe("toshkent-shahri");
    expect(slugify("Farg‘ona")).toBe("fargona");
    expect(slugify("Ташкент Моторс")).toBe("tashkent-motors");
    expect(slugify("Mercedes-Benz  E-Class!")).toBe("mercedes-benz-e-class");
  });

  it("builds and parses vehicle slugs", () => {
    const slug = vehicleSlug({ brandName: "Chevrolet", modelName: "Cobalt", year: 2022, number: 100245 });
    expect(slug).toBe("chevrolet-cobalt-2022-100245");
    expect(vehiclePath({ brandName: "Li Auto", modelName: "L7", year: 2024, number: 100001 })).toBe(
      "/avtomobillar/li-auto-l7-2024-100001",
    );
    expect(parseVehicleNumber(slug)).toBe(100245);
    expect(parseVehicleNumber("bmw-3-series-2020-100777")).toBe(100777);
    expect(parseVehicleNumber("no-number-here")).toBeNull();
    expect(parseVehicleNumber("short-123")).toBeNull();
  });
});

describe("safeRedirectPath", () => {
  it.each([
    ["/kabinet", "/kabinet"],
    ["/avtomobillar?brand=bmw", "/avtomobillar?brand=bmw"],
    ["//evil.com", "/kabinet"],
    ["https://evil.com", "/kabinet"],
    ["/\\evil.com", "/kabinet"],
    [null, "/kabinet"],
    ["/ok\r\nSet-Cookie: x", "/kabinet"],
  ])("%s → %s", (input, expected) => {
    expect(safeRedirectPath(input as string | null)).toBe(expected);
  });
});
