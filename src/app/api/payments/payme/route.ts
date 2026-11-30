import { NextResponse, type NextRequest } from "next/server";

import { env, integrations } from "@/env";
import {
  handlePaymeRequest,
  PAYME_ERRORS,
  paymeErrorResponse,
  verifyPaymeAuth,
  type PaymeRequest,
} from "@/modules/payments/payme";
import { paymentsRepo } from "@/modules/payments/service";

/** Payme Merchant API endpoint (JSON-RPC 2.0, HTTP 200 for every response). */
export async function POST(request: NextRequest) {
  let body: PaymeRequest;
  try {
    body = (await request.json()) as PaymeRequest;
  } catch {
    return NextResponse.json(paymeErrorResponse(null, PAYME_ERRORS.PARSE_ERROR, "parse"));
  }

  if (!integrations.payme || !verifyPaymeAuth(request.headers.get("authorization"), env.PAYME_KEY!)) {
    return NextResponse.json(paymeErrorResponse(body.id, PAYME_ERRORS.INSUFFICIENT_PRIVILEGE, "auth"));
  }

  return NextResponse.json(await handlePaymeRequest(body, paymentsRepo));
}
