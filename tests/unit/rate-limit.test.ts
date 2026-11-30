import { describe, expect, it } from "vitest";

import { checkRateLimit, enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

describe("rate limiting (in-memory fallback without Redis)", () => {
  it("allows up to the limit then blocks", async () => {
    const id = `test-${Math.random()}`;
    const { limit } = RATE_LIMITS.otpRequest;
    for (let i = 0; i < limit; i++) expect((await checkRateLimit("otpRequest", id)).success).toBe(true);
    expect((await checkRateLimit("otpRequest", id)).success).toBe(false);
    await expect(enforceRateLimit("otpRequest", id)).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });

  it("tracks identifiers independently", async () => {
    const a = `a-${Math.random()}`;
    const b = `b-${Math.random()}`;
    for (let i = 0; i < RATE_LIMITS.otpRequest.limit; i++) await checkRateLimit("otpRequest", a);
    expect((await checkRateLimit("otpRequest", b)).success).toBe(true);
  });
});
