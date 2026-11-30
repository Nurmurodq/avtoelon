import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI provides env vars
}

export const DEMO_PASSWORD = "AutoSavdo2026!";

export function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

/** Creates a throw-away confirmed user (avoids listing limits / duplicate checks between runs). */
export async function createTestUser(fullName = "E2E Sotuvchi") {
  const email = `e2e-${randomUUID().slice(0, 8)}@autosavdo.test`;
  const { data, error } = await adminClient().auth.admin.createUser({
    email,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  return { id: data.user.id, email };
}

export async function deleteTestUser(id: string) {
  await adminClient()
    .auth.admin.deleteUser(id)
    .catch(() => undefined);
}

export async function loginWithEmail(page: Page, email: string, next = "/kabinet") {
  await page.goto(`/kirish?next=${encodeURIComponent(next)}`, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "E-mail orqali" }).click();
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Parol").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Kirish", exact: true }).click();
  await page.waitForURL((url) => url.pathname === next.split("?")[0], { timeout: 30_000 });
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}
