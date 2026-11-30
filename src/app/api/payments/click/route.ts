import { NextResponse, type NextRequest } from "next/server";

import { env, integrations } from "@/env";
import { CLICK_ERRORS, handleClickRequest, type ClickParams } from "@/modules/payments/click";
import { paymentsRepo } from "@/modules/payments/service";

/** Click Shop API callback (both Prepare and Complete — distinguished by `action`). */
export async function POST(request: NextRequest) {
  if (!integrations.click) {
    return NextResponse.json(
      { error: CLICK_ERRORS.BAD_REQUEST, error_note: "Click is not configured" },
      { status: 503 },
    );
  }

  let params: Partial<ClickParams>;
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      params = (await request.json()) as Partial<ClickParams>;
    } else {
      const form = await request.formData();
      params = Object.fromEntries(Array.from(form.entries()).map(([k, v]) => [k, String(v)])) as Partial<ClickParams>;
    }
  } catch {
    return NextResponse.json({ error: CLICK_ERRORS.BAD_REQUEST, error_note: "Bad request" });
  }

  const result = await handleClickRequest(
    params,
    { serviceId: env.CLICK_SERVICE_ID!, secretKey: env.CLICK_SECRET_KEY! },
    paymentsRepo,
  );
  return NextResponse.json(result);
}
