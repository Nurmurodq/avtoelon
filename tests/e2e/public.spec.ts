import { expect, test } from "@playwright/test";

test.describe("public marketplace", () => {
  test("home page shows hero, search and listings", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Orzuingizdagi avtomobilni toping");
    await expect(page.getByRole("search")).toBeVisible();
    await expect(page.getByRole("heading", { name: "So‘nggi e’lonlar" })).toBeVisible();
    await expect(page.locator("article:visible").first()).toBeVisible();
  });

  test("hero search navigates to filtered results", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Barcha markalar" }).click();
    await page.getByRole("option", { name: "Toyota", exact: true }).click();
    await page.getByRole("button", { name: "Avtomobil qidirish" }).click();
    await expect(page).toHaveURL(/\/avtomobillar\?brand=toyota/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sotuvdagi Toyota avtomobillari");
    const titles = await page.locator("article:visible h3").allInnerTexts();
    expect(titles.length).toBeGreaterThan(0);
    for (const title of titles) expect(title).toContain("Toyota");
  });

  test("filters, keyword search and sorting update the URL and results", async ({ page }) => {
    await page.goto("/avtomobillar?q=camry");
    await expect(page.locator("article:visible h3").first()).toContainText("Camry");

    await page.goto("/avtomobillar");
    await page.getByRole("checkbox", { name: "Elektr" }).first().check();
    await expect(page).toHaveURL(/fuel=electric/);
    await expect(page.locator("article:visible").first()).toContainText("Elektr");

    await page.getByRole("combobox", { name: "Saralash" }).click();
    await page.getByRole("option", { name: "Avval arzonlari" }).click();
    await expect(page).toHaveURL(/sort=price_asc/);
    const prices = await page
      .locator("article:visible")
      .evaluateAll((els) =>
        els.map((el) => Number((el.querySelector("span.font-heading")?.textContent ?? "").replace(/\D/g, ""))),
      );
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
  });

  test("vehicle detail page shows gallery, specs, seller and structured data", async ({ page }) => {
    await page.goto("/avtomobillar?brand=tesla");
    await page.locator("article:visible h3 a").first().click();
    await expect(page).toHaveURL(/\/avtomobillar\/tesla-model-/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tesla");
    await expect(page.getByRole("heading", { name: "Xususiyatlar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Raqamni ko‘rsatish" })).toBeVisible();
    const jsonLd = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(JSON.parse(jsonLd!)["@type"]).toBe("Car");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/avtomobillar\/tesla-model-/);
  });

  test("phone number is revealed on demand", async ({ page }) => {
    await page.goto("/avtomobillar?brand=toyota&model=corolla");
    await page.locator("article:visible h3 a").first().click();
    await page.getByRole("button", { name: "Raqamni ko‘rsatish" }).click();
    await expect(page.getByRole("link", { name: /\+998 \d{2} \d{3} \d{2} \d{2}/ })).toBeVisible();
  });

  test("dealership directory and profile", async ({ page }) => {
    await page.goto("/dilerlar");
    await page.getByRole("link", { name: /Premium Motors/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Premium Motors Toshkent" })).toBeVisible();
    await expect(page.getByText("Tasdiqlangan avtosalon").first()).toBeVisible();
    await expect(page.locator("article:visible").first()).toBeVisible();
  });

  test("language switcher keeps the page and translates it", async ({ page }) => {
    await page.goto("/avtomobillar");
    await page.getByRole("button", { name: "Til" }).click();
    await page.getByRole("menuitem", { name: "Русский" }).click();
    await expect(page).toHaveURL(/\/ru\/avtomobillar/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Автомобили в продаже");
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  });

  test("unknown pages render a localized 404", async ({ page }) => {
    const res = await page.goto("/bu-sahifa-mavjud-emas");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("Sahifa topilmadi")).toBeVisible();
  });

  test("sitemap and robots are generated", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/avtomobillar/");
    expect(sitemap).toContain("/dilerlar/premium-motors");
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /kabinet");
    expect(robots).toContain("Sitemap:");
  });
});
