import { NextRequest, NextResponse } from "next/server";
import {
  createRazorpayOrderService,
  resolvePaymentActor,
  type PlaceOrderInput,
} from "@/lib/services/payment-service";
import {
  buildRestrictiveCorsHeaders,
  formatSafeError,
  getClientIp,
  jsonWithCors,
  parseBoundedJsonBody,
  verifyCsrfAndOrigin,
} from "@/lib/security/payment-guard";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildRestrictiveCorsHeaders(req),
  });
}

export async function POST(req: NextRequest) {
  try {
    const csrf = verifyCsrfAndOrigin(req);
    if (!csrf.ok) {
      return jsonWithCors(req, { error: csrf.error || "Forbidden" }, 403);
    }

    const actor = await resolvePaymentActor();
    if (!actor) {
      return jsonWithCors(
        req,
        { error: "Authentication required to checkout.", requiresAuth: true },
        401
      );
    }

    const parsed = await parseBoundedJsonBody<PlaceOrderInput>(req, 32 * 1024);
    if (!parsed.ok) {
      return jsonWithCors(req, { error: parsed.error }, parsed.status);
    }

    const result = await createRazorpayOrderService(
      actor,
      parsed.data,
      `${actor.userId}:${getClientIp(req)}`
    );

    const extraHeaders: Record<string, string> = {};
    if (result.retryAfterSeconds) {
      extraHeaders["Retry-After"] = String(result.retryAfterSeconds);
    }

    if (!result.ok || !result.data) {
      return jsonWithCors(
        req,
        { error: result.error || "Failed to initialize payment session." },
        result.status,
        extraHeaders
      );
    }

    return jsonWithCors(
      req,
      { success: true, ...result.data },
      result.status,
      extraHeaders
    );
  } catch (err) {
    console.error("[POST /api/payments/create-order] Error:", err);
    return jsonWithCors(
      req,
      { error: formatSafeError(err, "Unable to initialize payment order.") },
      500
    );
  }
}
