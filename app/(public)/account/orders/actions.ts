"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import {
  canTransitionPaymentStatus,
  getDemoOrdersStore,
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
 * Cancels an eligible customer order (strictly limited to pending orders)
 * and restores inventory if stock had been allocated.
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
      safeRevalidate("/", "layout");

      return { success: true, message: "Order has been cancelled successfully." };
    }

    // 1. Fetch current order status to verify ownership & eligibility
    const { data: order, error: fetchErr } = await supabase
      .from("orders")
      .select("id, order_number, status, payment_status, user_id, stock_decremented, stock_restored")
      .eq("id", orderId)
      .eq("user_id", userId)
      .single();

    if (fetchErr || !order) {
      return { error: "Order not found or access denied." };
    }

    if (order.status !== "pending") {
      return {
        error: `Cannot cancel order #${order.order_number}. Only pending orders are eligible for cancellation. This order is currently '${order.status}'.`,
      };
    }

    const db = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
    const currentPayment = (order.payment_status || "pending") as PaymentStatus;
    const nextPayment =
      !isPaymentSettled(currentPayment) && canTransitionPaymentStatus(currentPayment, "cancelled")
        ? "cancelled"
        : currentPayment;

    // 2. Update status to 'cancelled'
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
      return { error: updateErr.message };
    }

    await restoreInventoryForOrder(db, order as any);

    safeRevalidate("/account/orders");
    safeRevalidate(`/account/orders/${orderId}`);
    safeRevalidate("/", "layout");

    return {
      success: true,
      message: `Order #${order.order_number} has been cancelled successfully.`,
    };
  } catch (err: any) {
    return { error: err.message || "Failed to cancel order." };
  }
}
