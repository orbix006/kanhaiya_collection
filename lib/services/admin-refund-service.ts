import { revalidatePath } from "next/cache";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { getLocalStoreData, saveLocalStoreData } from "@/lib/store";
import {
  canTransitionPaymentStatus,
  getDemoOrdersStore,
  isPaymentSettled,
  type OrderDetails,
  type OrderStatus,
  type PaymentAuditEntry,
  type PaymentStatus,
  type RefundRecord,
} from "@/lib/data/orders";
import { createRazorpayRefund, fetchRazorpayRefund } from "@/lib/razorpay";
import {
  createCorrelationId,
  logPaymentEvent,
  logSecurityAnomaly,
} from "@/lib/security/logger";
import {
  applyPaymentRateLimit,
  formatSafeError,
  sanitizeInputValue,
} from "@/lib/security/payment-guard";
import type { AuthenticatedPaymentActor, PaymentServiceResult } from "./payment-service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeRevalidate(path: string) {
  try {
    revalidatePath(path);
  } catch {
    // Non-Next CLI context
  }
}

function revalidateAdminOrderPaths(orderId: string, orderNumber?: string) {
  safeRevalidate("/admin/orders");
  safeRevalidate(`/admin/orders/${orderId}`);
  if (orderNumber) safeRevalidate(`/admin/orders/${orderNumber}`);
  safeRevalidate("/admin");
  safeRevalidate("/account/orders");
  safeRevalidate(`/account/orders/${orderId}`);
  safeRevalidate("/shop");
}

function isMissingSchemaColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return err.code === "PGRST204" || err.code === "42703" || msg.includes("column") || msg.includes("schema cache");
}

function isInvalidEnumError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "22P02" || (err.message || "").toLowerCase().includes("invalid input value for enum");
}

async function getDbClient() {
  if (isSupabaseServiceConfigured()) {
    return createServiceClient();
  }
  return await createClient();
}

function createAuditEntry(params: Omit<PaymentAuditEntry, "timestamp">): PaymentAuditEntry {
  return {
    ...params,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Synchronously validates stock availability across all items and atomically decrements
 * inventory in one non-async turn so concurrent checkouts on limited stock cannot oversell.
 */
export function tryReserveDemoInventoryForOrder(
  items: Array<{
    product_id: string | null;
    variant_id: string | null;
    quantity: number;
    product_name?: string;
  }>,
  orderMeta: { orderId: string; orderNumber: string },
  correlationId?: string
): { ok: true } | { ok: false; error: string } {
  try {
    const storeData = getLocalStoreData();
    const products = Array.isArray(storeData.products) ? [...storeData.products] : [];

    // Pass 1: Verify every line has sufficient remaining stock before mutating anything
    for (const item of items) {
      if (!item.product_id) continue;
      const prod = products.find((p) => p.id === item.product_id);
      if (!prod || !prod.is_active) {
        return {
          ok: false,
          error: `Item "${item.product_name || item.product_id}" is currently unavailable.`,
        };
      }
      if (item.variant_id && Array.isArray(prod.variants)) {
        const variant = prod.variants.find((v: any) => v.id === item.variant_id);
        const avail = Number(variant?.stock_quantity ?? 0);
        if (!variant || avail < item.quantity) {
          return {
            ok: false,
            error: `Insufficient stock for "${item.product_name || prod.name}" (${avail} remaining).`,
          };
        }
      } else {
        const avail = Number(prod.stock_quantity || 0);
        if (avail < item.quantity) {
          return {
            ok: false,
            error: `Insufficient stock for "${item.product_name || prod.name}" (${avail} remaining).`,
          };
        }
      }
    }

    // Pass 2: Commit stock reservations atomically
    for (const item of items) {
      if (!item.product_id) continue;
      const idx = products.findIndex((p) => p.id === item.product_id);
      if (idx === -1) continue;
      const prod = { ...products[idx] };
      prod.stock_quantity = Math.max(0, Number(prod.stock_quantity || 0) - item.quantity);
      prod.sold_count = Number(prod.sold_count || 0) + item.quantity;

      if (item.variant_id && Array.isArray(prod.variants)) {
        prod.variants = prod.variants.map((v: any) =>
          v.id === item.variant_id
            ? { ...v, stock_quantity: Math.max(0, Number(v.stock_quantity || 0) - item.quantity) }
            : v
        );
      }
      products[idx] = prod;
    }

    saveLocalStoreData({ ...storeData, products });

    logPaymentEvent({
      event: "inventory_reserved",
      correlationId,
      orderId: orderMeta.orderId,
      orderNumber: orderMeta.orderNumber,
      meta: { itemCount: items.length },
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to reserve inventory atomically.",
    };
  }
}

/**
 * Decrements product/variant stock in the local/demo store upon online capture or admin confirmation.
 */
export function decrementDemoInventoryForOrder(order: OrderDetails, correlationId?: string): boolean {
  if (order.stock_decremented) return false;
  try {
    const storeData = getLocalStoreData();
    const products = Array.isArray(storeData.products) ? [...storeData.products] : [];
    let modified = false;

    for (const item of order.items || []) {
      if (!item.product_id) continue;
      const idx = products.findIndex((p) => p.id === item.product_id);
      if (idx === -1) continue;
      const prod = { ...products[idx] };
      prod.stock_quantity = Math.max(0, Number(prod.stock_quantity || 0) - item.quantity);
      prod.sold_count = Number(prod.sold_count || 0) + item.quantity;

      if (item.variant_id && Array.isArray(prod.variants)) {
        prod.variants = prod.variants.map((v: any) =>
          v.id === item.variant_id
            ? { ...v, stock_quantity: Math.max(0, Number(v.stock_quantity || 0) - item.quantity) }
            : v
        );
      }

      products[idx] = prod;
      modified = true;
    }

    if (modified) {
      saveLocalStoreData({ ...storeData, products });
    }
    order.stock_decremented = true;
    order.stock_restored = false;

    logPaymentEvent({
      event: "inventory_decremented",
      correlationId,
      orderId: order.id,
      orderNumber: order.order_number,
      meta: { itemCount: order.items?.length || 0 },
    });
    return true;
  } catch (err) {
    logPaymentEvent({
      level: "warn",
      event: "inventory_decrement_error",
      correlationId,
      orderId: order.id,
      meta: { message: err instanceof Error ? err.message : "unknown_error" },
    });
    return false;
  }
}

/**
 * Idempotently restores product & variant stock when a confirmed/captured order is cancelled or refunded.
 */
export async function restoreInventoryForOrder(
  db: any | null,
  order: {
    id: string;
    order_number?: string;
    stock_decremented?: boolean;
    stock_restored?: boolean;
    items?: Array<{ product_id?: string | null; variant_id?: string | null; quantity: number }>;
    order_items?: Array<{ product_id?: string | null; variant_id?: string | null; quantity: number }>;
  },
  correlationId?: string
): Promise<boolean> {
  if (!order.stock_decremented || order.stock_restored) {
    return false;
  }

  if (!isSupabaseConfigured()) {
    try {
      const storeData = getLocalStoreData();
      const products = Array.isArray(storeData.products) ? [...storeData.products] : [];
      const items = order.items || order.order_items || [];
      let modified = false;

      for (const item of items) {
        if (!item.product_id) continue;
        const idx = products.findIndex((p) => p.id === item.product_id);
        if (idx === -1) continue;
        const prod = { ...products[idx] };
        prod.stock_quantity = Number(prod.stock_quantity || 0) + item.quantity;
        prod.sold_count = Math.max(0, Number(prod.sold_count || 0) - item.quantity);

        if (item.variant_id && Array.isArray(prod.variants)) {
          prod.variants = prod.variants.map((v: any) =>
            v.id === item.variant_id
              ? { ...v, stock_quantity: Number(v.stock_quantity || 0) + item.quantity }
              : v
          );
        }

        products[idx] = prod;
        modified = true;
      }

      if (modified) {
        saveLocalStoreData({ ...storeData, products });
      }
      order.stock_restored = true;
      logPaymentEvent({
        event: "inventory_restored",
        correlationId,
        orderId: order.id,
        orderNumber: order.order_number || null,
        meta: { restoredLines: items.length, storage: "local" },
      });
      return true;
    } catch (err) {
      logPaymentEvent({
        level: "error",
        event: "inventory_restore_error",
        correlationId,
        orderId: order.id,
        meta: { message: err instanceof Error ? err.message : "unknown_error" },
      });
      return false;
    }
  }

  if (!db) return false;

  try {
    // Re-read authoritative flags so DB trigger (migration 005) and fallback never double-restore
    const latestRes = await db
      .from("orders")
      .select("stock_decremented, stock_restored")
      .eq("id", order.id)
      .maybeSingle();

    let latest = latestRes.data;
    if (
      latestRes.error &&
      (latestRes.error.code === "42703" || latestRes.error.code === "PGRST204")
    ) {
      const safeLatest = await db
        .from("orders")
        .select("stock_decremented")
        .eq("id", order.id)
        .maybeSingle();
      latest = safeLatest.data ? { ...safeLatest.data, stock_restored: false } : null;
    }

    if (!latest?.stock_decremented || latest?.stock_restored) {
      return Boolean(latest?.stock_restored);
    }

    const { data: orderItems } = await db
      .from("order_items")
      .select("product_id, variant_id, quantity")
      .eq("order_id", order.id);

    for (const item of orderItems || []) {
      if (item.product_id) {
        const { data: prod } = await db
          .from("products")
          .select("stock_quantity, sold_count")
          .eq("id", item.product_id)
          .maybeSingle();
        if (prod) {
          await db
            .from("products")
            .update({
              stock_quantity: Number(prod.stock_quantity || 0) + Number(item.quantity || 0),
              sold_count: Math.max(0, Number(prod.sold_count || 0) - Number(item.quantity || 0)),
            })
            .eq("id", item.product_id);
        }
      }

      if (item.variant_id) {
        const { data: variant } = await db
          .from("product_variants")
          .select("stock_quantity")
          .eq("id", item.variant_id)
          .maybeSingle();
        if (variant) {
          await db
            .from("product_variants")
            .update({
              stock_quantity: Number(variant.stock_quantity || 0) + Number(item.quantity || 0),
            })
            .eq("id", item.variant_id);
        }
      }
    }

    const { error: restoreFlagErr } = await db
      .from("orders")
      .update({ stock_restored: true })
      .eq("id", order.id);
    if (
      restoreFlagErr &&
      restoreFlagErr.code !== "42703" &&
      restoreFlagErr.code !== "PGRST204"
    ) {
      console.warn("[admin-refund-service] stock_restored update warning:", restoreFlagErr.message);
    }

    logPaymentEvent({
      event: "inventory_restored",
      correlationId,
      orderId: order.id,
      orderNumber: order.order_number || null,
      meta: { restoredLines: orderItems?.length || 0, storage: "supabase" },
    });
    return true;
  } catch (err) {
    logPaymentEvent({
      level: "error",
      event: "inventory_restore_error",
      correlationId,
      orderId: order.id,
      meta: { message: err instanceof Error ? err.message : "unknown_error" },
    });
    return false;
  }
}

export interface InitiateAdminRefundInput {
  orderId: string;
  amountInr?: number;
  reason?: string;
}

/**
 * Initiates a verified full or partial refund as an administrator.
 * Validates against captured amount, prevents duplicate pending refunds,
 * and keeps status at 'pending' refund state until gateway/webhook confirms completion.
 */
export async function initiateAdminRefundService(
  adminActor: AuthenticatedPaymentActor | null,
  rawInput: InitiateAdminRefundInput,
  rateLimitIdentifier?: string
): Promise<
  PaymentServiceResult<{
    orderId: string;
    orderNumber: string;
    refund: RefundRecord;
    paymentStatus: PaymentStatus;
    fulfillmentStatus: OrderStatus;
    refundedAmountPaise: number;
    correlationId: string;
  }>
> {
  const input = sanitizeInputValue(rawInput);
  const correlationId = createCorrelationId(input?.orderId || "refund");

  if (!adminActor || !adminActor.isAdmin) {
    logSecurityAnomaly("UNAUTHORIZED_ORDER_ACCESS", {
      correlationId,
      orderId: input?.orderId,
      userId: adminActor?.userId,
      reason: "Non-admin caller attempted to initiate order refund",
    });
    return { ok: false, status: 403, error: "Forbidden: Administrator privileges required." };
  }

  const rate = applyPaymentRateLimit(
    "admin-refund",
    rateLimitIdentifier || adminActor.userId,
    10,
    60_000
  );
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      rateLimited: true,
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Too many refund requests. Please wait ${rate.retryAfterSeconds} seconds.`,
    };
  }

  const orderId = typeof input?.orderId === "string" ? input.orderId.trim() : "";
  const reason = typeof input?.reason === "string" ? input.reason.trim().slice(0, 240) : "Admin initiated refund";

  if (!orderId) {
    return { ok: false, status: 400, error: "Order ID is required to initiate a refund." };
  }

  if (!isSupabaseConfigured()) {
    const store = getDemoOrdersStore();
    let order: OrderDetails | null = null;
    for (const list of store.values()) {
      const found = list.find((o) => o.id === orderId || o.order_number === orderId);
      if (found) {
        order = found;
        break;
      }
    }

    if (!order) {
      return { ok: false, status: 404, error: "Order not found." };
    }

    if (!isPaymentSettled(order.payment_status) || order.payment_status === "refunded") {
      logSecurityAnomaly("UNUSUAL_REFUND_REQUEST", {
        correlationId,
        orderId: order.id,
        orderNumber: order.order_number,
        userId: adminActor.userId,
        reason: `Refund requested on non-refundable payment status '${order.payment_status}'`,
      });
      return {
        ok: false,
        status: 409,
        error: `Order payment must be settled ('captured'/'paid') before initiating a refund (current: '${order.payment_status}').`,
      };
    }

    const existingRecords = order.refund_records || [];
    if (existingRecords.some((r) => r.status === "pending")) {
      logSecurityAnomaly("UNUSUAL_REFUND_REQUEST", {
        correlationId,
        orderId: order.id,
        orderNumber: order.order_number,
        userId: adminActor.userId,
        reason: "Duplicate refund submission blocked while another refund is pending",
      });
      return {
        ok: false,
        status: 409,
        error: "A refund request for this order is already pending confirmation. Sync or wait for completion before initiating another.",
      };
    }

    const capturedPaise = order.amount_paise ?? Math.round(order.total * 100);
    const alreadyRefundedPaise = order.refunded_amount_paise || 0;
    const remainingPaise = capturedPaise - alreadyRefundedPaise;

    if (remainingPaise <= 0) {
      logSecurityAnomaly("UNUSUAL_REFUND_REQUEST", {
        correlationId,
        orderId: order.id,
        userId: adminActor.userId,
        reason: "Refund requested on fully refunded balance",
      });
      return { ok: false, status: 409, error: "Full captured amount has already been refunded." };
    }

    const requestedPaise =
      input.amountInr !== undefined && input.amountInr !== null
        ? Math.round(Number(input.amountInr) * 100)
        : remainingPaise;

    if (!Number.isSafeInteger(requestedPaise) || requestedPaise < 100 || requestedPaise > remainingPaise) {
      logSecurityAnomaly("UNUSUAL_REFUND_REQUEST", {
        correlationId,
        orderId: order.id,
        userId: adminActor.userId,
        reason: `Invalid or excessive refund amount ${requestedPaise} paise vs remaining ${remainingPaise} paise`,
        meta: { requestedPaise, remainingPaise, capturedPaise },
      });
      return {
        ok: false,
        status: 400,
        error: `Refund amount must be between ₹1.00 and ₹${(remainingPaise / 100).toFixed(2)}.`,
      };
    }

    const nowIso = new Date().toISOString();
    let refundRecord: RefundRecord;

    if (order.payment_method === "cod") {
      refundRecord = {
        refundId: `rfnd_cod_${Date.now()}`,
        amountPaise: requestedPaise,
        status: "processed",
        reason,
        requestedBy: adminActor.userId,
        requestedAt: nowIso,
        processedAt: nowIso,
      };
    } else {
      if (!order.razorpay_payment_id) {
        return {
          ok: false,
          status: 400,
          error: "Order is missing a verified Razorpay Payment ID.",
        };
      }

      const remoteRefund = await createRazorpayRefund({
        paymentId: order.razorpay_payment_id,
        amountPaise: requestedPaise,
        receipt: order.order_number,
        notes: {
          order_id: order.id,
          order_number: order.order_number,
          reason,
        },
        correlationId,
      });

      const resolvedStatus =
        remoteRefund.status === "processed"
          ? "processed"
          : remoteRefund.status === "failed"
            ? "failed"
            : "pending";

      refundRecord = {
        refundId: remoteRefund.id,
        amountPaise: remoteRefund.amount,
        status: resolvedStatus,
        reason,
        requestedBy: adminActor.userId,
        requestedAt: nowIso,
        processedAt: resolvedStatus === "processed" ? nowIso : null,
      };
    }

    const nextIds = Array.from(new Set([...(order.razorpay_refund_ids || []), refundRecord.refundId]));
    order.razorpay_refund_ids = nextIds;
    order.refund_records = [...existingRecords, refundRecord];

    const prevPayment = order.payment_status;
    if (refundRecord.status === "processed") {
      order.refunded_amount_paise = alreadyRefundedPaise + refundRecord.amountPaise;
      if (order.refunded_amount_paise >= capturedPaise && canTransitionPaymentStatus(prevPayment, "refunded")) {
        order.payment_status = "refunded";
        order.status = "refunded";
        order.fulfillment_status = "refunded";
        order.shipping_status = "returned";
        order.can_cancel = false;
        await restoreInventoryForOrder(null, order, correlationId);
      }
    }

    order.updated_at = nowIso;
    order.payment_audit_log = [
      ...(order.payment_audit_log || []),
      createAuditEntry({
        event: refundRecord.status === "processed" ? "admin_refund_processed" : "admin_refund_initiated",
        from_status: prevPayment,
        to_status: order.payment_status,
        actor: "admin",
        correlation_id: correlationId,
        razorpay_payment_id: order.razorpay_payment_id,
        razorpay_refund_id: refundRecord.refundId,
        note: `Admin refund ${refundRecord.status} (${(refundRecord.amountPaise / 100).toFixed(2)} INR): ${reason}`,
      }),
    ];

    logPaymentEvent({
      event: "admin_refund_initiated",
      correlationId,
      orderId: order.id,
      orderNumber: order.order_number,
      razorpayOrderId: order.razorpay_order_id,
      razorpayPaymentId: order.razorpay_payment_id,
      razorpayRefundId: refundRecord.refundId,
      userId: adminActor.userId,
      meta: { amountPaise: refundRecord.amountPaise, status: refundRecord.status },
    });

    revalidateAdminOrderPaths(order.id, order.order_number);

    return {
      ok: true,
      status: refundRecord.status === "pending" ? 202 : 200,
      data: {
        orderId: order.id,
        orderNumber: order.order_number,
        refund: refundRecord,
        paymentStatus: order.payment_status,
        fulfillmentStatus: order.status,
        refundedAmountPaise: order.refunded_amount_paise || 0,
        correlationId,
      },
    };
  }

  // Supabase remote order refund
  const db = await getDbClient();
  const lookupCol = UUID_REGEX.test(orderId) ? "id" : "order_number";
  const { data: order, error: fetchErr } = await db
    .from("orders")
    .select("*")
    .eq(lookupCol, orderId)
    .maybeSingle();

  if (fetchErr || !order) {
    return { ok: false, status: 404, error: "Order not found." };
  }

  const currentPayment = (order.payment_status || "pending") as PaymentStatus;
  if (!isPaymentSettled(currentPayment) || currentPayment === "refunded") {
    logSecurityAnomaly("UNUSUAL_REFUND_REQUEST", {
      correlationId,
      orderId: order.id,
      orderNumber: order.order_number,
      userId: adminActor.userId,
      reason: `Refund requested on invalid payment state '${currentPayment}'`,
    });
    return {
      ok: false,
      status: 409,
      error: `Order payment must be settled before refunding (current: '${currentPayment}').`,
    };
  }

  const existingRecords: RefundRecord[] = Array.isArray((order as any).refund_records)
    ? ((order as any).refund_records as RefundRecord[])
    : [];

  if (existingRecords.some((r) => r.status === "pending")) {
    logSecurityAnomaly("UNUSUAL_REFUND_REQUEST", {
      correlationId,
      orderId: order.id,
      userId: adminActor.userId,
      reason: "Concurrent/duplicate refund blocked while a refund is pending",
    });
    return {
      ok: false,
      status: 409,
      error: "A refund for this order is already pending gateway confirmation.",
    };
  }

  const capturedPaise =
    typeof (order as any).amount_paise === "number"
      ? Number((order as any).amount_paise)
      : Math.round(Number(order.total) * 100);
  const alreadyRefundedPaise = Number((order as any).refunded_amount_paise || 0);
  const remainingPaise = capturedPaise - alreadyRefundedPaise;

  if (remainingPaise <= 0) {
    return { ok: false, status: 409, error: "Full captured amount has already been refunded." };
  }

  const requestedPaise =
    input.amountInr !== undefined && input.amountInr !== null
      ? Math.round(Number(input.amountInr) * 100)
      : remainingPaise;

  if (!Number.isSafeInteger(requestedPaise) || requestedPaise < 100 || requestedPaise > remainingPaise) {
    logSecurityAnomaly("UNUSUAL_REFUND_REQUEST", {
      correlationId,
      orderId: order.id,
      userId: adminActor.userId,
      reason: `Refund amount ${requestedPaise} paise out of range [100..${remainingPaise}]`,
    });
    return {
      ok: false,
      status: 400,
      error: `Refund amount must be between ₹1.00 and ₹${(remainingPaise / 100).toFixed(2)}.`,
    };
  }

  const nowIso = new Date().toISOString();
  let refundRecord: RefundRecord;

  if (order.payment_method === "cod") {
    refundRecord = {
      refundId: `rfnd_cod_${Date.now()}`,
      amountPaise: requestedPaise,
      status: "processed",
      reason,
      requestedBy: adminActor.userId,
      requestedAt: nowIso,
      processedAt: nowIso,
    };
  } else {
    if (!order.razorpay_payment_id) {
      return { ok: false, status: 400, error: "Order has no verified Razorpay payment ID." };
    }
    const remoteRefund = await createRazorpayRefund({
      paymentId: order.razorpay_payment_id,
      amountPaise: requestedPaise,
      receipt: order.order_number,
      notes: {
        order_id: order.id,
        order_number: order.order_number,
        reason,
      },
      correlationId,
    });

    const resolvedStatus =
      remoteRefund.status === "processed"
        ? "processed"
        : remoteRefund.status === "failed"
          ? "failed"
          : "pending";

    refundRecord = {
      refundId: remoteRefund.id,
      amountPaise: remoteRefund.amount,
      status: resolvedStatus,
      reason,
      requestedBy: adminActor.userId,
      requestedAt: nowIso,
      processedAt: resolvedStatus === "processed" ? nowIso : null,
    };
  }

  const existingIds: string[] = Array.isArray((order as any).razorpay_refund_ids)
    ? (order as any).razorpay_refund_ids
    : [];
  const nextIds = Array.from(new Set([...existingIds, refundRecord.refundId]));
  const nextRecords = [...existingRecords, refundRecord];

  const isProcessedFull =
    refundRecord.status === "processed" &&
    alreadyRefundedPaise + refundRecord.amountPaise >= capturedPaise &&
    canTransitionPaymentStatus(currentPayment, "refunded");

  const nextPaymentStatus: PaymentStatus = isProcessedFull ? "refunded" : currentPayment;
  const nextFulfillment: OrderStatus = isProcessedFull
    ? "refunded"
    : (order.status as OrderStatus);
  const nextRefundedTotal =
    refundRecord.status === "processed"
      ? alreadyRefundedPaise + refundRecord.amountPaise
      : alreadyRefundedPaise;

  const existingAudit: PaymentAuditEntry[] = Array.isArray((order as any).payment_audit_log)
    ? (order as any).payment_audit_log
    : [];
  const nextAudit = [
    ...existingAudit,
    createAuditEntry({
      event: refundRecord.status === "processed" ? "admin_refund_processed" : "admin_refund_initiated",
      from_status: currentPayment,
      to_status: nextPaymentStatus,
      actor: "admin",
      correlation_id: correlationId,
      razorpay_payment_id: order.razorpay_payment_id,
      razorpay_refund_id: refundRecord.refundId,
      note: `Admin refund ${refundRecord.status} (${(refundRecord.amountPaise / 100).toFixed(2)} INR): ${reason}`,
    }),
  ];

  const patchRes = await db
    .from("orders")
    .update({
      razorpay_refund_ids: nextIds,
      refund_records: nextRecords as any,
      refunded_amount_paise: nextRefundedTotal,
      payment_status: nextPaymentStatus,
      status: nextFulfillment,
      fulfillment_status: nextFulfillment,
      ...(isProcessedFull ? { shipping_status: "returned" } : {}),
      payment_audit_log: nextAudit as any,
      updated_at: nowIso,
    })
    .eq("id", order.id);

  if (patchRes.error && (isMissingSchemaColumnError(patchRes.error) || isInvalidEnumError(patchRes.error))) {
    await db
      .from("orders")
      .update({
        payment_status: nextPaymentStatus === "refunded" ? "refunded" : "paid",
        status: nextFulfillment,
        updated_at: nowIso,
      })
      .eq("id", order.id);
  } else if (patchRes.error) {
    return { ok: false, status: 500, error: formatSafeError(patchRes.error, "Failed to save refund state.") };
  }

  if (isProcessedFull) {
    await restoreInventoryForOrder(db, order as any, correlationId);
  }

  revalidateAdminOrderPaths(order.id, order.order_number);

  return {
    ok: true,
    status: refundRecord.status === "pending" ? 202 : 200,
    data: {
      orderId: order.id,
      orderNumber: order.order_number,
      refund: refundRecord,
      paymentStatus: nextPaymentStatus,
      fulfillmentStatus: nextFulfillment,
      refundedAmountPaise: nextRefundedTotal,
      correlationId,
    },
  };
}

/**
 * Syncs a pending Razorpay refund directly against Razorpay's Refunds API.
 */
export async function syncAdminRefundStatusService(
  adminActor: AuthenticatedPaymentActor | null,
  rawInput: { orderId: string; refundId: string }
): Promise<
  PaymentServiceResult<{
    orderId: string;
    refund: RefundRecord;
    paymentStatus: PaymentStatus;
    fulfillmentStatus: OrderStatus;
    refundedAmountPaise: number;
  }>
> {
  const input = sanitizeInputValue(rawInput);
  const correlationId = createCorrelationId(input?.orderId || "refund_sync");

  if (!adminActor || !adminActor.isAdmin) {
    return { ok: false, status: 403, error: "Forbidden: Administrator privileges required." };
  }

  const orderId = (input?.orderId || "").trim();
  const refundId = (input?.refundId || "").trim();
  if (!orderId || !refundId) {
    return { ok: false, status: 400, error: "Order ID and Refund ID are required." };
  }

  const remoteRefund = await fetchRazorpayRefund(refundId, correlationId);
  if (!remoteRefund) {
    return {
      ok: false,
      status: 502,
      error: "Unable to query refund status from Razorpay gateway (check Razorpay API keys or webhook status).",
    };
  }

  const nowIso = new Date().toISOString();
  const mappedStatus =
    remoteRefund.status === "processed"
      ? "processed"
      : remoteRefund.status === "failed"
        ? "failed"
        : "pending";

  if (!isSupabaseConfigured()) {
    const store = getDemoOrdersStore();
    let order: OrderDetails | null = null;
    for (const list of store.values()) {
      const found = list.find((o) => o.id === orderId || o.order_number === orderId);
      if (found) {
        order = found;
        break;
      }
    }
    if (!order) return { ok: false, status: 404, error: "Order not found." };

    const records = [...(order.refund_records || [])];
    const idx = records.findIndex((r) => r.refundId === refundId);
    if (idx === -1) return { ok: false, status: 404, error: "Refund record not found on order." };

    const prevRecord = records[idx];
    const updatedRecord: RefundRecord = {
      ...prevRecord,
      status: mappedStatus,
      processedAt: mappedStatus === "processed" ? nowIso : prevRecord.processedAt,
    };
    records[idx] = updatedRecord;
    order.refund_records = records;

    if (mappedStatus === "processed" && prevRecord.status !== "processed") {
      order.refunded_amount_paise = (order.refunded_amount_paise || 0) + updatedRecord.amountPaise;
      const capturedPaise = order.amount_paise ?? Math.round(order.total * 100);
      if (
        order.refunded_amount_paise >= capturedPaise &&
        canTransitionPaymentStatus(order.payment_status, "refunded")
      ) {
        order.payment_status = "refunded";
        order.status = "refunded";
        order.fulfillment_status = "refunded";
        order.shipping_status = "returned";
        await restoreInventoryForOrder(null, order, correlationId);
      }
    }

    order.updated_at = nowIso;
    revalidateAdminOrderPaths(order.id, order.order_number);

    return {
      ok: true,
      status: 200,
      data: {
        orderId: order.id,
        refund: updatedRecord,
        paymentStatus: order.payment_status,
        fulfillmentStatus: order.status,
        refundedAmountPaise: order.refunded_amount_paise || 0,
      },
    };
  }

  const db = await getDbClient();
  const lookupCol = UUID_REGEX.test(orderId) ? "id" : "order_number";
  const { data: order } = await db.from("orders").select("*").eq(lookupCol, orderId).maybeSingle();
  if (!order) return { ok: false, status: 404, error: "Order not found." };

  const records: RefundRecord[] = Array.isArray((order as any).refund_records)
    ? [...((order as any).refund_records as RefundRecord[])]
    : [];
  const idx = records.findIndex((r) => r.refundId === refundId);
  if (idx === -1) return { ok: false, status: 404, error: "Refund record not found on order." };

  const prevRecord = records[idx];
  const updatedRecord: RefundRecord = {
    ...prevRecord,
    status: mappedStatus,
    processedAt: mappedStatus === "processed" ? nowIso : prevRecord.processedAt,
  };
  records[idx] = updatedRecord;

  const capturedPaise =
    typeof (order as any).amount_paise === "number"
      ? Number((order as any).amount_paise)
      : Math.round(Number(order.total) * 100);
  let nextRefundedPaise = Number((order as any).refunded_amount_paise || 0);
  let nextPaymentStatus = order.payment_status as PaymentStatus;
  let nextFulfillment = order.status as OrderStatus;

  if (mappedStatus === "processed" && prevRecord.status !== "processed") {
    nextRefundedPaise += updatedRecord.amountPaise;
    if (
      nextRefundedPaise >= capturedPaise &&
      canTransitionPaymentStatus(nextPaymentStatus, "refunded")
    ) {
      nextPaymentStatus = "refunded";
      nextFulfillment = "refunded";
    }
  }

  await db
    .from("orders")
    .update({
      refund_records: records as any,
      refunded_amount_paise: nextRefundedPaise,
      payment_status: nextPaymentStatus,
      status: nextFulfillment,
      fulfillment_status: nextFulfillment,
      ...(nextPaymentStatus === "refunded" ? { shipping_status: "returned" } : {}),
      updated_at: nowIso,
    })
    .eq("id", order.id);

  if (nextPaymentStatus === "refunded") {
    await restoreInventoryForOrder(db, order as any, correlationId);
  }

  revalidateAdminOrderPaths(order.id, order.order_number);

  return {
    ok: true,
    status: 200,
    data: {
      orderId: order.id,
      refund: updatedRecord,
      paymentStatus: nextPaymentStatus,
      fulfillmentStatus: nextFulfillment,
      refundedAmountPaise: nextRefundedPaise,
    },
  };
}

/**
 * Cancels an order as an admin, restoring inventory atomically and protecting captured payments.
 */
export async function cancelOrderByAdminService(
  adminActor: AuthenticatedPaymentActor | null,
  rawInput: { orderId: string; reason?: string; refundCapturedPayment?: boolean },
  rateLimitIdentifier?: string
): Promise<
  PaymentServiceResult<{
    orderId: string;
    orderNumber: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    inventoryRestored: boolean;
    refund?: RefundRecord;
  }>
> {
  const input = sanitizeInputValue(rawInput);
  const correlationId = createCorrelationId(input?.orderId || "cancel");

  if (!adminActor || !adminActor.isAdmin) {
    return { ok: false, status: 403, error: "Forbidden: Administrator privileges required." };
  }

  const rate = applyPaymentRateLimit(
    "admin-cancel",
    rateLimitIdentifier || adminActor.userId,
    10,
    60_000
  );
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      rateLimited: true,
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Too many cancellation requests. Wait ${rate.retryAfterSeconds}s.`,
    };
  }

  const orderId = (input?.orderId || "").trim();
  const reason = (input?.reason || "Cancelled by administrator").trim().slice(0, 240);
  if (!orderId) return { ok: false, status: 400, error: "Order ID is required." };

  if (!isSupabaseConfigured()) {
    const store = getDemoOrdersStore();
    let order: OrderDetails | null = null;
    for (const list of store.values()) {
      const found = list.find((o) => o.id === orderId || o.order_number === orderId);
      if (found) {
        order = found;
        break;
      }
    }
    if (!order) return { ok: false, status: 404, error: "Order not found." };

    if (order.status === "cancelled" || order.status === "refunded" || order.status === "delivered") {
      return {
        ok: false,
        status: 409,
        error: `Order in '${order.status}' status cannot be cancelled.`,
      };
    }

    if (isPaymentSettled(order.payment_status) && !input.refundCapturedPayment) {
      return {
        ok: false,
        status: 400,
        error:
          "This order has a captured payment. Enable refund initiation or issue a refund from the Refund Panel.",
      };
    }

    let createdRefund: RefundRecord | undefined;
    if (isPaymentSettled(order.payment_status) && input.refundCapturedPayment) {
      const refundRes = await initiateAdminRefundService(adminActor, {
        orderId: order.id,
        reason: `Order cancelled: ${reason}`,
      });
      if (!refundRes.ok || !refundRes.data) {
        return {
          ok: false,
          status: refundRes.status,
          error: refundRes.error || "Failed to initiate refund during cancellation.",
        };
      }
      createdRefund = refundRes.data.refund;
    }

    const prevStatus = order.status;
    order.status = "cancelled";
    order.fulfillment_status = "cancelled";
    order.can_cancel = false;
    if (!isPaymentSettled(order.payment_status) && canTransitionPaymentStatus(order.payment_status, "cancelled")) {
      order.payment_status = "cancelled";
    }
    order.updated_at = new Date().toISOString();

    const restored = await restoreInventoryForOrder(null, order, correlationId);
    order.payment_audit_log = [
      ...(order.payment_audit_log || []),
      createAuditEntry({
        event: "admin_order_cancelled",
        from_status: prevStatus,
        to_status: "cancelled",
        actor: "admin",
        correlation_id: correlationId,
        razorpay_refund_id: createdRefund?.refundId || null,
        note: reason,
      }),
    ];

    revalidateAdminOrderPaths(order.id, order.order_number);

    return {
      ok: true,
      status: 200,
      data: {
        orderId: order.id,
        orderNumber: order.order_number,
        status: order.status,
        paymentStatus: order.payment_status,
        inventoryRestored: restored,
        ...(createdRefund ? { refund: createdRefund } : {}),
      },
    };
  }

  const db = await getDbClient();
  const lookupCol = UUID_REGEX.test(orderId) ? "id" : "order_number";
  const { data: order } = await db.from("orders").select("*").eq(lookupCol, orderId).maybeSingle();
  if (!order) return { ok: false, status: 404, error: "Order not found." };

  if (order.status === "cancelled" || order.status === "refunded" || order.status === "delivered") {
    return {
      ok: false,
      status: 409,
      error: `Order in '${order.status}' status cannot be cancelled.`,
    };
  }

  const currentPayment = (order.payment_status || "pending") as PaymentStatus;
  if (isPaymentSettled(currentPayment) && !input.refundCapturedPayment) {
    return {
      ok: false,
      status: 400,
      error: "This order has a captured payment. Refund initiation is required before cancelling.",
    };
  }

  let createdRefund: RefundRecord | undefined;
  if (isPaymentSettled(currentPayment) && input.refundCapturedPayment) {
    const refundRes = await initiateAdminRefundService(adminActor, {
      orderId: order.id,
      reason: `Order cancelled: ${reason}`,
    });
    if (!refundRes.ok || !refundRes.data) {
      return {
        ok: false,
        status: refundRes.status,
        error: refundRes.error || "Failed to initiate refund during cancellation.",
      };
    }
    createdRefund = refundRes.data.refund;
  }

  const nextPayment =
    !isPaymentSettled(currentPayment) && canTransitionPaymentStatus(currentPayment, "cancelled")
      ? "cancelled"
      : currentPayment;

  const nowIso = new Date().toISOString();
  await db
    .from("orders")
    .update({
      status: "cancelled",
      fulfillment_status: "cancelled",
      payment_status: nextPayment,
      updated_at: nowIso,
    })
    .eq("id", order.id);

  const restored = await restoreInventoryForOrder(db, order as any, correlationId);
  revalidateAdminOrderPaths(order.id, order.order_number);

  return {
    ok: true,
    status: 200,
    data: {
      orderId: order.id,
      orderNumber: order.order_number,
      status: "cancelled",
      paymentStatus: nextPayment,
      inventoryRestored: restored,
      ...(createdRefund ? { refund: createdRefund } : {}),
    },
  };
}
