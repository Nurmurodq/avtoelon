import { describe, expect, it } from "vitest";

import { signStandardWebhook, verifyStandardWebhook } from "@/modules/sms/webhook";
import { buildMeiliFilter } from "@/modules/search/meili";
import { buildPrefixTsQuery } from "@/modules/search/postgres";
import { findBannedWords, listingFingerprint } from "@/modules/vehicles/duplicates";
import { searchParamsSchema } from "@/lib/validation/vehicle";
import { AppError, fromDatabaseError } from "@/server/errors";
import { pickClientIp } from "@/server/request";

const SECRET = `v1,whsec_${Buffer.from("super-secret-key-material-32bytes!!").toString("base64")}`;

describe("Standard Webhooks (Supabase auth hooks)", () => {
  const body = JSON.stringify({ user: { phone: "998901234567" }, sms: { otp: "123456" } });
  const ts = String(Math.floor(Date.now() / 1000));

  it("accepts a valid signature", () => {
    const sig = signStandardWebhook(SECRET, "msg_1", ts, body);
    expect(verifyStandardWebhook({ secret: SECRET, id: "msg_1", timestamp: ts, signatureHeader: sig, body })).toBe(
      true,
    );
  });

  it("rejects tampered body, wrong secret, missing headers and replayed timestamps", () => {
    const sig = signStandardWebhook(SECRET, "msg_1", ts, body);
    expect(
      verifyStandardWebhook({ secret: SECRET, id: "msg_1", timestamp: ts, signatureHeader: sig, body: body + " " }),
    ).toBe(false);
    expect(
      verifyStandardWebhook({
        secret: `v1,whsec_${Buffer.from("other").toString("base64")}`,
        id: "msg_1",
        timestamp: ts,
        signatureHeader: sig,
        body,
      }),
    ).toBe(false);
    expect(verifyStandardWebhook({ secret: SECRET, id: null, timestamp: ts, signatureHeader: sig, body })).toBe(false);
    const old = String(Math.floor(Date.now() / 1000) - 3600);
    const oldSig = signStandardWebhook(SECRET, "msg_1", old, body);
    expect(verifyStandardWebhook({ secret: SECRET, id: "msg_1", timestamp: old, signatureHeader: oldSig, body })).toBe(
      false,
    );
  });
});

describe("search query builders", () => {
  it("creates safe prefix tsqueries", () => {
    expect(buildPrefixTsQuery("Cobalt LTZ")).toBe("cobalt:* & ltz:*");
    expect(buildPrefixTsQuery("o'; drop table vehicles; --")).toBe("o:* & drop:* & table:* & vehicles:*");
    expect(buildPrefixTsQuery("   ")).toBeNull();
    expect(buildPrefixTsQuery("Тошкент")).toBe("тошкент:*");
  });

  it("escapes Meilisearch filter values", () => {
    const p = searchParamsSchema.parse({
      brand: 'bmw" OR 1=1 OR brandSlug = "x',
      fuel: "petrol,diesel",
      priceMax: "20000",
      credit: "1",
    });
    const filters = buildMeiliFilter(p);
    expect(filters).toContain('brandSlug = "bmw OR 1=1 OR brandSlug = x"');
    expect(filters).toContain('fuelType IN ["petrol", "diesel"]');
    expect(filters).toContain("priceUsd <= 20000");
    expect(filters).toContain("creditAvailable = true");
  });
});

describe("anti-fraud helpers", () => {
  it("fingerprints listings per owner with mileage buckets", () => {
    const base = { ownerId: "u1", brandId: 1, modelId: 2, year: 2020, mileageKm: 45_000 };
    expect(listingFingerprint(base)).toBe(listingFingerprint({ ...base, mileageKm: 49_999 }));
    expect(listingFingerprint(base)).not.toBe(listingFingerprint({ ...base, mileageKm: 51_000 }));
    expect(listingFingerprint(base)).not.toBe(listingFingerprint({ ...base, ownerId: "u2" }));
  });

  it("finds banned words case-insensitively", () => {
    expect(findBannedWords("Faqat PREDOPLATA bilan", ["предоплата", "predoplata"])).toEqual(["predoplata"]);
    expect(findBannedWords("Yaxshi mashina", ["firibgar"])).toEqual([]);
  });
});

describe("database error mapping", () => {
  it("maps Postgres SQLSTATE codes to app errors", () => {
    expect(fromDatabaseError({ code: "42501" })?.code).toBe("FORBIDDEN");
    expect(fromDatabaseError({ cause: { code: "23505" } })?.code).toBe("CONFLICT");
    expect(fromDatabaseError({ code: "23514" })?.code).toBe("VALIDATION");
    expect(fromDatabaseError(new Error("x"))).toBeNull();
    expect(new AppError("RATE_LIMITED").status).toBe(429);
  });
});

describe("client IP extraction", () => {
  const h = (init: Record<string, string>) => new Headers(init);

  it("uses only the configured trusted header", () => {
    const spoofed = h({ "cf-connecting-ip": "6.6.6.6", "x-real-ip": "203.0.113.7" });
    expect(pickClientIp(spoofed, "x-real-ip")).toBe("203.0.113.7");
    expect(pickClientIp(spoofed, "cf-connecting-ip")).toBe("6.6.6.6");
  });

  it("takes the right-most x-forwarded-for hop (added by the nearest proxy)", () => {
    expect(pickClientIp(h({ "x-forwarded-for": "6.6.6.6, 198.51.100.4" }), "x-forwarded-for")).toBe("198.51.100.4");
    expect(pickClientIp(h({ "x-forwarded-for": "198.51.100.4" }), "x-forwarded-for")).toBe("198.51.100.4");
  });

  it("falls back to a fixed bucket when the header is missing", () => {
    expect(pickClientIp(h({}), "x-real-ip")).toBe("0.0.0.0");
  });
});
