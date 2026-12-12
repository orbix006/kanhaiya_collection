"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getDemoOrdersStore } from "@/lib/data/orders";
import { isOnlinePaidOrder } from "@/lib/data/order-types";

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
 * Strictly prohibits cancellation when online payment has been captured/paid or when status is no longer 'pending'.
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
      order.can_cancel = false;
      order.updated_at = new Date().toISOString();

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
      .select("id, order_number, status, user_id, payment_method, payment_status, payments(kind, status)")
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

    // 2. Execute authorized customer cancellation via public.cancel_my_order RPC
    // (Validates auth.uid(), active user status, restores inventory & coupon, voids pending charge)
    const { error: rpcErr } = await (supabase.rpc as any)("cancel_my_order", {
      p_order_id: orderId,
      p_reason: "Cancelled by customer",
    });

    if (rpcErr) {
      return { error: rpcErr.message || "Failed to cancel order." };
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
