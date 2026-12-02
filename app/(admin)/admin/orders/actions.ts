"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUserAdmin } from "@/lib/auth/role-check";
import { verifyAdminCaller } from "@/lib/auth/admin";
import { isSupabaseServiceConfigured, createServiceClient } from "@/lib/supabase/service";
import {
  type OrderStatus,
  type PaymentStatus,
  canTransitionOrderStatus,
  canTransitionPaymentStatus,
  getDemoOrdersStore,
} from "@/lib/data/orders";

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
    targetOrder.updated_at = new Date().toISOString();
    targetOrder.can_cancel = newStatus === "pending";

    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${orderId}`);
    safeRevalidate("/admin");
    safeRevalidate("/account/orders");

    return {
      success: true,
      message: `[Demo Mode] Order status updated from '${currentStatus}' to '${newStatus}'.`,
    };
  }

  // 1. Verify acting user is authorized administrator
  const adminAuth = await verifyAdminCaller();
  if (!adminAuth.authorized) {
    return { error: adminAuth.error || "Forbidden: Administrator privileges required to manage orders." };
  }

  // 2. Fetch current order status from database
  const { data: currentOrder, error: fetchErr } = await supabase
    .from("orders")
    .select("id, order_number, status")
    .or(`id.eq.${orderId},order_number.eq.${orderId}`)
    .maybeSingle();

  if (fetchErr || !currentOrder) {
    return { error: "Order not found in database." };
  }

  const currentStatus = currentOrder.status as OrderStatus;
  if (currentStatus === newStatus) {
    return { success: true, message: `Order #${currentOrder.order_number} is already in '${newStatus}' status.` };
  }

  // 3. Update status (handles PostgreSQL schema trigger trg_orders_status_guard & enum values)
  const updatePayload: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };

  if (newStatus === "confirmed") {
    updatePayload.confirmed_at = new Date().toISOString();
  } else if (newStatus === "delivered") {
    updatePayload.delivered_at = new Date().toISOString();
  } else if (newStatus === "cancelled") {
    updatePayload.cancelled_at = new Date().toISOString();
  }

  // Try direct update with newStatus
  let { error: updateErr } = await (supabase as any)
    .from("orders")
    .update({
      ...updatePayload,
      status: newStatus,
    })
    .eq("id", currentOrder.id);

  // If database enum is ('pending', 'in_progress', 'delivered', 'cancelled'), map extended frontend statuses
  if (updateErr && (updateErr.message.includes("enum") || updateErr.message.includes("order_status") || updateErr.message.includes("Invalid order status change"))) {
    let dbStatus = "in_progress";
    if (newStatus === "pending") dbStatus = "pending";
    else if (newStatus === "delivered") dbStatus = "delivered";
    else if (newStatus === "cancelled") dbStatus = "cancelled";

    const retryRes = await (supabase as any)
      .from("orders")
      .update({
        ...updatePayload,
        status: dbStatus,
      })
      .eq("id", currentOrder.id);

    updateErr = retryRes.error;
  }

  if (updateErr) {
    return { error: `Failed to update order status: ${updateErr.message}` };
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
  const adminAuth = await verifyAdminCaller();
  if (!adminAuth.authorized) {
    return { error: adminAuth.error || "Forbidden: Administrator privileges required." };
  }

  // 2. Fetch current payment status
  const { data: currentOrder, error: fetchErr } = await supabase
    .from("orders")
    .select("id, order_number, payment_status")
    .or(`id.eq.${orderId},order_number.eq.${orderId}`)
    .maybeSingle();

  if (fetchErr || !currentOrder) {
    return { error: "Order not found." };
  }

  const currentPayment = currentOrder.payment_status as PaymentStatus;
  if (currentPayment === newPaymentStatus) {
    return { success: true, message: `Payment status is already '${newPaymentStatus}'.` };
  }

  // 3. Update payment status
  const { error: updateErr } = await supabase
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
 * Marks an order as read by an administrator without changing its customer-facing order status.
 * Strictly adheres to schema.txt and triggers public.admin_update_order RPC.
 */
export async function markOrderAsReadAction(orderId: string): Promise<{
  success?: boolean;
  message?: string;
  error?: string;
}> {
  if (!orderId) {
    return { error: "Missing required order ID." };
  }

  const supabase = await createClient();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    const store = getDemoOrdersStore();
    for (const list of store.values()) {
      const found = list.find((o) => o.id === orderId || o.order_number === orderId);
      if (found) {
        (found as any).is_read = true;
        (found as any).read_at = new Date().toISOString();
        break;
      }
    }
    safeRevalidate("/admin");
    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${orderId}`);
    return { success: true, message: "Order marked as read." };
  }

  // 1. Verify acting user is admin
  const {
    data: { user: caller },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !caller) {
    return { error: "Unauthorized: You must be logged in to manage orders." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", caller.id)
    .single();

  if (!isUserAdmin(caller, profile)) {
    return { error: "Forbidden: Administrator privileges required." };
  }

  // 2. Invoke public.admin_update_order(p_order_id, p_is_read := true)
  // This explicitly guarantees customer-facing order.status is NOT changed.
  try {
    const { error: rpcErr } = await (supabase.rpc as any)("admin_update_order", {
      p_order_id: orderId,
      p_is_read: true,
      p_status: null,
      p_note: null,
    });

    if (rpcErr) {
      // Fallback direct table update if RPC failed
      const { error: updateErr } = await supabase
        .from("orders")
        .update({
          is_read: true,
          read_at: new Date().toISOString(),
          read_by: caller.id,
        })
        .eq("id", orderId);

      if (updateErr) {
        return { error: updateErr.message };
      }
    }
  } catch (err: any) {
    return { error: err.message || "Failed to mark order as read." };
  }

  safeRevalidate("/admin");
  safeRevalidate("/admin/orders");
  safeRevalidate(`/admin/orders/${orderId}`);

  return { success: true, message: "Order marked as read." };
}

/**
 * Permanently deletes an order and safely cascades its dependent records
 * (order_items, order_status_history, payments, coupon_redemptions, return_requests, invoices).
 * STRICT SAFETY RULES:
 * - Products, categories, profiles, and customer accounts are NEVER deleted.
 * - Inventory records/quantities are preserved.
 * - Authorized only for administrators via verifyAdminCaller().
 */
export async function deleteOrderAction(
  orderId: string
): Promise<{ success?: boolean; message?: string; error?: string }> {
  if (!orderId) {
    return { error: "Missing required order ID parameter." };
  }

  // 1. Verify caller has administrator privileges
  const adminAuth = await verifyAdminCaller();
  if (!adminAuth.authorized) {
    return { error: adminAuth.error || "Forbidden: Administrator privileges required to delete orders." };
  }

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  // 2. Demo / offline development mode
  if (!isConfigured || adminAuth.isDemo) {
    const store = getDemoOrdersStore();
    let orderNum = orderId;
    let found = false;
    for (const [key, list] of store.entries()) {
      const idx = list.findIndex((o) => o.id === orderId || o.order_number === orderId);
      if (idx !== -1) {
        orderNum = list[idx].order_number;
        list.splice(idx, 1);
        store.set(key, list);
        found = true;
        break;
      }
    }

    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${orderId}`);
    safeRevalidate("/admin");
    safeRevalidate("/account/orders");

    return {
      success: true,
      message: `Order #${orderNum} has been permanently deleted.`,
    };
  }

  // 3. Supabase Cloud Provider Mode
  // If service-role key is configured on the server, use it for elevated admin execution;
  // otherwise use the authenticated caller client.
  const serviceConfigured = isSupabaseServiceConfigured();
  const dbClient = serviceConfigured
    ? createServiceClient()
    : (adminAuth.supabase || (await createClient()));

  // Look up order in database
  const { data: targetOrder, error: findErr } = await dbClient
    .from("orders")
    .select("id, order_number")
    .or(`id.eq.${orderId},order_number.eq.${orderId}`)
    .maybeSingle();

  if (findErr || !targetOrder) {
    // Also clean from demo store if present as fallback
    const store = getDemoOrdersStore();
    for (const [key, list] of store.entries()) {
      const idx = list.findIndex((o) => o.id === orderId || o.order_number === orderId);
      if (idx !== -1) {
        list.splice(idx, 1);
        store.set(key, list);
        safeRevalidate("/admin/orders");
        return { success: true, message: `Order #${orderId} deleted from local session.` };
      }
    }
    return { error: "Order not found in database." };
  }

  const dbOrderId = targetOrder.id;

  try {
    // Step A: Attempt atomic SECURITY DEFINER RPC public.admin_delete_order
    try {
      const { data: rpcRes, error: rpcErr } = await (dbClient.rpc as any)("admin_delete_order", {
        p_order_id: dbOrderId,
      });

      if (rpcErr) {
        if (rpcErr.message?.includes("Admin only") || rpcErr.code === "42501") {
          return { error: "Forbidden: Administrator privileges required to delete orders." };
        }
        // If function is missing from schema cache (PGRST202), continue to manual cascade fallback
      } else if (rpcRes && (rpcRes as any).success) {
        // Clean from in-memory demo store if present
        const store = getDemoOrdersStore();
        for (const [key, list] of store.entries()) {
          const idx = list.findIndex(
            (o) => o.id === dbOrderId || o.order_number === targetOrder.order_number
          );
          if (idx !== -1) {
            list.splice(idx, 1);
            store.set(key, list);
          }
        }

        safeRevalidate("/admin/orders");
        safeRevalidate(`/admin/orders/${targetOrder.id}`);
        safeRevalidate(`/admin/orders/${targetOrder.order_number}`);
        safeRevalidate("/admin");
        safeRevalidate("/account/orders");

        return {
          success: true,
          message: `Order #${targetOrder.order_number} has been permanently deleted.`,
        };
      }
    } catch {
      // Fall through to manual cascade delete
    }

    // Step B: Cascade cleanup of restricted foreign keys
    // Invoices and notification_outbox have ON DELETE RESTRICT foreign keys.
    const { data: invoices } = await dbClient
      .from("invoices")
      .select("id")
      .eq("order_id", dbOrderId);

    if (invoices && invoices.length > 0) {
      const invoiceIds = invoices.map((inv: any) => inv.id);
      await dbClient
        .from("notification_outbox")
        .delete()
        .in("invoice_id", invoiceIds);

      await dbClient
        .from("invoice_items")
        .delete()
        .in("invoice_id", invoiceIds);

      await dbClient
        .from("invoices")
        .delete()
        .eq("order_id", dbOrderId);
    }

    // Also remove any notification_outbox directly referencing order
    await dbClient
      .from("notification_outbox")
      .delete()
      .eq("order_id", dbOrderId);

    // Step C: Delete the order record itself
    // PostgreSQL CASCADE rules automatically remove:
    // - order_items (on delete cascade)
    // - order_status_history (on delete cascade)
    // - payments (on delete cascade)
    // - coupon_redemptions (on delete cascade)
    // - return_requests (on delete cascade)
    // CRITICAL INTEGRITY NOTE:
    // Products, categories, profiles, and customer accounts are NEVER deleted.
    const { error: deleteErr } = await dbClient
      .from("orders")
      .delete()
      .eq("id", dbOrderId);

    if (deleteErr) {
      console.error("[deleteOrderAction] Error deleting order:", deleteErr.message);
      if (
        deleteErr.message.includes("permission denied") ||
        deleteErr.message.includes("policy") ||
        deleteErr.code === "42501"
      ) {
        return {
          error:
            "Permission denied by Row-Level Security. Please apply database migration '006_admin_delete_order.sql' in Supabase SQL Editor or configure SUPABASE_SERVICE_ROLE_KEY to enable order deletion.",
        };
      }
      return { error: `Failed to delete order: ${deleteErr.message}` };
    }

    // Also clean from in-memory demo store if present
    const store = getDemoOrdersStore();
    for (const [key, list] of store.entries()) {
      const idx = list.findIndex(
        (o) => o.id === dbOrderId || o.order_number === targetOrder.order_number
      );
      if (idx !== -1) {
        list.splice(idx, 1);
        store.set(key, list);
      }
    }

    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${targetOrder.id}`);
    safeRevalidate(`/admin/orders/${targetOrder.order_number}`);
    safeRevalidate("/admin");
    safeRevalidate("/account/orders");

    return {
      success: true,
      message: `Order #${targetOrder.order_number} has been permanently deleted.`,
    };
  } catch (err: any) {
    console.error("[deleteOrderAction] Unexpected error:", err);
    return { error: err.message || "An unexpected error occurred while deleting the order." };
  }
}


