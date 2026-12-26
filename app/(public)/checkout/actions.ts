"use server";

import { cookies } from "next/headers";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { writeAppliedBundlesCookie } from "@/lib/data/cart";
import { getDemoOrdersStore } from "@/lib/data/orders";
import {
  createCodOrderService,
  createRazorpayOrderService,
  reconcileOrderPaymentService,
  resolvePaymentActor,
  verifyRazorpayPaymentService,
  type PlaceOrderInput,
  type VerifyPaymentInput,
} from "@/lib/services/payment-service";
import type { OrderStatus, PaymentStatus } from "@/lib/data/order-types";

export type { PlaceOrderInput, VerifyPaymentInput };

export interface CodOrderActionResult {
  success?: boolean;
  error?: string;
  requiresAuth?: boolean;
  orderId?: string;
  orderNumber?: string;
}

export interface CreateRazorpayOrderActionResult {
  success?: boolean;
  error?: string;
  requiresAuth?: boolean;
  invoice_id?: string;
  order_id?: string;
  short_url?: string | null;
  orderId?: string;
  orderNumber?: string;
  razorpayOrderId?: string;
  amount?: number;
  currency?: "INR";
  keyId?: string;
  mode?: "live" | "test";
  isTestMode?: boolean;
  expiresAt?: string;
  prefill?: {
    name: string;
    contact: string;
    email: string;
  };
}

export interface VerifyRazorpayPaymentActionResult {
  success?: boolean;
  error?: string;
  requiresAuth?: boolean;
  orderId?: string;
  orderNumber?: string;
  paymentStatus?: PaymentStatus;
  fulfillmentStatus?: OrderStatus;
  alreadyVerified?: boolean;
  requiresCapture?: boolean;
}

export interface ReconcileRazorpayOrderActionResult {
  success?: boolean;
  error?: string;
  requiresAuth?: boolean;
  orderId?: string;
  orderNumber?: string;
  reconciled?: boolean;
  paymentStatus?: PaymentStatus;
  fulfillmentStatus?: OrderStatus;
  razorpayPaymentId?: string | null;
  note?: string;
}

export interface RecordFailedPaymentInput {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  errorCode?: string;
  errorDescription?: string;
}

/**
 * Place a Cash on Delivery (COD) order using strict server-side pricing & stock verification
 */
export async function placeCodOrderAction(
  input: PlaceOrderInput
): Promise<CodOrderActionResult> {
  const actor = await resolvePaymentActor();
  if (!actor) {
    return {
      success: false,
      error: "Authentication required to place an order.",
      requiresAuth: true,
    };
  }

  const res = await createCodOrderService(actor, input);
  if (!res.ok || !res.data) {
    return {
      success: false,
      error: res.error || "Failed to place COD order.",
      requiresAuth: res.requiresAuth,
    };
  }

  await writeAppliedBundlesCookie([]);
  try {
    const cookieStore = await cookies();
    cookieStore.delete("applied_coupon_code");
  } catch {
    // Non-fatal outside cookie context
  }

  return {
    success: true,
    orderId: res.data.orderId,
    orderNumber: res.data.orderNumber,
  };
}

/**
 * Initialize a Razorpay order server-side and return safe client checkout parameters
 */
export async function createRazorpayOrderAction(
  input: PlaceOrderInput
): Promise<CreateRazorpayOrderActionResult> {
  const actor = await resolvePaymentActor();
  if (!actor) {
    return {
      success: false,
      error: "Authentication required to checkout.",
      requiresAuth: true,
    };
  }

  const res = await createRazorpayOrderService(actor, input);
  if (!res.ok || !res.data) {
    return {
      success: false,
      error: res.error || "Failed to create online payment session.",
      requiresAuth: res.requiresAuth,
    };
  }

  return {
    success: true,
    ...res.data,
  };
}

/**
 * Verifies Razorpay payment signature server-side against server-stored razorpay_order_id
 */
export async function verifyRazorpayPaymentAction(
  input: VerifyPaymentInput
): Promise<VerifyRazorpayPaymentActionResult> {
  const actor = await resolvePaymentActor();
  if (!actor) {
    return { success: false, error: "Authentication required.", requiresAuth: true };
  }

  const res = await verifyRazorpayPaymentService(actor, input);
  if (!res.ok || !res.data) {
    return { success: false, error: res.error || "Payment verification failed." };
  }

  await writeAppliedBundlesCookie([]);
  try {
    const cookieStore = await cookies();
    cookieStore.delete("applied_coupon_code");
  } catch {
    // Non-fatal outside cookie context
  }

  return {
    success: true,
    ...res.data,
  };
}

/**
 * Reconciles uncertain/pending Razorpay payment state directly against Razorpay API
 */
export async function reconcileRazorpayOrderAction(
  orderId: string
): Promise<ReconcileRazorpayOrderActionResult> {
  const actor = await resolvePaymentActor();
  if (!actor) {
    return { success: false, error: "Authentication required.", requiresAuth: true };
  }

  const res = await reconcileOrderPaymentService(actor, orderId);
  if (!res.ok || !res.data) {
    return { success: false, error: res.error || "Failed to reconcile payment." };
  }

  return {
    success: true,
    ...res.data,
  };
}

/**
 * Records a failed Razorpay payment attempt without marking order paid or clearing the cart
 */
export async function recordFailedRazorpayPaymentAction(input: RecordFailedPaymentInput) {
  const { orderId, razorpayOrderId, razorpayPaymentId, errorCode, errorDescription } = input;
  if (!orderId || !razorpayOrderId) return { ok: false };

  const actor = await resolvePaymentActor();
  if (!actor) return { ok: false };

  if (!isSupabaseConfigured()) {
    const ordersStore = getDemoOrdersStore();
    const userOrders = ordersStore.get(actor.userId) || [];
    const order = userOrders.find((o) => o.id === orderId);
    if (order && order.payment_status !== "paid" && order.payment_status !== "captured") {
      order.payment_status = "failed";
    }
    return { ok: true };
  }

  try {
    const supabase = await createClient();
    const { data: order } = await supabase
      .from("orders")
      .select("id, user_id, total, payment_status")
      .eq("id", orderId)
      .eq("user_id", actor.userId)
      .single();

    if (!order || order.payment_status === "paid" || (order.payment_status as string) === "captured") {
      return { ok: false };
    }

    const rpcClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
    const attemptId = razorpayPaymentId || `failed_${Date.now()}`;

    await (rpcClient.rpc as any)("apply_payment_event", {
      p_provider: "razorpay",
      p_event_id: `client_fail:${attemptId}`,
      p_event_type: "payment.failed",
      p_provider_order_id: razorpayOrderId,
      p_provider_payment_id: attemptId,
      p_amount_minor: Math.round(Number(order.total) * 100),
      p_currency: "INR",
      p_raw: {
        client_reported_failure: true,
        error_code: errorCode || null,
        error_description: errorDescription || null,
      },
      p_method: "online",
      p_error_code: errorCode || "PAYMENT_FAILED",
      p_error_description: errorDescription || "Payment failed at Razorpay gateway",
      p_parent_payment_id: null,
      p_order_id: order.id,
    });
  } catch {
    // Non-fatal telemetry; cart and pending order stay intact for retry
  }

  return { ok: true };
}
