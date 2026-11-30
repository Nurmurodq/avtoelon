import "server-only";

import { env, integrations } from "@/env";
import { getRedis } from "@/server/redis";

const ESKIZ_API = "https://notify.eskiz.uz/api";
const TOKEN_KEY = "eskiz:token";
let memoryToken: { value: string; expires: number } | null = null;

async function eskizLogin(): Promise<string> {
  const form = new FormData();
  form.set("email", env.ESKIZ_EMAIL!);
  form.set("password", env.ESKIZ_PASSWORD!);
  const res = await fetch(`${ESKIZ_API}/auth/login`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`Eskiz login failed: ${res.status}`);
  const json = (await res.json()) as { data?: { token?: string } };
  const token = json.data?.token;
  if (!token) throw new Error("Eskiz login: token missing");

  const ttl = 29 * 24 * 3600; // tokens are valid for 30 days
  memoryToken = { value: token, expires: Date.now() + ttl * 1000 };
  await getRedis()
    ?.set(TOKEN_KEY, token, { ex: ttl })
    .catch(() => undefined);
  return token;
}

async function eskizToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    if (memoryToken && memoryToken.expires > Date.now()) return memoryToken.value;
    const cached = await getRedis()
      ?.get<string>(TOKEN_KEY)
      .catch(() => null);
    if (cached) return cached;
  }
  return eskizLogin();
}

async function eskizSend(phone: string, message: string, retry = true): Promise<void> {
  const token = await eskizToken(!retry);
  const form = new FormData();
  form.set("mobile_phone", phone.replace(/^\+/, ""));
  form.set("message", message);
  form.set("from", env.ESKIZ_SENDER);
  const res = await fetch(`${ESKIZ_API}/message/sms/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (res.status === 401 && retry) return eskizSend(phone, message, false);
  if (!res.ok) throw new Error(`Eskiz send failed: ${res.status} ${await res.text()}`);
}

/**
 * Sends an SMS to a +998 number through Eskiz.uz. In development (or when the
 * provider is not configured) the message is written to the server log.
 */
export async function sendSms(phone: string, message: string): Promise<void> {
  if (!integrations.sms) {
    if (env.NODE_ENV === "production") throw new Error("SMS provider is not configured");
    console.info(`[sms:dev] to=${phone} message="${message}"`);
    return;
  }
  await eskizSend(phone, message);
}

export function otpMessage(code: string): string {
  // Must match the template approved in the Eskiz cabinet.
  return `AutoSavdo: tasdiqlash kodi ${code}. Kodni hech kimga bermang.`;
}
