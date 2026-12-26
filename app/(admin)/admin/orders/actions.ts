"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { isUserAdmin } from "@/lib/auth/role-check";
import { verifyAdminCaller } from "@/lib/auth/admin";
import {
  type OrderStatus,
  type PaymentStatus,
  type RefundRecord,
  canTransitionOrderStatus,
  canTransitionPaymentStatus,
  deriveShippingStatus,
  getDemoOrdersStore,
} from "@/lib/data/orders";
import { isOrderCancellableByCustomer } from "@/lib/data/order-types";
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

function revalidateOrderPaths(orderId: string, orderNumber?: string) {
  safeRevalidate("/admin/orders");
  safeRevalidate(`/admin/orders/${orderId}`);
  if (orderNumber) safeRevalidate(`/admin/orders/${orderNumber}`);
  safeRevalidate("/admin");
  safeRevalidate("/account/orders");
  safeRevalidate(`/account/orders/${orderId}`);
  safeRevalidate("/my-account/orders");
  safeRevalidate(`/my-account/orders/${orderId}`);
  safeRevalidate("/shop");
}

function mapUiStatusToDbStatus(
  status: OrderStatus
): "in_progress" | "delivered" | "cancelled" | null {
  switch (status) {
    case "in_progress":
    case "confirmed":
    case "processing":
    case "shipped":
      return "in_progress";
    case "delivered":
      return "delivered";
    case "cancelled":
      return "cancelled";
    default:
      return null;
  }
}

function resolveCurrentOrderStage(
  dbStatus: string,
  historyRows: Array<{ note?: string | null; created_at?: string | null }>
): OrderStatus {
  if (dbStatus === "in_progress" && Array.isArray(historyRows)) {
    const sorted = [...historyRows].sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
    for (const row of sorted) {
      const match = (row.note || "").match(/\[stage:(confirmed|processing|shipped|in_progress)\]/i);
      if (match?.[1]) {
        return match[1].toLowerCase() as OrderStatus;
      }
    }
    return "in_progress";
  }
  return dbStatus as OrderStatus;
}

/**
 * Updates an order status with strict admin authorization via public.admin_update_order RPC.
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
    const adminAuth = await verifyAdminCaller();
    if (!adminAuth.authorized) {
      return { error: adminAuth.error || "Forbidden: Administrator privileges required." };
    }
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
        error: `Invalid status transition from '${currentStatus}' to '${newStatus}'.`,
      };
    }

    targetOrder.status = newStatus;
    targetOrder.fulfillment_status = newStatus;
    targetOrder.shipping_status = deriveShippingStatus(newStatus);
    targetOrder.updated_at = new Date().toISOString();
    targetOrder.can_cancel = isOrderCancellableByCustomer(targetOrder);

    if (newStatus === "confirmed") {
      decrementDemoInventoryForOrder(targetOrder);
    } else if (newStatus === "cancelled" || newStatus === "refunded") {
      await restoreInventoryForOrder(null, targetOrder);
    }

    revalidateOrderPaths(targetOrder.id || orderId, targetOrder.order_number);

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

  let db: any = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
  const trimmedOrderId = orderId.trim();
  const lookupColumn = UUID_REGEX.test(trimmedOrderId) ? "id" : "order_number";

  // 2. Fetch current order status and stage history cleanly without interpolated filters
  let { data: currentOrder, error: fetchErr } = await db
    .from("orders")
    .select(
      "id, order_number, status, payment_method, payment_status, stock_decremented, stock_restored, order_status_history(note, created_at)"
    )
    .eq(lookupColumn, trimmedOrderId)
    .maybeSingle();

  if (
    fetchErr &&
    isSupabaseServiceConfigured() &&
    String(fetchErr.message || "").toLowerCase().includes("invalid api key")
  ) {
    db = supabase;
    const retry = await db
      .from("orders")
      .select(
        "id, order_number, status, payment_method, payment_status, stock_decremented, stock_restored, order_status_history(note, created_at)"
      )
      .eq(lookupColumn, trimmedOrderId)
      .maybeSingle();
    currentOrder = retry.data;
    fetchErr = retry.error;
  }

  if (
    fetchErr &&
    (fetchErr.code === "42703" ||
      fetchErr.code === "PGRST204" ||
      String(fetchErr.message || "").toLowerCase().includes("column"))
  ) {
    const safeRetry = await db
      .from("orders")
      .select("id, order_number, status, payment_method, payment_status")
      .eq(lookupColumn, trimmedOrderId)
      .maybeSingle();
    currentOrder = safeRetry.data;
    fetchErr = safeRetry.error;
  }

  if (fetchErr) {
    return {
      error: `Failed to fetch order: ${fetchErr.code ? `${fetchErr.code}: ` : ""}${fetchErr.message}`,
    };
  }
  if (!currentOrder) {
    return { error: "Order not found in database." };
  }

  const currentUiStatus = resolveCurrentOrderStage(
    currentOrder.status,
    Array.isArray((currentOrder as any).order_status_history)
      ? (currentOrder as any).order_status_history
      : []
  );

  // 4. Validate UI/business transition
  if (!canTransitionOrderStatus(currentUiStatus, newStatus)) {
    return {
      error: `Invalid transition from '${currentUiStatus}' to '${newStatus}'.`,
    };
  }

  const dbTargetStatus = mapUiStatusToDbStatus(newStatus);
  if (!dbTargetStatus) {
    return {
      error: `Unsupported order status target '${newStatus}'.`,
    };
  }

  // 5. Execute authorized update through SECURITY DEFINER public.admin_update_order RPC.
  // Direct UPDATE on public.orders is revoked for authenticated callers; RPC validates public.is_admin() in DB.
  const stageNote = `[stage:${newStatus}] Status updated to ${newStatus}`;
  const { error: rpcErr } = await (supabase.rpc as any)("admin_update_order", {
    p_order_id: (currentOrder as any).id,
    p_is_read: true,
    p_status: dbTargetStatus,
    p_note: stageNote,
  });

  if (rpcErr) {
    return { error: `Failed to update order status: ${rpcErr.message}` };
  }

  try {
    await (db as any)
      .from("orders")
      .update({
        fulfillment_status: newStatus,
        shipping_status: deriveShippingStatus(newStatus),
        updated_at: new Date().toISOString(),
      })
      .eq("id", (currentOrder as any).id);
  } catch {
    // Non-fatal if pre-migration columns are not yet present
  }

  if (newStatus === "cancelled" || newStatus === "refunded") {
    await restoreInventoryForOrder(db, currentOrder as any);
  }

  revalidateOrderPaths((currentOrder as any).id, (currentOrder as any).order_number);

  return {
    success: true,
    message: `Order #${(currentOrder as any).order_number} status updated to '${newStatus}'.`,
  };
}

/**
 * Updates an order payment status (e.g. marking COD as paid upon collection, or recording a refund)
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
    const adminAuth = await verifyAdminCaller();
    if (!adminAuth.authorized) {
      return { error: adminAuth.error || "Forbidden: Administrator privileges required." };
    }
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
    targetOrder.can_cancel = isOrderCancellableByCustomer(targetOrder);

    revalidateOrderPaths(targetOrder.id || orderId, targetOrder.order_number);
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

  const lookupColumn = UUID_REGEX.test(orderId.trim()) ? "id" : "order_number";
  // 2. Fetch current payment details cleanly
  const { data: currentOrder, error: fetchErr } = await supabase
    .from("orders")
    .select("id, order_number, total, payment_method, payment_status, razorpay_payment_id")
    .eq(lookupColumn, orderId.trim())
    .maybeSingle();

  if (fetchErr || !currentOrder) {
    return { error: "Order not found." };
  }

  if (
    currentOrder.payment_method === "razorpay" &&
    (newPaymentStatus === "paid" || newPaymentStatus === "captured") &&
    !(currentOrder as any).razorpay_payment_id
  ) {
    return {
      error:
        "Cannot manually mark an unverified Razorpay order as paid. Use payment reconciliation or webhook confirmation.",
    };
  }

  const currentPayment = currentOrder.payment_status as PaymentStatus;
  if (currentPayment === newPaymentStatus) {
    return { success: true, message: `Payment status is already '${newPaymentStatus}'.` };
  }

  // 3. Use authorized RPC or admin-gated service role (since authenticated JWT has no direct write grant on orders)
  if (newPaymentStatus === "refunded") {
    const { error: refundRpcErr } = await (supabase.rpc as any)("admin_record_refund", {
      p_order_id: currentOrder.id,
      p_amount: Number((currentOrder as any).total || 0),
      p_reason: "Marked refunded by administrator",
      p_provider_refund_id: null,
    });
    if (refundRpcErr) {
      return { error: `Failed to update payment status: ${refundRpcErr.message}` };
    }
  } else {
    if (!isSupabaseServiceConfigured()) {
      return { error: "Server service role is not configured to record payment updates." };
    }
    const adminDb = createServiceClient();
    const { error: updateErr } = await (adminDb as any)
      .from("orders")
      .update({
        payment_status: newPaymentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", currentOrder.id);

    if (updateErr) {
      return { error: `Failed to update payment status: ${updateErr.message}` };
    }
  }

  revalidateOrderPaths(currentOrder.id, currentOrder.order_number);

  return {
    success: true,
    message: `Payment status for Order #${currentOrder.order_number} updated to '${newPaymentStatus}'.`,
  };
}

/**
 * Marks an order as read by an administrator without changing its customer-facing order status.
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
    const adminAuth = await verifyAdminCaller();
    if (!adminAuth.authorized) {
      return { error: adminAuth.error || "Forbidden: Administrator privileges required." };
    }
    const store = getDemoOrdersStore();
    for (const list of store.values()) {
      const found = list.find((o) => o.id === orderId || o.order_number === orderId);
      if (found) {
        (found as any).is_read = true;
        (found as any).read_at = new Date().toISOString();
        break;
      }
    }
    revalidateOrderPaths(orderId);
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
  try {
    const { error: rpcErr } = await (supabase.rpc as any)("admin_update_order", {
      p_order_id: orderId,
      p_is_read: true,
      p_status: null,
      p_note: null,
    });

    if (rpcErr) {
      return { error: rpcErr.message };
    }
  } catch (err: any) {
    return { error: err.message || "Failed to mark order as read." };
  }

  revalidateOrderPaths(orderId);

  return { success: true, message: "Order marked as read." };
}

/**
 * Safely archives an order from active listings while preserving its row,
 * GST/tax invoices (invoices_order_id_fkey), and payment ledger.
 */
export async function archiveOrderAction(orderId: string): Promise<{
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
    const adminAuth = await verifyAdminCaller();
    if (!adminAuth.authorized) {
      return { error: adminAuth.error || "Forbidden: Administrator privileges required." };
    }
    const store = getDemoOrdersStore();
    for (const [uid, list] of store.entries()) {
      const idx = list.findIndex((o) => o.id === orderId || o.order_number === orderId);
      if (idx >= 0) {
        const ord = list[idx];
        ord.is_archived = true;
        ord.archived_at = new Date().toISOString();
        store.set(
          uid,
          list.filter((_, i) => i !== idx)
        );
        revalidateOrderPaths(ord.id || orderId, ord.order_number);
        return {
          success: true,
          message: `Order #${ord.order_number} has been archived. Financial and invoice records remain preserved.`,
        };
      }
    }
    return { error: `Order #${orderId} was not found.` };
  }

  const adminAuth = await verifyAdminCaller();
  if (!adminAuth.authorized || !adminAuth.user) {
    return { error: adminAuth.error || "Forbidden: Administrator privileges required to archive orders." };
  }
  const caller = adminAuth.user;

  let db: any = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
  const trimmedOrderId = orderId.trim();
  const lookupColumn = UUID_REGEX.test(trimmedOrderId) ? "id" : "order_number";
  let { data: currentOrder, error: fetchErr } = await db
    .from("orders")
    .select("id, order_number, notes")
    .eq(lookupColumn, trimmedOrderId)
    .maybeSingle();

  if (
    fetchErr &&
    isSupabaseServiceConfigured() &&
    String(fetchErr.message || "").toLowerCase().includes("invalid api key")
  ) {
    db = supabase;
    const retry = await db
      .from("orders")
      .select("id, order_number, notes")
      .eq(lookupColumn, trimmedOrderId)
      .maybeSingle();
    currentOrder = retry.data;
    fetchErr = retry.error;
  }

  if (fetchErr) {
    return {
      error: `Failed to fetch order: ${fetchErr.code ? `${fetchErr.code}: ` : ""}${fetchErr.message}`,
    };
  }
  if (!currentOrder) {
    return { error: "Order not found in database." };
  }

  // Prefer DB RPC admin_archive_order when migration is applied
  const { error: rpcErr } = await (supabase.rpc as any)("admin_archive_order", {
    p_order_id: currentOrder.id,
    p_note: "[archived] Order archived by admin (financial records preserved)",
  });

  if (rpcErr) {
    const msg = (rpcErr.message || "").toLowerCase();
    const isMissingMigration =
      rpcErr.code === "PGRST202" ||
      rpcErr.code === "42883" ||
      msg.includes("admin_archive_order") ||
      msg.includes("archived_at");

    if (!isMissingMigration) {
      return { error: `Failed to archive order: ${rpcErr.message}` };
    }

    if (!isSupabaseServiceConfigured()) {
      return { error: "Server service role is not configured to archive orders." };
    }

    const adminDb = createServiceClient();
    const archiveStamp = `[ARCHIVED_AT:${new Date().toISOString()}]`;
    const existingNotes = ((currentOrder as any).notes || "").trim();
    const updatedNotes = existingNotes.includes("[ARCHIVED_AT:")
      ? existingNotes
      : existingNotes
        ? `${existingNotes}\n${archiveStamp}`
        : archiveStamp;

    const { error: fallbackErr } = await (adminDb as any)
      .from("orders")
      .update({
        notes: updatedNotes,
        is_read: true,
        read_at: new Date().toISOString(),
        read_by: caller.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", currentOrder.id);

    if (fallbackErr) {
      return { error: `Failed to archive order: ${fallbackErr.message}` };
    }
  }

  revalidateOrderPaths(currentOrder.id, currentOrder.order_number);

  return {
    success: true,
    message: `Order #${currentOrder.order_number} has been archived and hidden from active listings while preserving invoice and payment records.`,
  };
}

/**
 * Safely deletes an order ONLY if no tax invoice (invoices_order_id_fkey), captured payment,
 * or return request references it. Never deletes invoices or cascades financial losses.
 */
export async function deleteOrderAction(orderId: string): Promise<{
  success?: boolean;
  message?: string;
  error?: string;
  requiresArchive?: boolean;
  invoiceNumber?: string | null;
}> {
  if (!orderId) {
    return { error: "Missing required order ID." };
  }

  const supabase = await createClient();
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    const adminAuth = await verifyAdminCaller();
    if (!adminAuth.authorized) {
      return { error: adminAuth.error || "Forbidden: Administrator privileges required." };
    }
    const store = getDemoOrdersStore();
    for (const [uid, list] of store.entries()) {
      const ord = list.find((o) => o.id === orderId || o.order_number === orderId);
      if (ord) {
        if (ord.has_invoice || ord.payment_status === "paid" || ord.payment_status === "refunded") {
          return {
            error: `Cannot permanently delete Order #${ord.order_number} because it has an associated tax invoice or payment record (${ord.invoice_number || "invoices_order_id_fkey"}). Please archive the order instead to preserve financial history.`,
            requiresArchive: true,
            invoiceNumber: ord.invoice_number || null,
          };
        }
        store.set(
          uid,
          list.filter((o) => o.id !== ord.id)
        );
        revalidateOrderPaths(ord.id, ord.order_number);
        return {
          success: true,
          message: `Order #${ord.order_number} deleted permanently.`,
        };
      }
    }
    return { error: `Order #${orderId} was not found.` };
  }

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
    return { error: "Forbidden: Administrator privileges required to delete orders." };
  }

  let db: any = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
  const trimmedOrderId = orderId.trim();
  const lookupColumn = UUID_REGEX.test(trimmedOrderId) ? "id" : "order_number";
  let { data: currentOrder, error: fetchErr } = await db
    .from("orders")
    .select(
      "id, order_number, status, payment_status, invoices(id, invoice_number, status), payments(id, kind, status), return_requests(id)"
    )
    .eq(lookupColumn, trimmedOrderId)
    .maybeSingle();

  if (
    fetchErr &&
    isSupabaseServiceConfigured() &&
    String(fetchErr.message || "").toLowerCase().includes("invalid api key")
  ) {
    db = supabase;
    const retry = await db
      .from("orders")
      .select(
        "id, order_number, status, payment_status, invoices(id, invoice_number, status), payments(id, kind, status), return_requests(id)"
      )
      .eq(lookupColumn, trimmedOrderId)
      .maybeSingle();
    currentOrder = retry.data;
    fetchErr = retry.error;
  }

  if (fetchErr) {
    return {
      error: `Failed to fetch order: ${fetchErr.code ? `${fetchErr.code}: ` : ""}${fetchErr.message}`,
    };
  }
  if (!currentOrder) {
    return { error: "Order not found in database." };
  }

  const rawInvoices = Array.isArray((currentOrder as any).invoices)
    ? (currentOrder as any).invoices
    : (currentOrder as any).invoices
      ? [(currentOrder as any).invoices]
      : [];
  const rawPayments = Array.isArray((currentOrder as any).payments)
    ? (currentOrder as any).payments
    : [];
  const rawReturns = Array.isArray((currentOrder as any).return_requests)
    ? (currentOrder as any).return_requests
    : [];

  if (rawInvoices.length > 0) {
    const invNum = rawInvoices[0]?.invoice_number || "issued invoice";
    return {
      error: `Cannot permanently delete Order #${currentOrder.order_number} because tax invoice ${invNum} references it (invoices_order_id_fkey). Archive the order instead to hide it from active listings while preserving financial records.`,
      requiresArchive: true,
      invoiceNumber: rawInvoices[0]?.invoice_number || null,
    };
  }

  const hasCapturedPayment = rawPayments.some((p: any) => p.status === "succeeded");
  if (
    hasCapturedPayment ||
    currentOrder.payment_status === "paid" ||
    currentOrder.payment_status === "partially_refunded" ||
    currentOrder.payment_status === "refunded"
  ) {
    return {
      error: `Cannot permanently delete Order #${currentOrder.order_number} because it has captured payment or refund records. Please archive the order instead to preserve audit integrity.`,
      requiresArchive: true,
    };
  }

  if (rawReturns.length > 0) {
    return {
      error: `Cannot permanently delete Order #${currentOrder.order_number} because return request records reference it. Please archive the order instead.`,
      requiresArchive: true,
    };
  }

  // Prefer DB RPC admin_delete_order when migration is applied
  const { error: rpcErr } = await (supabase.rpc as any)("admin_delete_order", {
    p_order_id: currentOrder.id,
  });

  if (rpcErr) {
    const msg = rpcErr.message || "";
    const lower = msg.toLowerCase();

    if (lower.includes("invoices_order_id_fkey") || lower.includes("tax invoice") || lower.includes("captured payment")) {
      return {
        error: msg,
        requiresArchive: true,
      };
    }

    const isMissingMigration =
      rpcErr.code === "PGRST202" ||
      rpcErr.code === "42883" ||
      lower.includes("admin_delete_order");

    if (!isMissingMigration) {
      return { error: `Failed to delete order: ${msg}` };
    }

    // Controlled fallback for orders verified to have zero invoices and zero captured payments
    if (!isSupabaseServiceConfigured()) {
      return { error: "Server service role is not configured to delete orders." };
    }

    const adminDb = createServiceClient();

    // Reverse stock/coupon reservation cleanly via admin_update_order(..., 'cancelled') if still open
    if (currentOrder.status !== "cancelled" && currentOrder.status !== "delivered") {
      const { error: cancelErr } = await (supabase.rpc as any)("admin_update_order", {
        p_order_id: currentOrder.id,
        p_is_read: true,
        p_status: "cancelled",
        p_note: "Cancelled prior to admin deletion",
      });
      if (cancelErr) {
        return { error: `Failed to release order inventory before deletion: ${cancelErr.message}` };
      }
    }

    // Re-check invoice constraint immediately before deleting
    const { data: invReCheck } = await (adminDb as any)
      .from("invoices")
      .select("id, invoice_number")
      .eq("order_id", currentOrder.id)
      .limit(1);

    if (invReCheck && invReCheck.length > 0) {
      return {
        error: `Cannot permanently delete Order #${currentOrder.order_number} because tax invoice ${invReCheck[0].invoice_number} references it (invoices_order_id_fkey). Please archive the order instead.`,
        requiresArchive: true,
        invoiceNumber: invReCheck[0].invoice_number,
      };
    }

    await (adminDb as any).from("notification_outbox").delete().eq("order_id", currentOrder.id);
    await (adminDb as any).from("coupon_redemptions").delete().eq("order_id", currentOrder.id);
    await (adminDb as any).from("order_status_history").delete().eq("order_id", currentOrder.id);
    await (adminDb as any).from("order_items").delete().eq("order_id", currentOrder.id);
    await (adminDb as any).from("payments").delete().eq("order_id", currentOrder.id);

    const { data: deletedRows, error: deleteErr } = await (adminDb as any)
      .from("orders")
      .delete()
      .eq("id", currentOrder.id)
      .select("id");

    if (deleteErr) {
      if (
        deleteErr.code === "23503" ||
        (deleteErr.message || "").toLowerCase().includes("invoices")
      ) {
        return {
          error: `Cannot permanently delete Order #${currentOrder.order_number} because an invoice or financial record references it (invoices_order_id_fkey). Please archive the order instead.`,
          requiresArchive: true,
        };
      }
      return {
        error: `Failed to delete order: ${deleteErr.code ? `${deleteErr.code}: ` : ""}${deleteErr.message}`,
      };
    }

    if (!Array.isArray(deletedRows) || deletedRows.length === 0) {
      return {
        error: `Failed to delete Order #${currentOrder.order_number} (0 rows affected; check admin DELETE RLS permissions).`,
      };
    }
  }

  revalidateOrderPaths(currentOrder.id, currentOrder.order_number);

  return {
    success: true,
    message: `Order #${currentOrder.order_number} (no financial/invoice records) has been permanently deleted.`,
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
