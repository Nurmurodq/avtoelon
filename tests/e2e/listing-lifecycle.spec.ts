import path from "node:path";

import { expect, test } from "@playwright/test";

import { createTestUser, deleteTestUser, loginWithEmail } from "./helpers";

test.describe.serial("listing lifecycle: create → moderate → publish → sell", () => {
  let seller: { id: string; email: string };
  let listingNumber = "";
  const year = String(2015 + Math.floor(Math.random() * 9));

  test.beforeAll(async () => {
    seller = await createTestUser("E2E Sotuvchi");
  });
  test.afterAll(async () => {
    await deleteTestUser(seller.id);
  });

  test("seller creates a listing with the 5-step wizard", async ({ page }) => {
    await loginWithEmail(page, seller.email, "/sotish");
    const pick = async (name: RegExp, option: string) => {
      await page.getByRole("combobox", { name }).click();
      await page.getByRole("option", { name: option, exact: true }).click();
    };
    await pick(/^Marka/, "Chevrolet");
    await pick(/^Model/, "Gentra");
    await pick(/^Yil/, year);
    await page.getByRole("button", { name: "Davom etish" }).click();

    await expect(page.getByRole("heading", { name: "Texnik xususiyatlar" })).toBeVisible();
    await page.getByRole("radio", { name: "Benzin", exact: true }).click();
    await page.getByRole("radio", { name: "Avtomat" }).click();
    await page.getByRole("textbox", { name: /^Probeg/ }).fill(String(20000 + Math.floor(Math.random() * 80000)));
    await page.getByRole("radio", { name: "Kumushrang" }).click();
    await page.getByRole("button", { name: "Davom etish" }).click();

    await expect(page.getByRole("heading", { name: "Rasmlar" })).toBeVisible();
    await page.getByTestId("photo-input").setInputFiles(path.join(__dirname, "fixtures/car.jpg"));
    await expect(page.getByText("Muqova")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Davom etish" }).click();

    await page.getByRole("textbox", { name: /^Narx/ }).fill("14200");
    await page.getByRole("combobox", { name: /^Hudud/ }).click();
    await page.getByRole("option", { name: "Toshkent shahri" }).click();
    await page.getByRole("textbox", { name: /^Aloqa uchun telefon/ }).fill("901112299");
    await page.getByLabel("Tavsif").fill("E2E test e’loni. Mashina a’lo holatda, bitta egasidan.");
    await page.getByRole("button", { name: "Davom etish" }).click();

    await expect(page.getByRole("heading", { name: "E’loningizni tekshiring" })).toBeVisible();
    await page.getByTestId("submit-listing").click();
    await expect(page.getByText("E’lon moderatsiyaga yuborildi")).toBeVisible();

    await page.goto("/kabinet/elonlar?tab=pending");
    const row = page.locator("li", { hasText: "Chevrolet Gentra" }).first();
    await expect(row.getByText("Moderatsiyada")).toBeVisible();
    listingNumber = ((await row.getByText(/№ \d+/).textContent()) ?? "").replace(/\D/g, "");
    expect(listingNumber).toMatch(/^\d{6,}$/);
  });

  test("pending listing is not publicly visible", async ({ page }) => {
    // With Cache Components the shell streams first, so a removed listing renders the
    // not-found UI with `noindex` (HTTP 404 in development, 200 + noindex in production).
    const res = await page.goto(`/avtomobillar/chevrolet-gentra-${year}-${listingNumber}`);
    expect([200, 404]).toContain(res?.status());
    await expect(page.getByText("Sahifa topilmadi")).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
    await expect(page.getByRole("heading", { name: /Chevrolet Gentra/ })).toHaveCount(0);
  });

  test("moderator approves it from the queue", async ({ page }) => {
    await loginWithEmail(page, "moderator@autosavdo.local", "/admin/moderatsiya");
    const item = page.getByTestId("moderation-item").filter({ hasText: `№ ${listingNumber}` });
    await expect(item).toBeVisible();
    await item.getByTestId("approve").click();
    await expect(page.getByText("E’lon tasdiqlandi")).toBeVisible();
    await expect(item).toHaveCount(0);
  });

  test("listing is public and the owner was notified", async ({ page }) => {
    await page.goto(`/avtomobillar/chevrolet-gentra-${year}-${listingNumber}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Chevrolet Gentra");
    await expect(page.getByText(/14\s?200/).first()).toBeVisible();

    await loginWithEmail(page, seller.email, "/kabinet/bildirishnomalar");
    await expect(page.getByText("E’loningiz tasdiqlandi")).toBeVisible();
  });

  test("owner marks it as sold", async ({ page }) => {
    await loginWithEmail(page, seller.email, "/kabinet/elonlar");
    const row = page.locator("li", { hasText: `№ ${listingNumber}` });
    await row.getByRole("button", { name: "Amallar" }).click();
    await page.getByRole("menuitem", { name: "Sotildi deb belgilash" }).click();
    await page.getByRole("button", { name: "Tasdiqlash" }).click();
    await expect(row.getByText("Sotilgan")).toBeVisible();

    await page.goto(`/avtomobillar/chevrolet-gentra-${year}-${listingNumber}`);
    await expect(page.getByText("Bu avtomobil sotilgan")).toBeVisible();
  });
});
