"use server";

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
