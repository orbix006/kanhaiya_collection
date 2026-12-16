import { NextRequest, NextResponse } from "next/server";
import { processRazorpayWebhookService } from "@/lib/services/payment-service";
import { formatSafeError } from "@/lib/security/payment-guard";

const MAX_WEBHOOK_BYTES = 256 * 1024; // 256 KB

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(request.headers.get("content-length") || "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
      return NextResponse.json(
        { error: "Webhook payload exceeds maximum allowed size." },
        { status: 413 }
      );
    }

    // Read exact raw request bytes before any JSON parsing for HMAC integrity
    const rawBuffer = Buffer.from(await request.arrayBuffer());
    if (rawBuffer.byteLength > MAX_WEBHOOK_BYTES) {
      return NextResponse.json(
        { error: "Webhook payload exceeds maximum allowed size." },
        { status: 413 }
      );
    }

    const rawBody = rawBuffer.toString("utf8");
    const signature = request.headers.get("x-razorpay-signature") || "";
    const eventIdHeader = request.headers.get("x-razorpay-event-id");

    const result = await processRazorpayWebhookService({
      rawBody,
      signature,
      eventIdHeader,
    });

    return NextResponse.json(result.body, {
      status: result.status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[Razorpay Webhook Handler Error]:", err);
    return NextResponse.json(
      { error: formatSafeError(err, "Webhook handler failed") },
      { status: 500 }
    );
  }
}
