import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/env";
import { normalizeUzPhone } from "@/lib/phone";
import { otpMessage, sendSms } from "@/modules/sms/send";
import { verifyStandardWebhook } from "@/modules/sms/webhook";

/**
 * Supabase Auth "Send SMS" hook: Supabase generates the OTP, we deliver it
 * through a local Uzbek SMS provider. Only +998 numbers are accepted.
 */
export async function POST(request: NextRequest) {
  const secret = env.SUPABASE_AUTH_SMS_HOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: { http_code: 500, message: "SMS hook secret not configured" } }, { status: 500 });
  }

  const body = await request.text();
  const valid = verifyStandardWebhook({
    secret,
    id: request.headers.get("webhook-id"),
    timestamp: request.headers.get("webhook-timestamp"),
    signatureHeader: request.headers.get("webhook-signature"),
    body,
  });
  if (!valid) {
    return NextResponse.json({ error: { http_code: 401, message: "Invalid signature" } }, { status: 401 });
  }

  let payload: { user?: { phone?: string }; sms?: { otp?: string } };
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: { http_code: 400, message: "Invalid JSON" } }, { status: 400 });
  }

  const phone = normalizeUzPhone(payload.user?.phone ?? "");
  const otp = payload.sms?.otp;
  if (!phone || !otp) {
    return NextResponse.json(
      { error: { http_code: 400, message: "Only Uzbekistan (+998) mobile numbers are supported" } },
      { status: 400 },
    );
  }

  try {
    await sendSms(phone, otpMessage(otp));
    return NextResponse.json({});
  } catch (error) {
    console.error("[sms-hook] delivery failed", error);
    return NextResponse.json({ error: { http_code: 502, message: "SMS delivery failed" } }, { status: 502 });
  }
}
