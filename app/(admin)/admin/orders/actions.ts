"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { isUserAdmin } from "@/lib/auth/role-check";
import {
  type OrderStatus,
  type PaymentStatus,
  type RefundRecord,
  canTransitionOrderStatus,
  canTransitionPaymentStatus,
  deriveShippingStatus,
  getDemoOrdersStore,
} from "@/lib/data/orders";
import { resolvePaymentActor } from "@/lib/services/payment-service";
import {
  cancelOrderByAdminService,
  decrementDemoInventoryForOrder,
  initiateAdminRefundService,
  restoreInventoryForOrder,
  syncAdminRefundStatusService,
} from "@/lib/services/admin-refund-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeRevalidate(path: string, type?: "layout" | "page") {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch {
    // Standalone or script fallback
  }
}

/**
 * Updates an order status with strict business transitions.
 * Guarantees transition into 'confirmed' is ONLY allowed from 'pending',
 * preventing re-confirmation side effects on stock and sold counts.
 * Terminal states ('cancelled', 'refunded') cannot transition further.
 */
export async function updateOrderStatusAction(
  orderId: string,
  newStatus: OrderStatus
): Promise<{ success?: boolean; message?: string; error?: string }> {
  if (!orderId || !newStatus) {
    return { error: "Missing required order ID or new status parameter." };
  }

  const supabase = await createClient();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    // Demo store mode
    const store = getDemoOrdersStore();
    let targetOrder: any = null;
    for (const list of store.values()) {
      const found = list.find((o) => o.id === orderId || o.order_number === orderId);
      if (found) {
        targetOrder = found;
        break;
      }
    }

    if (!targetOrder) {
      return { error: `Order #${orderId} was not found.` };
    }

    const currentStatus = targetOrder.status as OrderStatus;

    if (!canTransitionOrderStatus(currentStatus, newStatus)) {
      return {
        error: `Invalid status transition from '${currentStatus}' to '${newStatus}'. Transition into 'confirmed' is only allowed once from 'pending' to prevent duplicate stock deduction.`,
      };
    }

    targetOrder.status = newStatus;
    targetOrder.fulfillment_status = newStatus;
    targetOrder.shipping_status = deriveShippingStatus(newStatus);
    targetOrder.updated_at = new Date().toISOString();
    targetOrder.can_cancel = newStatus === "pending";

    if (newStatus === "confirmed") {
      decrementDemoInventoryForOrder(targetOrder);
    } else if (newStatus === "cancelled" || newStatus === "refunded") {
      await restoreInventoryForOrder(null, targetOrder);
    }

    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${orderId}`);
    safeRevalidate("/admin");
    safeRevalidate("/account/orders");

    return {
      success: true,
      message: `[Demo Mode] Order status updated from '${currentStatus}' to '${newStatus}'.`,
    };
  }

  // 1. Verify acting user is authenticated
  const {
    data: { user: caller },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !caller) {
    return { error: "Unauthorized: You must be logged in to manage orders." };
  }

  // 2. Verify acting user is an administrator
  const { data: profile, error: profileErr } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", caller.id)
    .single();

  if (!isUserAdmin(caller, profile)) {
    return { error: "Forbidden: Administrator privileges required to manage orders." };
  }

  const db = isSupabaseServiceConfigured() ? createServiceClient() : supabase;

  // 3. Fetch current order status cleanly without interpolated filters
  const lookupColumn = UUID_REGEX.test(orderId.trim()) ? "id" : "order_number";
  const { data: currentOrder, error: fetchErr } = await db
    .from("orders")
    .select("id, order_number, status, stock_decremented, stock_restored")
    .eq(lookupColumn, orderId.trim())
    .single();

  if (fetchErr || !currentOrder) {
    return { error: "Order not found in database." };
  }

  const currentStatus = currentOrder.status as OrderStatus;

  // 4. Validate transition: strict business transition rules
  if (!canTransitionOrderStatus(currentStatus, newStatus)) {
    return {
      error: `Invalid transition from '${currentStatus}' to '${newStatus}'. Confirmed status can only be entered once from 'pending' to safeguard stock deduction.`,
    };
  }

  const nowIso = new Date().toISOString();
  // 5. Update status (triggers schema trg_order_confirmation when status becomes 'confirmed')
  const { error: updateErr } = await db
    .from("orders")
    .update({
      status: newStatus,
      fulfillment_status: newStatus,
      shipping_status: deriveShippingStatus(newStatus),
      updated_at: nowIso,
    })
    .eq("id", currentOrder.id);

  if (updateErr) {
    const { error: fallbackErr } = await db
      .from("orders")
      .update({
        status: newStatus,
        updated_at: nowIso,
      })
      .eq("id", currentOrder.id);

    if (fallbackErr) {
      return { error: `Failed to update order status: ${fallbackErr.message}` };
    }
  }

  if (newStatus === "cancelled" || newStatus === "refunded") {
    await restoreInventoryForOrder(db, currentOrder as any);
  }

  safeRevalidate("/admin/orders");
  safeRevalidate(`/admin/orders/${currentOrder.id}`);
  safeRevalidate(`/admin/orders/${currentOrder.order_number}`);
  safeRevalidate("/admin");
  safeRevalidate("/account/orders");
  safeRevalidate("/shop");

  return {
    success: true,
    message: `Order #${currentOrder.order_number} status updated to '${newStatus}'.`,
  };
}

/**
 * Updates an order payment status (e.g. marking COD as paid upon collection, or marking refunded)
 */
export async function updateOrderPaymentStatusAction(
  orderId: string,
  newPaymentStatus: PaymentStatus
): Promise<{ success?: boolean; message?: string; error?: string }> {
  if (!orderId || !newPaymentStatus) {
    return { error: "Missing required order ID or payment status parameter." };
  }

  const supabase = await createClient();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    const store = getDemoOrdersStore();
    let targetOrder: any = null;
    for (const list of store.values()) {
      const found = list.find((o) => o.id === orderId || o.order_number === orderId);
      if (found) {
        targetOrder = found;
        break;
      }
    }

    if (!targetOrder) {
      return { error: `Order #${orderId} was not found.` };
    }

    const currentPayment = targetOrder.payment_status as PaymentStatus;
    if (!canTransitionPaymentStatus(currentPayment, newPaymentStatus)) {
      return {
        error: `Invalid payment status transition from '${currentPayment}' to '${newPaymentStatus}'.`,
      };
    }

    targetOrder.payment_status = newPaymentStatus;
    targetOrder.updated_at = new Date().toISOString();

    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${orderId}`);
    return {
      success: true,
      message: `[Demo Mode] Payment status updated to '${newPaymentStatus}'.`,
    };
  }

  // 1. Verify acting user is admin
  const {
    data: { user: caller },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !caller) {
    return { error: "Unauthorized: You must be logged in to manage payments." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", caller.id)
    .single();

  if (!isUserAdmin(caller, profile)) {
    return { error: "Forbidden: Administrator privileges required." };
  }

  const db = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
  const lookupColumn = UUID_REGEX.test(orderId.trim()) ? "id" : "order_number";

  // 2. Fetch current payment status cleanly
  const { data: currentOrder, error: fetchErr } = await db
    .from("orders")
    .select("id, order_number, payment_status, payment_method, razorpay_payment_id")
    .eq(lookupColumn, orderId.trim())
    .single();

  if (fetchErr || !currentOrder) {
    return { error: "Order not found." };
  }

  if (
    currentOrder.payment_method === "razorpay" &&
    (newPaymentStatus === "paid" || newPaymentStatus === "captured") &&
    !currentOrder.razorpay_payment_id
  ) {
    return {
      error:
        "Cannot manually mark an unverified Razorpay order as paid. Use payment reconciliation or webhook confirmation.",
    };
  }

  const currentPayment = currentOrder.payment_status as PaymentStatus;
  if (!canTransitionPaymentStatus(currentPayment, newPaymentStatus)) {
    return {
      error: `Invalid payment status transition from '${currentPayment}' to '${newPaymentStatus}'.`,
    };
  }

  // 3. Update payment status via elevated service client
  const { error: updateErr } = await db
    .from("orders")
    .update({
      payment_status: newPaymentStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", currentOrder.id);

  if (updateErr) {
    return { error: `Failed to update payment status: ${updateErr.message}` };
  }

  safeRevalidate("/admin/orders");
  safeRevalidate(`/admin/orders/${currentOrder.id}`);
  safeRevalidate(`/admin/orders/${currentOrder.order_number}`);
  safeRevalidate("/account/orders");

  return {
    success: true,
    message: `Payment status for Order #${currentOrder.order_number} updated to '${newPaymentStatus}'.`,
  };
}

/**
 * Initiates a verified full or partial Razorpay/COD refund from the Admin Order panel.
 */
export async function initiateAdminRefundAction(input: {
  orderId: string;
  amountInr?: number;
  reason?: string;
}): Promise<{
  success?: boolean;
  message?: string;
  error?: string;
  refund?: RefundRecord;
  paymentStatus?: PaymentStatus;
  fulfillmentStatus?: OrderStatus;
  refundedAmountPaise?: number;
}> {
  const actor = await resolvePaymentActor();
  if (!actor) {
    return { error: "Unauthorized: Authentication required." };
  }

  const res = await initiateAdminRefundService(actor, input);
  if (!res.ok || !res.data) {
    return { error: res.error || "Failed to initiate refund." };
  }

  return {
    success: true,
    message:
      res.data.refund.status === "pending"
        ? `Refund ${res.data.refund.refundId} initiated and awaiting Razorpay confirmation.`
        : `Refund ${res.data.refund.refundId} processed successfully.`,
    refund: res.data.refund,
    paymentStatus: res.data.paymentStatus,
    fulfillmentStatus: res.data.fulfillmentStatus,
    refundedAmountPaise: res.data.refundedAmountPaise,
  };
}

/**
 * Syncs a pending Razorpay refund directly with Razorpay API.
 */
export async function syncAdminRefundAction(input: {
  orderId: string;
  refundId: string;
}): Promise<{
  success?: boolean;
  error?: string;
  refund?: RefundRecord;
  paymentStatus?: PaymentStatus;
  fulfillmentStatus?: OrderStatus;
  refundedAmountPaise?: number;
}> {
  const actor = await resolvePaymentActor();
  if (!actor) {
    return { error: "Unauthorized: Authentication required." };
  }

  const res = await syncAdminRefundStatusService(actor, input);
  if (!res.ok || !res.data) {
    return { error: res.error || "Failed to sync refund status." };
  }

  return {
    success: true,
    refund: res.data.refund,
    paymentStatus: res.data.paymentStatus,
    fulfillmentStatus: res.data.fulfillmentStatus,
    refundedAmountPaise: res.data.refundedAmountPaise,
  };
}

/**
 * Cancels an order as admin with atomic inventory restoration and optional refund initiation.
 */
export async function cancelAdminOrderAction(input: {
  orderId: string;
  reason?: string;
  refundCapturedPayment?: boolean;
}): Promise<{
  success?: boolean;
  message?: string;
  error?: string;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  inventoryRestored?: boolean;
  refund?: RefundRecord;
}> {
  const actor = await resolvePaymentActor();
  if (!actor) {
    return { error: "Unauthorized: Authentication required." };
  }

  const res = await cancelOrderByAdminService(actor, input);
  if (!res.ok || !res.data) {
    return { error: res.error || "Failed to cancel order." };
  }

  return {
    success: true,
    message: `Order #${res.data.orderNumber} cancelled${res.data.inventoryRestored ? " and inventory restored" : ""}.`,
    status: res.data.status,
    paymentStatus: res.data.paymentStatus,
    inventoryRestored: res.data.inventoryRestored,
    refund: res.data.refund,
  };
}
