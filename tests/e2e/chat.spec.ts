import { expect, test } from "@playwright/test";

import { loginWithEmail } from "./helpers";

test("buyer and seller chat in real time", async ({ browser }) => {
  const buyerCtx = await browser.newContext();
  const sellerCtx = await browser.newContext();
  const buyer = await buyerCtx.newPage();
  const seller = await sellerCtx.newPage();

  await loginWithEmail(buyer, "buyer@autosavdo.local", "/kabinet/xabarlar");
  await loginWithEmail(seller, "malika@autosavdo.local", "/kabinet/xabarlar");

  await buyer.locator('a[href*="/kabinet/xabarlar/"]').first().click();
  await buyer.waitForURL(/xabarlar\/[0-9a-f-]{36}/);
  await seller.goto(buyer.url());

  const question = `Narxi kelishiladimi? ${Date.now()}`;
  await buyer.getByLabel("Xabar yozing…").fill(question);
  await buyer.getByLabel("Xabar yozing…").press("Enter");
  await expect(seller.getByText(question)).toBeVisible();

  const answer = `Ha, biroz kelishamiz ${Date.now()}`;
  await seller.getByLabel("Xabar yozing…").fill(answer);
  await seller.getByRole("button", { name: "Yuborish" }).click();
  await expect(buyer.getByText(answer)).toBeVisible();

  await buyerCtx.close();
  await sellerCtx.close();
});

test("favorites are saved per user", async ({ page }) => {
  await loginWithEmail(page, "dilshod@autosavdo.local", "/avtomobillar");
  await page.goto("/avtomobillar?brand=porsche", { waitUntil: "networkidle" });
  const card = page.locator("article:visible").filter({ hasText: "Porsche 911" }).first();
  const heart = card.getByRole("button", { name: /Saralanganlarga qo‘shish|Saralanganlardan olib tashlash/ });
  // Start from a known state (a previous run may have left it favorited).
  if ((await heart.getAttribute("aria-pressed")) === "true") {
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Saralanganlardan olib tashlandi")).toBeVisible();
  }
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Saralanganlarga qo‘shildi")).toBeVisible();
  await page.goto("/kabinet/saralanganlar");
  await expect(page.locator("article:visible").filter({ hasText: "Porsche 911" })).toBeVisible();
});
