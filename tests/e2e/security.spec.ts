import { expect, test } from "@playwright/test";

import { createTestUser, deleteTestUser, loginWithEmail } from "./helpers";

test.describe("access control & hardening", () => {
  test("private areas redirect anonymous visitors to login", async ({ page }) => {
    for (const path of ["/kabinet", "/sotish", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/kirish\\?next=${encodeURIComponent(path).replace("%2F", "(%2F|/)")}`));
    }
  });

  test("regular users get 404 on the admin panel", async ({ page }) => {
    const user = await createTestUser();
    try {
      await loginWithEmail(page, user.email);
      const res = await page.goto("/admin");
      expect(res?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "Sahifa topilmadi" })).toBeVisible();
      const ru = await page.goto("/ru/admin/moderatsiya");
      expect(ru?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "Страница не найдена" })).toBeVisible();
    } finally {
      await deleteTestUser(user.id);
    }
  });

  test("API endpoints reject unauthenticated or unsigned calls", async ({ request }) => {
    const upload = await request.post("/api/uploads/vehicle-image", {
      multipart: { vehicleId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(upload.status()).toBe(401);

    expect((await request.get("/api/cron/maintenance")).status()).toBe(401);

    const sms = await request.post("/api/hooks/send-sms", {
      data: { user: { phone: "998901234567" }, sms: { otp: "000000" } },
      headers: {
        "webhook-id": "x",
        "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
        "webhook-signature": "v1,AAAA",
      },
    });
    expect(sms.status()).toBe(401);

    const payme = await request.post("/api/payments/payme", {
      data: { id: 1, method: "CheckTransaction", params: { id: "x" } },
    });
    expect((await payme.json()).error.code).toBe(-32504);

    const me = await request.get("/api/me");
    expect((await me.json()).user).toBeNull();
    expect(me.headers()["cache-control"]).toContain("no-store");
  });

  test("security headers are set", async ({ request }) => {
    const res = await request.get("/");
    const headers = res.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("open redirects through ?next are neutralised", async ({ page, baseURL }) => {
    const user = await createTestUser();
    try {
      await page.goto("/kirish?next=//evil.example.com");
      await page.getByRole("tab", { name: "E-mail orqali" }).click();
      await page.getByRole("textbox", { name: "E-mail" }).fill(user.email);
      await page.getByLabel("Parol").fill("AutoSavdo2026!");
      await page.getByRole("button", { name: "Kirish", exact: true }).click();
      await page.waitForURL("**/kabinet");
      expect(new URL(page.url()).host).toBe(new URL(baseURL!).host);
    } finally {
      await deleteTestUser(user.id);
    }
  });
});

test("login brute force is throttled per account", async ({ page }) => {
  test.skip(process.env.E2E_RATE_LIMITS !== "1", "rate limits are disabled on the dev server");
  const email = `bruteforce-${Date.now()}@autosavdo.test`;
  await page.goto("/kirish", { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "E-mail orqali" }).click();
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  for (let i = 0; i < 10; i++) {
    await page.getByLabel("Parol").fill(`wrong-password-${i}`);
    await page.getByRole("button", { name: "Kirish", exact: true }).click();
    await expect(page.getByText("E-mail yoki parol noto‘g‘ri")).toBeVisible();
  }
  await page.getByLabel("Parol").fill("wrong-password-final");
  await page.getByRole("button", { name: "Kirish", exact: true }).click();
  await expect(page.getByText("Juda ko‘p so‘rov. Birozdan so‘ng qayta urinib ko‘ring")).toBeVisible();
});
