import { expect, test } from "@playwright/test";

// Local Supabase maps demo numbers to the test OTP "123456" (supabase/config.jsonc → sms.test_otp).
test("phone OTP sign-in and sign-out", async ({ page }) => {
  await page.goto("/kirish?next=/kabinet", { waitUntil: "networkidle" });
  await page.getByLabel("Telefon raqami").fill("901112233");
  await page.getByRole("button", { name: "Kod olish" }).click();
  await expect(page.getByText("Kod +998 90 111 22 33 raqamiga yuborildi")).toBeVisible();
  await page.getByLabel("Tasdiqlash kodi").fill("123456");
  await page.waitForURL("**/kabinet");
  await expect(page.getByRole("heading", { name: /Xush kelibsiz/ })).toBeVisible();

  await page.getByRole("button", { name: "Profil" }).click();
  await page.getByRole("menuitem", { name: "Chiqish" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.goto("/kabinet");
  await expect(page).toHaveURL(/\/kirish/);
});

test("invalid OTP shows an error", async ({ page }) => {
  await page.goto("/kirish", { waitUntil: "networkidle" });
  await page.getByLabel("Telefon raqami").fill("907654321");
  await page.getByRole("button", { name: "Kod olish" }).click();
  await page.getByLabel("Tasdiqlash kodi").fill("000000");
  await expect(page.getByText("Kod noto‘g‘ri yoki muddati tugagan")).toBeVisible();
});
