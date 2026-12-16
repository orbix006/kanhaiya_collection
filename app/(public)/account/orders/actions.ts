"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import {
  canTransitionPaymentStatus,
  getDemoOrdersStore,
  isOnlinePaidOrder,
  isPaymentSettled,
  type PaymentStatus,
} from "@/lib/data/orders";
import { restoreInventoryForOrder } from "@/lib/services/admin-refund-service";

function safeRevalidate(path: string, type?: "layout" | "page") {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch {
    // Standalone script context fallback
  }
}

/**
 * Cancels an eligible customer order.
 * Prohibits cancellation once online payment has been captured/paid or status leaves 'pending',
 * and restores inventory atomically.
 */
export async function cancelOrderAction(orderId: string) {
  if (!orderId) {
    return { error: "Invalid order ID specified." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = user?.id || (!isConfigured ? "demo-user-id" : null);

  if (!userId) {
    return { error: "Authentication required to manage orders." };
  }

  try {
    if (!isConfigured) {
      const ordersStore = getDemoOrdersStore();
      const userOrders = ordersStore.get(userId) || [];
      const order = userOrders.find((o) => o.id === orderId);

      if (!order) {
        return { error: "Order not found." };
      }

      if (isOnlinePaidOrder(order)) {
        return {
          error: `Online paid order #${order.order_number} cannot be cancelled once payment is captured.`,
        };
      }

      if (order.status !== "pending") {
        return {
          error: `Cannot cancel order #${order.order_number}. Only orders with 'pending' status are eligible for cancellation (current status: '${order.status}').`,
        };
      }

      order.status = "cancelled";
      order.fulfillment_status = "cancelled";
      order.can_cancel = false;
      if (
        !isPaymentSettled(order.payment_status) &&
        canTransitionPaymentStatus(order.payment_status, "cancelled")
      ) {
        order.payment_status = "cancelled";
      }
      order.updated_at = new Date().toISOString();

      await restoreInventoryForOrder(null, order);

      safeRevalidate("/account/orders");
      safeRevalidate(`/account/orders/${orderId}`);
      safeRevalidate("/my-account/orders");
      safeRevalidate(`/my-account/orders/${orderId}`);
      safeRevalidate("/admin/orders");
      safeRevalidate("/admin");
      safeRevalidate("/", "layout");

      return { success: true, message: "Order has been cancelled successfully." };
    }

    // 1. Fetch current order status & payment ledger details to verify ownership & eligibility
    const { data: order, error: fetchErr } = await supabase
      .from("orders")
      .select(
        "id, order_number, status, payment_status, payment_method, user_id, stock_decremented, stock_restored, payments(kind, status)"
      )
      .eq("id", orderId)
      .eq("user_id", userId)
      .single();

    if (fetchErr || !order) {
      return { error: "Order not found or access denied." };
    }

    const rawPayments = Array.isArray((order as any).payments) ? (order as any).payments : [];
    const hasSucceededCharge = rawPayments.some(
      (p: any) =>
        (!p.kind || p.kind === "charge") &&
        ["succeeded", "captured"].includes((p.status || "").toLowerCase())
    );
    const isOnlineMethod = ["online", "razorpay"].includes(
      ((order as any).payment_method || "").toLowerCase()
    );

    if (isOnlinePaidOrder(order as any) || (isOnlineMethod && hasSucceededCharge)) {
      return {
        error: `Online paid order #${order.order_number} cannot be cancelled once payment is captured.`,
      };
    }

    if (order.status !== "pending") {
      return {
        error: `Cannot cancel order #${order.order_number}. Only pending orders are eligible for cancellation. This order is currently '${order.status}'.`,
      };
    }

    // 2. Try authorized RPC first, falling back gracefully to service-client cancellation + inventory restore
    const db = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
    const currentPayment = (order.payment_status || "pending") as PaymentStatus;
    const nextPayment =
      !isPaymentSettled(currentPayment) && canTransitionPaymentStatus(currentPayment, "cancelled")
        ? "cancelled"
        : currentPayment;

    const { error: rpcErr } = await (supabase.rpc as any)("cancel_my_order", {
      p_order_id: orderId,
      p_reason: "Cancelled by customer",
    });

    if (rpcErr) {
      const { error: updateErr } = await db
        .from("orders")
        .update({
          status: "cancelled",
          fulfillment_status: "cancelled",
          ...(nextPayment !== currentPayment ? { payment_status: nextPayment } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId)
        .eq("user_id", userId);

      if (updateErr) {
        return { error: updateErr.message || "Failed to cancel order." };
      }

      await restoreInventoryForOrder(db, order as any);
    }

    safeRevalidate("/account/orders");
    safeRevalidate(`/account/orders/${orderId}`);
    safeRevalidate("/my-account/orders");
    safeRevalidate(`/my-account/orders/${orderId}`);
    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${orderId}`);
    safeRevalidate("/admin");
    safeRevalidate("/", "layout");

    return {
      success: true,
      message: `Order #${order.order_number} has been cancelled successfully.`,
    };
  } catch (err: any) {
    return { error: err.message || "Failed to cancel order." };
  }
}
