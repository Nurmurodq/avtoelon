import { expect, test } from "@playwright/test";

import { expectNoHorizontalOverflow } from "./helpers";

test.describe("mobile experience", () => {
  test("home page fits the viewport and the menu works", async ({ page }) => {
    await page.goto("/");
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: "Menyuni ochish" }).click();
    await expect(page.getByRole("link", { name: "E’lon joylash" }).last()).toBeVisible();
  });

  test("marketplace filters open in a bottom sheet", async ({ page }) => {
    await page.goto("/avtomobillar");
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: /^Filtrlar/ }).click();
    await page.getByRole("dialog").getByRole("checkbox", { name: "Gibrid" }).check();
    await expect(page).toHaveURL(/fuel=hybrid/);
    await page.getByRole("button", { name: "Natijalarni ko‘rsatish" }).click();
    await expect(page.locator("article:visible").first()).toContainText("Gibrid");
  });

  test("vehicle page keeps contact actions reachable", async ({ page }) => {
    await page.goto("/avtomobillar?brand=bmw");
    await page.locator("article:visible h3 a").first().click();
    await expectNoHorizontalOverflow(page);
    await expect(page.getByRole("button", { name: "Xabar yozish" })).toBeVisible();
  });
});
