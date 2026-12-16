import { NextRequest, NextResponse } from "next/server";
import {
  reconcileOrderPaymentService,
  resolvePaymentActor,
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
        { error: "Authentication required to reconcile order payment.", requiresAuth: true },
        401
      );
    }

    const parsed = await parseBoundedJsonBody<{ orderId?: string }>(req, 8 * 1024);
    if (!parsed.ok) {
      return jsonWithCors(req, { error: parsed.error }, parsed.status);
    }

    const result = await reconcileOrderPaymentService(
      actor,
      parsed.data.orderId || "",
      `${actor.userId}:${getClientIp(req)}`
    );

    const extraHeaders: Record<string, string> = {};
    if (result.retryAfterSeconds) {
      extraHeaders["Retry-After"] = String(result.retryAfterSeconds);
    }

    if (!result.ok || !result.data) {
      return jsonWithCors(
        req,
        { error: result.error || "Payment reconciliation failed." },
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
    console.error("[POST /api/payments/reconcile] Error:", err);
    return jsonWithCors(
      req,
      { error: formatSafeError(err, "Payment reconciliation failed.") },
      500
    );
  }
}
