import { NextRequest, NextResponse } from "next/server";
import { resolvePaymentActor } from "@/lib/services/payment-service";
import { cancelOrderByAdminService } from "@/lib/services/admin-refund-service";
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
      return jsonWithCors(req, { error: "Authentication required.", requiresAuth: true }, 401);
    }

    const parsed = await parseBoundedJsonBody<{
      orderId?: string;
      reason?: string;
      refundCapturedPayment?: boolean;
    }>(req, 8 * 1024);

    if (!parsed.ok) {
      return jsonWithCors(req, { error: parsed.error }, parsed.status);
    }

    const res = await cancelOrderByAdminService(
      actor,
      {
        orderId: parsed.data.orderId || "",
        reason: parsed.data.reason,
        refundCapturedPayment: parsed.data.refundCapturedPayment,
      },
      `${actor.userId}:${getClientIp(req)}`
    );

    const extraHeaders: Record<string, string> = {};
    if (res.retryAfterSeconds) {
      extraHeaders["Retry-After"] = String(res.retryAfterSeconds);
    }

    if (!res.ok || !res.data) {
      return jsonWithCors(
        req,
        { error: res.error || "Order cancellation failed." },
        res.status,
        extraHeaders
      );
    }

    return jsonWithCors(req, { success: true, ...res.data }, res.status, extraHeaders);
  } catch (err) {
    console.error("[POST /api/admin/orders/cancel] Error:", err);
    return jsonWithCors(req, { error: formatSafeError(err, "Cancellation failed.") }, 500);
  }
}
