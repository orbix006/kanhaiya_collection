import { NextRequest, NextResponse } from "next/server";
import {
  resolvePaymentActor,
  verifyRazorpayPaymentService,
  type VerifyPaymentInput,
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
        { error: "Authentication required to verify payment.", requiresAuth: true },
        401
      );
    }

    const parsed = await parseBoundedJsonBody<VerifyPaymentInput>(req, 16 * 1024);
    if (!parsed.ok) {
      return jsonWithCors(req, { error: parsed.error }, parsed.status);
    }

    const result = await verifyRazorpayPaymentService(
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
        { ok: false, error: result.error || "Payment verification failed." },
        result.status,
        extraHeaders
      );
    }

    return jsonWithCors(
      req,
      { ok: true, success: true, ...result.data },
      result.status,
      extraHeaders
    );
  } catch (err: any) {
    console.error("[payments/verify]", err);
    const detail = [err?.message, err?.code, err?.details, err?.hint]
      .filter((v) => typeof v === "string" && v.trim().length > 0)
      .join(" | ");
    return jsonWithCors(
      req,
      {
        ok: false,
        error: detail || formatSafeError(err, "Payment verification error."),
      },
      500
    );
  }
}
