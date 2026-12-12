import { NextRequest, NextResponse } from "next/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import {
  verifyWebhookSignature,
  getRazorpayWebhookSecret,
  isRazorpayWebhookConfigured,
} from "@/lib/razorpay";
import { getDemoOrdersStore } from "@/lib/data/orders";
import { getDemoCartStore } from "@/lib/data/cart";

export async function POST(request: NextRequest) {
  try {
    if (!isRazorpayWebhookConfigured()) {
      return NextResponse.json(
        { error: "RAZORPAY_WEBHOOK_SECRET is not configured on the server." },
        { status: 500 }
      );
    }

    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature") || "";
    const eventId =
      request.headers.get("x-razorpay-event-id") ||
      `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    if (!signature) {
      return NextResponse.json(
        { error: "Missing x-razorpay-signature header" },
        { status: 400 }
      );
    }

    // 1. Cryptographic HMAC verification of webhook signature
    const isValid = verifyWebhookSignature({
      rawBody,
      signature,
      secret: getRazorpayWebhookSecret(),
    });

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid webhook cryptographic signature" },
        { status: 400 }
      );
    }

    const eventData = JSON.parse(rawBody);
    const eventType = eventData.event;
    const payload = eventData.payload;

    let razorpayOrderId: string | null = null;
    let razorpayPaymentId: string | null = null;
    let amountMinor: number = 0;
    let currency: string = "INR";
    let paymentMethod: string = "online";
    let errorCode: string | null = null;
    let errorDescription: string | null = null;

    if (payload?.payment?.entity) {
      const p = payload.payment.entity;
      razorpayPaymentId = p.id || null;
      razorpayOrderId = p.order_id || null;
      amountMinor = Number(p.amount || 0);
      currency = p.currency || "INR";
      paymentMethod = p.method || "online";
      errorCode = p.error_code || null;
      errorDescription = p.error_description || null;
    } else if (payload?.order?.entity) {
      razorpayOrderId = payload.order.entity.id || null;
      amountMinor = Number(payload.order.entity.amount || 0);
      currency = payload.order.entity.currency || "INR";
    }

    if (!razorpayOrderId) {
      return NextResponse.json(
        { status: "ignored_no_order_id", event: eventType },
        { status: 200 }
      );
    }

    const isConfigured =
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

    if (!isConfigured) {
      // Demo store handling with strict idempotency
      const ordersStore = getDemoOrdersStore();
      let matchedOrder: any = null;
      let matchedUserId: any = null;

      for (const [uid, orders] of ordersStore.entries()) {
        const found = orders.find((o) => o.razorpay_order_id === razorpayOrderId);
        if (found) {
          matchedOrder = found;
          matchedUserId = uid;
          break;
        }
      }

      if (!matchedOrder) {
        return NextResponse.json(
          { status: "order_not_found_in_store", razorpayOrderId },
          { status: 200 }
        );
      }

      if (eventType === "order.paid" || eventType === "payment.captured") {
        if (matchedOrder.payment_status !== "paid") {
          matchedOrder.payment_status = "paid";
          matchedOrder.status = "in_progress";
          matchedOrder.can_cancel = false;
          if (razorpayPaymentId) matchedOrder.razorpay_payment_id = razorpayPaymentId;
        }
        const cartStore = getDemoCartStore();
        if (matchedUserId) cartStore.delete(matchedUserId);
      } else if (eventType === "payment.failed" && matchedOrder.payment_status !== "paid") {
        matchedOrder.payment_status = "failed";
      }

      return NextResponse.json(
        {
          status: "processed",
          orderNumber: matchedOrder.order_number,
          event: eventType,
        },
        { status: 200 }
      );
    }

    if (!isSupabaseServiceConfigured()) {
      return NextResponse.json(
        {
          error:
            "SUPABASE_SERVICE_ROLE_KEY is required on the server to process Razorpay webhooks.",
        },
        { status: 500 }
      );
    }

    // Authoritative PostgreSQL service_role client
    const supabase = createServiceClient();

    // Call public.apply_payment_event RPC (idempotent per provider + event_id)
    const { data: res, error: rpcErr } = await (supabase.rpc as any)("apply_payment_event", {
      p_provider: "razorpay",
      p_event_id: eventId,
      p_event_type: eventType,
      p_provider_order_id: razorpayOrderId,
      p_provider_payment_id: razorpayPaymentId,
      p_amount_minor: amountMinor,
      p_currency: currency,
      p_raw: eventData,
      p_method: paymentMethod,
      p_error_code: errorCode,
      p_error_description: errorDescription,
      p_parent_payment_id: null,
      p_order_id: null,
    });

    if (rpcErr) {
      console.error("[Razorpay Webhook] Failed to persist verified payment event.");
      return NextResponse.json(
        { error: "Failed to persist payment webhook event." },
        { status: 500 }
      );
    }

    // Clear cart strictly after captured/paid webhook confirmation (never on failed payments)
    if (
      (eventType === "payment.captured" || eventType === "order.paid") &&
      res?.status === "processed" &&
      res?.order_id &&
      !res?.needs_refund
    ) {
      const { data: paidOrder } = await supabase
        .from("orders")
        .select("user_id")
        .eq("id", res.order_id)
        .maybeSingle();

      if (paidOrder?.user_id) {
        await supabase.from("cart_items").delete().eq("user_id", paidOrder.user_id);
      }
    }

    return NextResponse.json(
      {
        status: res?.status || "processed",
        event: eventType,
      },
      { status: 200 }
    );
  } catch {
    console.error("[Razorpay Webhook] Handler encountered an unexpected error.");
    return NextResponse.json(
      { error: "Webhook handler failed." },
      { status: 500 }
    );
  }
}
