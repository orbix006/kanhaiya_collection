import { revalidatePath } from "next/cache";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { getLocalSession } from "@/lib/auth/local-auth";
import { isUserAdmin } from "@/lib/auth/role-check";
import { getUserCart, getDemoCartStore } from "@/lib/data/cart";
import { getDbOffersConfig } from "@/lib/offers/config.server";
import { validateOfferCoupon } from "@/lib/offers/engine";
import {
  isCustomCartNote,
  isCustomizationVariantName,
} from "@/lib/catalog/poshak-sizes";
import {
  getDemoOrdersStore,
  getDemoWebhookEventsStore,
  canTransitionPaymentStatus,
  isPaymentSettled,
  type AddressSnapshot,
  type OrderDetails,
  type OrderStatus,
  type PaymentAuditEntry,
  type PaymentStatus,
  type RefundRecord,
} from "@/lib/data/orders";
import {
  createCorrelationId,
  logPaymentEvent,
  logSecurityAnomaly,
  recordAndCheckRepeatedFailures,
} from "@/lib/security/logger";
import {
  decrementDemoInventoryForOrder,
  restoreInventoryForOrder,
  tryReserveDemoInventoryForOrder,
} from "./admin-refund-service";
import {
  buildRazorpayInvoiceLineItems,
  createRazorpayInvoice,
  fetchRazorpayOrderPayments,
  fetchRazorpayPayment,
  generateDevSandboxSignature,
  getPublicRazorpayKeyId,
  getRazorpayMode,
  isRazorpayConfigured,
  verifyRazorpaySignature,
  verifyWebhookSignature,
} from "@/lib/razorpay";
import {
  applyPaymentRateLimit,
  formatSafeError,
  isValidHmacHex,
  isValidRazorpayPaymentId,
  sanitizeInputValue,
  validateAddressSnapshot,
} from "@/lib/security/payment-guard";
import type { Json } from "@/lib/database.types";

const ORDER_PAYMENT_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_WEBHOOK_BYTES = 256 * 1024; // 256 KB

export interface PlaceOrderInput {
  shippingAddress: AddressSnapshot;
  billingAddress?: AddressSnapshot | null;
  useSameBilling?: boolean;
  couponCode?: string | null;
  idempotencyKey?: string;
}

export interface VerifyPaymentInput {
  orderId: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  confirmDevSandbox?: boolean;
}

export interface AuthenticatedPaymentActor {
  userId: string;
  email: string | null;
  isAdmin: boolean;
  isDemoActor: boolean;
}

export interface PaymentServiceResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  requiresAuth?: boolean;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}

function safeRevalidate(path: string, type?: "layout" | "page") {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch {
    // Standalone CLI script / non-Next execution context
  }
}

function revalidateOrderPaths(orderId?: string) {
  safeRevalidate("/cart");
  safeRevalidate("/checkout");
  safeRevalidate("/account/orders");
  if (orderId) {
    safeRevalidate(`/account/orders/${orderId}`);
  }
  safeRevalidate("/admin/orders");
  safeRevalidate("/", "layout");
}

function generateOrderNumber(): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = Math.floor(100000 + Math.random() * 900000);
  return `ORD-${dateStr}-${randomSuffix}`;
}

function createAuditEntry(
  params: Omit<PaymentAuditEntry, "timestamp">
): PaymentAuditEntry {
  return {
    ...params,
    timestamp: new Date().toISOString(),
  };
}

function isMissingSchemaColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return (
    err.code === "PGRST204" ||
    err.code === "42703" ||
    msg.includes("column") ||
    msg.includes("schema cache")
  );
}

function isInvalidEnumError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return (
    err.code === "22P02" ||
    err.code === "23514" ||
    msg.includes("invalid input value for enum") ||
    msg.includes("check constraint")
  );
}

function mapLegacyDbPaymentStatus(status: PaymentStatus): "pending" | "paid" | "failed" | "refunded" {
  switch (status) {
    case "captured":
    case "paid":
      return "paid";
    case "failed":
    case "cancelled":
      return "failed";
    case "refunded":
      return "refunded";
    case "created":
    case "pending":
    case "authorized":
    default:
      return "pending";
  }
}

/**
 * Resolves authenticated user strictly on the server.
 * Falls back to demo user ONLY when Supabase is unconfigured and NODE_ENV !== 'production'.
 */
export async function resolvePaymentActor(): Promise<AuthenticatedPaymentActor | null> {
  const supabaseReady = isSupabaseConfigured();

  if (supabaseReady) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.id) {
        let profile: { id?: string; role?: string } | null = null;
        try {
          const { data } = await supabase
            .from("profiles")
            .select("id, role")
            .eq("id", user.id)
            .maybeSingle();
          profile = data;
        } catch {
          profile = null;
        }
        return {
          userId: user.id,
          email: user.email || null,
          isAdmin: isUserAdmin(user, profile),
          isDemoActor: false,
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  // Local development auth fallback (strictly when Supabase is unconfigured and non-production)
  if (!supabaseReady && process.env.NODE_ENV !== "production") {
    try {
      const localUser = await getLocalSession();
      if (localUser?.id) {
        return {
          userId: localUser.id,
          email: localUser.email || null,
          isAdmin: localUser.role === "admin",
          isDemoActor: true,
        };
      }
    } catch {
      // Ignore outside request context
    }

    return {
      userId: "demo-user-id",
      email: "customer@example.com",
      isAdmin: false,
      isDemoActor: true,
    };
  }

  return null;
}

/**
 * Resolves the Supabase client for privileged server/webhook payment operations.
 */
async function getPrivilegedOrderClient(options: { requireServiceRole?: boolean } = {}) {
  if (isSupabaseServiceConfigured()) {
    return createServiceClient();
  }
  if (options.requireServiceRole && process.env.NODE_ENV === "production") {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is required in production for privileged payment processing."
    );
  }
  if (process.env.NODE_ENV !== "production") {
    console.warn(
      "[PaymentService] SUPABASE_SERVICE_ROLE_KEY not configured; falling back to server session client in development."
    );
  }
  return await createClient();
}

async function clearUserCart(userId: string, useServiceClient = false) {
  if (!isSupabaseConfigured()) {
    getDemoCartStore().delete(userId);
    return;
  }
  const db = useServiceClient ? await getPrivilegedOrderClient() : await createClient();
  const { error } = await db.from("cart_items").delete().eq("user_id", userId);
  if (error && useServiceClient && String(error.message || "").toLowerCase().includes("invalid api key")) {
    const sessionDb = await createClient();
    await sessionDb.from("cart_items").delete().eq("user_id", userId);
  }
}

/**
 * Updates order row in Supabase, automatically handling environments where
 * migration 004_razorpay_hardening.sql has not yet been applied.
 */
async function updateSupabaseOrderSafely(
  db: any,
  orderId: string,
  fullPatch: Record<string, unknown>,
  legacyPatch: Record<string, unknown>
) {
  const { error } = await db.from("orders").update(fullPatch).eq("id", orderId);
  if (!error) return { error: null };

  if (isMissingSchemaColumnError(error) || isInvalidEnumError(error)) {
    console.warn(
      "[PaymentService] Remote schema mismatch on fullPatch; applying compatible base update:",
      { code: error.code, message: error.message }
    );
    const { error: fallbackErr } = await db.from("orders").update(legacyPatch).eq("id", orderId);
    if (!fallbackErr) return { error: null };

    // If legacyPatch still hits a check constraint (e.g. orders_status_check), try minimal payment-only patch
    if (
      (isMissingSchemaColumnError(fallbackErr) || isInvalidEnumError(fallbackErr)) &&
      "status" in legacyPatch
    ) {
      const { status: _omitStatus, ...minimalPatch } = legacyPatch;
      const { error: minimalErr } = await db
        .from("orders")
        .update(minimalPatch)
        .eq("id", orderId);
      return { error: minimalErr };
    }
    return { error: fallbackErr };
  }

  return { error };
}

/**
 * Places a Cash on Delivery (COD) order using strict server-side pricing and stock validation.
 */
export async function createCodOrderService(
  _actor: AuthenticatedPaymentActor,
  _rawInput: PlaceOrderInput,
  _rateLimitIdentifier?: string
): Promise<PaymentServiceResult<{ orderId: string; orderNumber: string }>> {
  return {
    ok: false,
    status: 400,
    error: "Cash on Delivery is disabled. Please complete your order using Online Payment.",
  };
}

async function rejectInvalidExplicitCoupon(
  explicitCoupon: string | null,
  cart: { subtotal: number; bundle_discount?: number; applied_coupon?: unknown }
): Promise<PaymentServiceResult<never> | null> {
  if (!explicitCoupon || cart.applied_coupon) return null;
  const offersConfig = await getDbOffersConfig();
  const couponBase = Math.max(0, cart.subtotal - (cart.bundle_discount || 0));
  const couponCheck = validateOfferCoupon(explicitCoupon, couponBase, offersConfig);
  return {
    ok: false,
    status: 400,
    error:
      couponCheck.error ||
      `Promo code "${explicitCoupon.toUpperCase()}" is invalid or unavailable.`,
  };
}

/**
 * Legacy COD order placement body (disabled).
 */
async function _legacyDisabledCodFlow(
  actor: AuthenticatedPaymentActor,
  rawInput: PlaceOrderInput,
  rateLimitIdentifier?: string
): Promise<PaymentServiceResult<{ orderId: string; orderNumber: string }>> {
  const rate = applyPaymentRateLimit(
    "cod-order",
    rateLimitIdentifier || actor.userId,
    10,
    60_000
  );
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      rateLimited: true,
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Too many order requests. Please try again in ${rate.retryAfterSeconds} seconds.`,
    };
  }

  const input = sanitizeInputValue(rawInput);
  const shippingCheck = validateAddressSnapshot(input?.shippingAddress);
  if (!shippingCheck.valid) {
    return { ok: false, status: 400, error: shippingCheck.error };
  }

  const useSameBilling = input?.useSameBilling !== false;
  let effectiveBilling = shippingCheck.address;
  if (!useSameBilling && input?.billingAddress) {
    const billingCheck = validateAddressSnapshot(input.billingAddress);
    if (!billingCheck.valid) {
      return { ok: false, status: 400, error: `Billing address invalid: ${billingCheck.error}` };
    }
    effectiveBilling = billingCheck.address;
  }

  const explicitCoupon = typeof input?.couponCode === "string" ? input.couponCode.trim() : null;
  const cart = await getUserCart(actor.userId, explicitCoupon);

  if (cart.items.length === 0) {
    return {
      ok: false,
      status: 400,
      error: "Your shopping bag is empty. Please add products to continue.",
    };
  }

  const couponRejection = await rejectInvalidExplicitCoupon(explicitCoupon, cart);
  if (couponRejection) {
    return couponRejection;
  }

  for (const item of cart.items) {
    if (!item.product.is_active) {
      return {
        ok: false,
        status: 409,
        error: `Item "${item.product.name}" is currently unavailable for purchase. Please remove it from your cart.`,
      };
    }
    if (
      item.is_out_of_stock ||
      item.exceeds_stock ||
      Number(item.available_stock ?? 0) <= 0 ||
      Number(item.unit_price ?? 0) <= 0
    ) {
      return {
        ok: false,
        status: 409,
        error: `Item "${item.product.name}${item.variant ? ` (${item.variant.variant_name})` : ""}" exceeds available stock (${item.available_stock} available). Please adjust your cart.`,
      };
    }
  }

  // Server-calculated pricing (client totals/discounts/shipping are completely ignored)
  const { subtotal, shipping_fee, tax, discount, total } = cart;
  if (!Number.isFinite(total) || total <= 0) {
    return { ok: false, status: 400, error: "Calculated order total is invalid." };
  }

  const amountPaise = Math.round(total * 100);
  const orderNumber = generateOrderNumber();
  const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const nowIso = new Date().toISOString();
  const auditEntry = createAuditEntry({
    event: "cod_order_created",
    from_status: null,
    to_status: "pending",
    actor: "customer",
    note: `COD order created for INR ${(amountPaise / 100).toFixed(2)}`,
  });

  try {
    if (!isSupabaseConfigured()) {
      const reserve = tryReserveDemoInventoryForOrder(
        cart.items.map((it) => ({
          product_id: it.product_id,
          variant_id: it.variant_id,
          quantity: it.quantity,
          product_name: it.product.name,
        })),
        { orderId, orderNumber }
      );
      if (!reserve.ok) {
        return { ok: false, status: 409, error: reserve.error };
      }

      const demoOrder: OrderDetails = {
        id: orderId,
        user_id: actor.userId,
        order_number: orderNumber,
        status: "pending",
        fulfillment_status: "pending",
        shipping_status: "not_shipped",
        payment_status: "pending",
        payment_method: "cod",
        razorpay_order_id: null,
        razorpay_payment_id: null,
        razorpay_signature: null,
        razorpay_refund_ids: [],
        refunded_amount_paise: 0,
        amount_paise: amountPaise,
        currency: "INR",
        expires_at: null,
        payment_verified_at: null,
        payment_audit_log: [auditEntry],
        stock_decremented: true,
        stock_restored: false,
        subtotal,
        discount,
        shipping_fee,
        tax,
        total,
        shipping_address: shippingCheck.address,
        billing_address: effectiveBilling,
        placed_at: nowIso,
        updated_at: nowIso,
        items: cart.items.map((it) => ({
          id: `oi-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          order_id: orderId,
          product_id: it.product_id,
          variant_id: it.variant_id,
          product_name: it.product.name,
          variant_name: it.variant ? it.variant.variant_name : null,
          unit_price: it.unit_price,
          quantity: it.quantity,
          subtotal: it.subtotal,
          image_url: it.product.primary_image,
        })),
        can_cancel: true,
      };

      const ordersStore = getDemoOrdersStore();
      const userOrders = ordersStore.get(actor.userId) || [];
      userOrders.unshift(demoOrder);
      ordersStore.set(actor.userId, userOrders);

      logPaymentEvent({
        event: "cod_order_created",
        orderId: demoOrder.id,
        orderNumber: demoOrder.order_number,
        userId: actor.userId,
        meta: { amountPaise, currency: "INR" },
      });

      await clearUserCart(actor.userId);
      revalidateOrderPaths(demoOrder.id);

      return {
        ok: true,
        status: 201,
        data: { orderId: demoOrder.id, orderNumber: demoOrder.order_number },
      };
    }

    let db: any = await getPrivilegedOrderClient();
    const baseInsert = {
      user_id: actor.userId,
      order_number: orderNumber,
      status: "pending" as const,
      payment_status: "pending" as const,
      payment_method: "cod",
      subtotal,
      discount,
      shipping_fee,
      tax,
      total,
      shipping_address: shippingCheck.address as unknown as Json,
      billing_address: effectiveBilling as unknown as Json,
    };

    const hardenedInsert = {
      ...baseInsert,
      fulfillment_status: "pending" as const,
      shipping_status: "not_shipped" as const,
      amount_paise: amountPaise,
      currency: "INR",
      payment_audit_log: [auditEntry] as unknown as Json,
    };

    let insertRes = await db
      .from("orders")
      .insert(hardenedInsert)
      .select("id, order_number")
      .single();

    // If SUPABASE_SERVICE_ROLE_KEY is rejected (Invalid API key), fall back to authenticated session client
    if (
      insertRes.error &&
      String(insertRes.error.message || "").toLowerCase().includes("invalid api key")
    ) {
      console.warn(
        "[createCodOrderService] Service key rejected (Invalid API key); falling back to authenticated session client."
      );
      db = await createClient();
      insertRes = await db
        .from("orders")
        .insert(hardenedInsert)
        .select("id, order_number")
        .single();
    }

    if (insertRes.error && isMissingSchemaColumnError(insertRes.error)) {
      insertRes = await db.from("orders").insert(baseInsert).select("id, order_number").single();
    }

    if (insertRes.error || !insertRes.data) {
      console.error("[createCodOrderService] orders insert failed:", {
        code: insertRes.error?.code,
        message: insertRes.error?.message,
        details: insertRes.error?.details,
        hint: insertRes.error?.hint,
      });
      const detailMsg = insertRes.error?.message
        ? `Order creation failed: ${insertRes.error.message}${insertRes.error.code ? ` (${insertRes.error.code})` : ""}`
        : "Failed to place COD order.";
      return {
        ok: false,
        status: 500,
        error: detailMsg,
      };
    }

    const orderItemRows = cart.items.map((it) => ({
      order_id: insertRes.data.id,
      product_id: it.product_id,
      variant_id: it.variant_id,
      product_name: it.product.name,
      variant_name: it.variant ? it.variant.variant_name : null,
      unit_price: it.unit_price,
      quantity: it.quantity,
      subtotal: it.subtotal,
    }));

    let { error: itemsErr } = await db.from("order_items").insert(orderItemRows);
    if (itemsErr && isMissingSchemaColumnError(itemsErr)) {
      const legacyOrderItemRows = cart.items.map((it) => ({
        order_id: insertRes.data.id,
        product_id: it.product_id,
        product_name: it.product.name,
        unit_price: it.unit_price,
        quantity: it.quantity,
        subtotal: it.subtotal,
      }));
      const retryItems = await db.from("order_items").insert(legacyOrderItemRows);
      itemsErr = retryItems.error;
    }

    if (itemsErr) {
      console.error("[createCodOrderService] order_items insert failed:", {
        code: itemsErr.code,
        message: itemsErr.message,
        details: itemsErr.details,
        hint: itemsErr.hint,
      });
      await db.from("orders").delete().eq("id", insertRes.data.id);
      return {
        ok: false,
        status: 500,
        error: `Failed to save order items: ${itemsErr.message}${itemsErr.code ? ` (${itemsErr.code})` : ""}`,
      };
    }

    // Deduct variant-level stock safely via RPC (security definer) or direct update
    for (const item of cart.items) {
      const isCustomItem =
        isCustomizationVariantName(item.variant?.variant_name) ||
        isCustomCartNote(item.custom_size_note);
      if (item.variant_id && !isCustomItem) {
        const { error: rpcErr } = await (db.rpc as any)("decrement_variant_stock", {
          p_variant_id: item.variant_id,
          p_qty: item.quantity,
        });
        if (rpcErr) {
          const nextStock = Math.max(0, Number(item.available_stock ?? 0) - item.quantity);
          const { error: directErr } = await db
            .from("product_variants")
            .update({ stock_quantity: nextStock })
            .eq("id", item.variant_id);
          if (directErr) {
            console.warn(
              "[createCodOrderService] variant stock decrement warning:",
              directErr.message
            );
          }
        }
      }
    }

    await clearUserCart(actor.userId, true);
    revalidateOrderPaths(insertRes.data.id);

    return {
      ok: true,
      status: 201,
      data: {
        orderId: insertRes.data.id,
        orderNumber: insertRes.data.order_number,
      },
    };
  } catch (err) {
    console.error("[createCodOrderService] Error:", err);
    return {
      ok: false,
      status: 500,
      error: formatSafeError(err, "An unexpected error occurred while placing your order."),
    };
  }
}

/**
 * Creates a server-priced internal order + 1-to-1 Razorpay Order ID.
 * Never trusts client amounts, fees, discounts, or payment status.
 */
export async function createRazorpayOrderService(
  actor: AuthenticatedPaymentActor,
  rawInput: PlaceOrderInput,
  rateLimitIdentifier?: string
): Promise<
  PaymentServiceResult<{
    invoice_id: string;
    order_id: string;
    short_url: string | null;
    orderId: string;
    orderNumber: string;
    razorpayOrderId: string;
    amount: number;
    currency: "INR";
    keyId: string;
    mode: "live" | "test";
    isTestMode: boolean;
    expiresAt: string;
    prefill: {
      name: string;
      contact: string;
      email: string;
    };
  }>
> {
  const rate = applyPaymentRateLimit(
    "create-order",
    rateLimitIdentifier || actor.userId,
    10,
    60_000
  );
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      rateLimited: true,
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Too many payment initialization requests. Please wait ${rate.retryAfterSeconds} seconds.`,
    };
  }

  const input = sanitizeInputValue(rawInput);
  const shippingCheck = validateAddressSnapshot(input?.shippingAddress);
  if (!shippingCheck.valid) {
    return { ok: false, status: 400, error: shippingCheck.error };
  }

  const useSameBilling = input?.useSameBilling !== false;
  let effectiveBilling = shippingCheck.address;
  if (!useSameBilling && input?.billingAddress) {
    const billingCheck = validateAddressSnapshot(input.billingAddress);
    if (!billingCheck.valid) {
      return { ok: false, status: 400, error: `Billing address invalid: ${billingCheck.error}` };
    }
    effectiveBilling = billingCheck.address;
  }

  const explicitCoupon = typeof input?.couponCode === "string" ? input.couponCode.trim() : null;
  const cart = await getUserCart(actor.userId, explicitCoupon);

  if (cart.items.length === 0) {
    return { ok: false, status: 400, error: "Your shopping bag is empty." };
  }

  const couponRejection = await rejectInvalidExplicitCoupon(explicitCoupon, cart);
  if (couponRejection) {
    return couponRejection;
  }

  for (const item of cart.items) {
    if (!item.product.is_active) {
      return {
        ok: false,
        status: 409,
        error: `Item "${item.product.name}" is currently unavailable for purchase. Please remove it from your cart.`,
      };
    }
    if (
      item.is_out_of_stock ||
      item.exceeds_stock ||
      Number(item.available_stock ?? 0) <= 0 ||
      Number(item.unit_price ?? 0) <= 0
    ) {
      return {
        ok: false,
        status: 409,
        error: `Item "${item.product.name}" exceeds available stock (${item.available_stock} available). Please adjust your cart.`,
      };
    }
  }

  // Strictly server-calculated INR pricing converted to paise
  const { subtotal, shipping_fee, tax, discount, total } = cart;
  const amountPaise = Math.round(total * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    return {
      ok: false,
      status: 400,
      error: "Minimum payable online order total is ₹1.00.",
    };
  }

  const orderNumber = generateOrderNumber();
  const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + ORDER_PAYMENT_TTL_MS).toISOString();

  try {
    const invoiceLineItems = buildRazorpayInvoiceLineItems({
      items: cart.items.map((it) => ({
        name: it.variant
          ? `${it.product.name} (${it.variant.variant_name})`
          : it.product.name,
        unitPriceInr: it.unit_price,
        quantity: it.quantity,
      })),
      shippingFeeInr: shipping_fee,
      taxInr: tax,
      totalPayablePaise: amountPaise,
      orderNumber,
    });

    const rzpInvoice = await createRazorpayInvoice({
      amountPaise,
      currency: "INR",
      receipt: orderNumber,
      description: `Kanhaiya Collection Order ${orderNumber}`,
      customer: {
        name: shippingCheck.address.full_name,
        email: actor.email || undefined,
        contact: shippingCheck.address.phone,
      },
      lineItems: invoiceLineItems,
      smsNotify: false,
      notes: {
        user_id: actor.userId,
        order_number: orderNumber,
      },
    });

    const auditEntry = createAuditEntry({
      event: "razorpay_order_created",
      from_status: null,
      to_status: "pending",
      actor: "system",
      note: `Created Razorpay invoice ${rzpInvoice.invoice_id} (order ${rzpInvoice.order_id}) for ${amountPaise} paise`,
    });

    if (!isSupabaseConfigured()) {
      const reserve = tryReserveDemoInventoryForOrder(
        cart.items.map((it) => ({
          product_id: it.product_id,
          variant_id: it.variant_id,
          quantity: it.quantity,
          product_name: it.product.name,
        })),
        { orderId, orderNumber }
      );
      if (!reserve.ok) {
        return { ok: false, status: 409, error: reserve.error };
      }

      const demoOrder: OrderDetails = {
        id: orderId,
        user_id: actor.userId,
        order_number: orderNumber,
        status: "pending",
        fulfillment_status: "pending",
        shipping_status: "not_shipped",
        payment_status: "pending",
        payment_method: "razorpay",
        razorpay_order_id: rzpInvoice.order_id,
        razorpay_invoice_id: rzpInvoice.invoice_id,
        invoice_url: rzpInvoice.short_url,
        razorpay_payment_id: null,
        razorpay_signature: null,
        razorpay_refund_ids: [],
        refunded_amount_paise: 0,
        amount_paise: amountPaise,
        currency: "INR",
        expires_at: expiresAt,
        payment_verified_at: null,
        payment_audit_log: [auditEntry],
        stock_decremented: true,
        stock_restored: false,
        subtotal,
        discount,
        shipping_fee,
        tax,
        total,
        shipping_address: shippingCheck.address,
        billing_address: effectiveBilling,
        placed_at: nowIso,
        updated_at: nowIso,
        items: cart.items.map((it) => ({
          id: `oi-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          order_id: orderId,
          product_id: it.product_id,
          variant_id: it.variant_id,
          product_name: it.product.name,
          variant_name: it.variant ? it.variant.variant_name : null,
          unit_price: it.unit_price,
          quantity: it.quantity,
          subtotal: it.subtotal,
          image_url: it.product.primary_image,
        })),
        can_cancel: true,
      };

      const ordersStore = getDemoOrdersStore();
      const userOrders = ordersStore.get(actor.userId) || [];
      userOrders.unshift(demoOrder);
      ordersStore.set(actor.userId, userOrders);

      logPaymentEvent({
        event: "razorpay_order_created",
        orderId: demoOrder.id,
        orderNumber: demoOrder.order_number,
        razorpayOrderId: rzpInvoice.order_id,
        userId: actor.userId,
        meta: {
          invoiceId: rzpInvoice.invoice_id,
          amountPaise,
          currency: "INR",
          isTestMode: Boolean(rzpInvoice.isTestMode),
        },
      });

      return {
        ok: true,
        status: 201,
        data: {
          invoice_id: rzpInvoice.invoice_id,
          order_id: rzpInvoice.order_id,
          short_url: rzpInvoice.short_url,
          orderId: demoOrder.id,
          orderNumber: demoOrder.order_number,
          razorpayOrderId: rzpInvoice.order_id,
          amount: rzpInvoice.amount,
          currency: "INR",
          keyId: getPublicRazorpayKeyId(),
          mode: getRazorpayMode(),
          isTestMode: Boolean(rzpInvoice.isTestMode),
          expiresAt,
          prefill: {
            name: shippingCheck.address.full_name,
            contact: shippingCheck.address.phone,
            email: actor.email || "customer@example.com",
          },
        },
      };
    }

    let db: any = await getPrivilegedOrderClient();
    const baseInsert = {
      user_id: actor.userId,
      order_number: orderNumber,
      order_name: orderNumber,
      customer_name: shippingCheck.address.full_name || "Devotee",
      customer_email: actor.email || "customer@kanhaiyacollection.com",
      customer_phone: shippingCheck.address.phone || null,
      status: "pending" as const,
      payment_status: "pending" as const,
      payment_method: "online",
      razorpay_order_id: rzpInvoice.order_id,
      subtotal,
      discount_total: discount,
      coupon_discount: (cart as any).applied_coupon ? discount : 0,
      coupon_code: (cart as any).applied_coupon?.code || null,
      shipping_fee,
      tax_total: 0,
      total,
      shipping_address: shippingCheck.address as unknown as Json,
      notes: (shippingCheck.address as any).notes || null,
    };

    const hardenedInsert = {
      ...baseInsert,
      razorpay_invoice_id: rzpInvoice.invoice_id,
      invoice_url: rzpInvoice.short_url,
      fulfillment_status: "pending" as const,
      shipping_status: "not_shipped" as const,
      amount_paise: amountPaise,
      currency: "INR",
      expires_at: expiresAt,
      payment_audit_log: [auditEntry] as unknown as Json,
    };

    let insertRes = await db
      .from("orders")
      .insert(hardenedInsert)
      .select("id, order_number")
      .single();

    if (
      insertRes.error &&
      String(insertRes.error.message || "").toLowerCase().includes("invalid api key")
    ) {
      console.warn(
        "[createRazorpayOrderService] Service key rejected (Invalid API key); falling back to authenticated session client."
      );
      db = await createClient();
      insertRes = await db
        .from("orders")
        .insert(hardenedInsert)
        .select("id, order_number")
        .single();
    }

    if (insertRes.error && isMissingSchemaColumnError(insertRes.error)) {
      insertRes = await db.from("orders").insert(baseInsert).select("id, order_number").single();
    }

    if (insertRes.error || !insertRes.data) {
      console.error("[createRazorpayOrderService] orders insert failed:", {
        code: insertRes.error?.code,
        message: insertRes.error?.message,
        details: insertRes.error?.details,
        hint: insertRes.error?.hint,
      });
      return {
        ok: false,
        status: 500,
        error: insertRes.error?.message
          ? `Order initialization failed: ${insertRes.error.message}${insertRes.error.code ? ` (${insertRes.error.code})` : ""}`
          : "Failed to initialize Razorpay order.",
      };
    }

    const orderItemRows = cart.items.map((it) => ({
      order_id: insertRes.data.id,
      product_id: it.product_id,
      variant_id: it.variant_id || null,
      variant_name: it.variant ? it.variant.variant_name : null,
      product_name: it.product.name,
      sku: (it.variant as any)?.sku || (it.product as any)?.sku || "KC-ITEM",
      image_url: it.product.primary_image || null,
      unit_price: it.unit_price,
      list_price: it.unit_price,
      quantity: it.quantity,
      line_total: it.subtotal,
    }));

    let { error: itemsErr } = await db.from("order_items").insert(orderItemRows);
    if (itemsErr && isMissingSchemaColumnError(itemsErr)) {
      const legacyRows = cart.items.map((it) => ({
        order_id: insertRes.data.id,
        product_id: it.product_id,
        product_name: it.product.name,
        sku: (it.variant as any)?.sku || (it.product as any)?.sku || "KC-ITEM",
        image_url: it.product.primary_image || null,
        unit_price: it.unit_price,
        list_price: it.unit_price,
        quantity: it.quantity,
        line_total: it.subtotal,
      }));
      const retryItems = await db.from("order_items").insert(legacyRows);
      itemsErr = retryItems.error;
    }

    if (itemsErr) {
      console.error("[createRazorpayOrderService] order_items insert failed:", {
        code: itemsErr.code,
        message: itemsErr.message,
        details: itemsErr.details,
        hint: itemsErr.hint,
      });
      await db.from("orders").delete().eq("id", insertRes.data.id);
      return {
        ok: false,
        status: 500,
        error: `Failed to record order items: ${itemsErr.message}${itemsErr.code ? ` (${itemsErr.code})` : ""}`,
      };
    }

    return {
      ok: true,
      status: 201,
      data: {
        invoice_id: rzpInvoice.invoice_id,
        order_id: rzpInvoice.order_id,
        short_url: rzpInvoice.short_url,
        orderId: insertRes.data.id,
        orderNumber: insertRes.data.order_number,
        razorpayOrderId: rzpInvoice.order_id,
        amount: rzpInvoice.amount,
        currency: "INR",
        keyId: getPublicRazorpayKeyId(),
        mode: getRazorpayMode(),
        isTestMode: Boolean(rzpInvoice.isTestMode),
        expiresAt,
        prefill: {
          name: shippingCheck.address.full_name,
          contact: shippingCheck.address.phone,
          email: actor.email || "customer@example.com",
        },
      },
    };
  } catch (err: any) {
    console.error("[createRazorpayOrderService] Error:", {
      name: err?.name,
      message: err?.message,
      code: err?.code,
      statusCode: err?.statusCode,
      details: err?.details,
      hint: err?.hint,
      description: err?.error?.description,
    });
    const detailMessage =
      err?.error?.description ||
      err?.message ||
      "Failed to create online payment session.";
    return {
      ok: false,
      status: err?.statusCode || 500,
      error: detailMessage,
    };
  }
}

/**
 * Verifies a client checkout callback strictly against server-stored `razorpay_order_id`,
 * constant-time HMAC-SHA256 verification, replay guards, and Razorpay remote status check.
 */
export async function verifyRazorpayPaymentService(
  actor: AuthenticatedPaymentActor,
  rawInput: VerifyPaymentInput,
  rateLimitIdentifier?: string
): Promise<
  PaymentServiceResult<{
    orderId: string;
    orderNumber: string;
    paymentStatus: PaymentStatus;
    fulfillmentStatus: OrderStatus;
    alreadyVerified?: boolean;
    requiresCapture?: boolean;
  }>
> {
  const rate = applyPaymentRateLimit(
    "verify-payment",
    rateLimitIdentifier || actor.userId,
    15,
    60_000
  );
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      rateLimited: true,
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Too many payment verification attempts. Please wait ${rate.retryAfterSeconds} seconds.`,
    };
  }

  const input = sanitizeInputValue(rawInput);
  const orderId = typeof input?.orderId === "string" ? input.orderId.trim() : "";
  if (!orderId) {
    return { ok: false, status: 400, error: "Order ID is required for verification." };
  }

  const sandboxRequested =
    Boolean(input?.confirmDevSandbox) &&
    process.env.NODE_ENV !== "production" &&
    !isRazorpayConfigured();

  try {
    if (!isSupabaseConfigured()) {
      const ordersStore = getDemoOrdersStore();
      const userOrders = ordersStore.get(actor.userId) || [];
      const order = userOrders.find((o) => o.id === orderId);

      if (!order) {
        return { ok: false, status: 403, error: "Order not found or access denied." };
      }

      if (!order.razorpay_order_id) {
        return { ok: false, status: 400, error: "Order is not associated with a Razorpay session." };
      }

      // Never trust client razorpayOrderId: validate against server-stored razorpay_order_id
      if (input?.razorpayOrderId && input.razorpayOrderId.trim() !== order.razorpay_order_id) {
        return { ok: false, status: 400, error: "Mismatched Razorpay order identifier." };
      }

      const serverRazorpayOrderId = order.razorpay_order_id;
      const effectivePaymentId = sandboxRequested
        ? `pay_test_${Date.now()}`
        : (input?.razorpayPaymentId || "").trim();
      const effectiveSignature = sandboxRequested
        ? generateDevSandboxSignature(serverRazorpayOrderId, effectivePaymentId)
        : (input?.razorpaySignature || "").trim();

      if (!sandboxRequested) {
        if (!isValidRazorpayPaymentId(effectivePaymentId) || !isValidHmacHex(effectiveSignature)) {
          return {
            ok: false,
            status: 400,
            error: "Malformed or missing payment verification credentials.",
          };
        }
      }

      // Replay / Idempotency protection
      if (isPaymentSettled(order.payment_status)) {
        if (order.razorpay_payment_id === effectivePaymentId) {
          return {
            ok: true,
            status: 200,
            data: {
              orderId: order.id,
              orderNumber: order.order_number,
              paymentStatus: order.payment_status,
              fulfillmentStatus: order.status,
              alreadyVerified: true,
            },
          };
        }
        return {
          ok: false,
          status: 409,
          error: "Order payment has already been settled under a different transaction.",
        };
      }

      // HMAC verification using strictly server-stored razorpay_order_id
      const isValidSig = verifyRazorpaySignature({
        razorpayOrderId: serverRazorpayOrderId,
        razorpayPaymentId: effectivePaymentId,
        razorpaySignature: effectiveSignature,
      });

      if (!isValidSig) {
        const correlationId = createCorrelationId(order.id);
        if (canTransitionPaymentStatus(order.payment_status, "failed")) {
          order.payment_status = "failed";
        }
        order.updated_at = new Date().toISOString();
        order.payment_audit_log = [
          ...(order.payment_audit_log || []),
          createAuditEntry({
            event: "signature_verification_failed",
            from_status: order.payment_status,
            to_status: "failed",
            actor: "system",
            correlation_id: correlationId,
            razorpay_payment_id: effectivePaymentId,
            note: "Invalid Razorpay HMAC signature",
          }),
        ];
        logSecurityAnomaly("INVALID_HMAC_SIGNATURE", {
          correlationId,
          orderId: order.id,
          orderNumber: order.order_number,
          razorpayOrderId: serverRazorpayOrderId,
          razorpayPaymentId: effectivePaymentId,
          userId: actor.userId,
          reason: "Checkout callback signature failed HMAC-SHA256 verification",
        });
        recordAndCheckRepeatedFailures(`verify:${order.id}`, {
          correlationId,
          orderId: order.id,
          razorpayOrderId: serverRazorpayOrderId,
          razorpayPaymentId: effectivePaymentId,
          reason: "invalid_signature",
        });
        return {
          ok: false,
          status: 400,
          error: "Payment signature verification failed. Tampered payment data rejected.",
        };
      }

      const verifyCorrelationId = createCorrelationId(order.id);

      // Check gateway status when live/test Razorpay credentials exist
      let gatewayStatus: "authorized" | "captured" = "captured";
      let gatewayMethod: string | null = order.payment_method || "razorpay";
      let gatewayFeePaise: number | null = null;
      let gatewayTaxPaise: number | null = null;
      let gatewayCapturedAt: string | null = new Date().toISOString();

      if (!sandboxRequested && isRazorpayConfigured()) {
        const remotePayment = await fetchRazorpayPayment(effectivePaymentId, verifyCorrelationId);
        if (!remotePayment) {
          return {
            ok: false,
            status: 502,
            error: "Unable to confirm payment status with Razorpay gateway. Please retry.",
          };
        }
        const expectedPaise = order.amount_paise ?? Math.round(order.total * 100);
        if (
          remotePayment.order_id !== serverRazorpayOrderId ||
          remotePayment.currency !== (order.currency || "INR") ||
          remotePayment.amount !== expectedPaise
        ) {
          logSecurityAnomaly("PAYMENT_AMOUNT_MISMATCH", {
            correlationId: verifyCorrelationId,
            orderId: order.id,
            razorpayOrderId: serverRazorpayOrderId,
            razorpayPaymentId: effectivePaymentId,
            reason: `Gateway reported ${remotePayment.amount} ${remotePayment.currency}, expected ${expectedPaise} ${order.currency || "INR"}`,
          });
          return {
            ok: false,
            status: 400,
            error: "Payment details mismatch with server order amount or currency.",
          };
        }
        gatewayMethod = remotePayment.method || gatewayMethod;
        gatewayFeePaise = remotePayment.fee ?? null;
        gatewayTaxPaise = remotePayment.tax ?? null;
        gatewayCapturedAt = remotePayment.created_at
          ? new Date(remotePayment.created_at * 1000).toISOString()
          : gatewayCapturedAt;

        if (remotePayment.status === "failed") {
          order.payment_status = "failed";
          recordAndCheckRepeatedFailures(`verify:${order.id}`, {
            correlationId: verifyCorrelationId,
            orderId: order.id,
            razorpayOrderId: serverRazorpayOrderId,
            razorpayPaymentId: effectivePaymentId,
            reason: "gateway_failed",
          });
          return { ok: false, status: 400, error: "Payment failed at payment gateway." };
        }
        if (remotePayment.status === "authorized") {
          gatewayStatus = "authorized";
        } else if (remotePayment.status !== "captured") {
          return {
            ok: false,
            status: 409,
            error: `Payment is currently in '${remotePayment.status}' state and cannot be fulfilled yet.`,
          };
        }
      }

      const nowIso = new Date().toISOString();
      order.razorpay_payment_id = effectivePaymentId;
      order.razorpay_signature = effectiveSignature;
      order.gateway_payment_method = gatewayMethod;
      order.gateway_fee_paise = gatewayFeePaise;
      order.gateway_tax_paise = gatewayTaxPaise;
      order.updated_at = nowIso;

      if (gatewayStatus === "authorized") {
        const prev = order.payment_status;
        order.payment_status = "authorized";
        order.payment_audit_log = [
          ...(order.payment_audit_log || []),
          createAuditEntry({
            event: "payment_authorized",
            from_status: prev,
            to_status: "authorized",
            actor: "customer",
            correlation_id: verifyCorrelationId,
            razorpay_payment_id: effectivePaymentId,
            note: "Authorized via checkout verification; awaiting capture before fulfillment.",
          }),
        ];
        logPaymentEvent({
          event: "payment_authorized",
          correlationId: verifyCorrelationId,
          orderId: order.id,
          orderNumber: order.order_number,
          razorpayOrderId: serverRazorpayOrderId,
          razorpayPaymentId: effectivePaymentId,
          meta: { method: gatewayMethod },
        });
        return {
          ok: true,
          status: 200,
          data: {
            orderId: order.id,
            orderNumber: order.order_number,
            paymentStatus: "authorized",
            fulfillmentStatus: order.status,
            requiresCapture: true,
          },
        };
      }

      const previousStatus = order.payment_status;
      order.payment_status = "captured";
      order.status = "confirmed";
      order.fulfillment_status = "confirmed";
      order.payment_verified_at = nowIso;
      order.captured_at = gatewayCapturedAt || nowIso;
      order.can_cancel = false;
      decrementDemoInventoryForOrder(order, verifyCorrelationId);
      order.payment_audit_log = [
        ...(order.payment_audit_log || []),
        createAuditEntry({
          event: "payment_captured_verified",
          from_status: previousStatus,
          to_status: "captured",
          actor: "customer",
          correlation_id: verifyCorrelationId,
          razorpay_payment_id: effectivePaymentId,
        }),
      ];

      logPaymentEvent({
        event: "payment_captured",
        correlationId: verifyCorrelationId,
        orderId: order.id,
        orderNumber: order.order_number,
        razorpayOrderId: serverRazorpayOrderId,
        razorpayPaymentId: effectivePaymentId,
        meta: {
          amountPaise: order.amount_paise ?? Math.round(order.total * 100),
          method: gatewayMethod,
          feePaise: gatewayFeePaise,
          taxPaise: gatewayTaxPaise,
        },
      });

      await clearUserCart(actor.userId);
      revalidateOrderPaths(order.id);

      return {
        ok: true,
        status: 200,
        data: {
          orderId: order.id,
          orderNumber: order.order_number,
          paymentStatus: "captured",
          fulfillmentStatus: "confirmed",
        },
      };
    }

    // Supabase DB verification path
    let db: any = await getPrivilegedOrderClient();
    let { data: order, error: fetchErr } = await db
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .eq("user_id", actor.userId)
      .maybeSingle();

    if (
      fetchErr &&
      String(fetchErr.message || "").toLowerCase().includes("invalid api key")
    ) {
      console.warn(
        "[verifyRazorpayPaymentService] Service key rejected (Invalid API key); falling back to authenticated session client."
      );
      db = await createClient();
      const retryFetch = await db
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .eq("user_id", actor.userId)
        .maybeSingle();
      order = retryFetch.data;
      fetchErr = retryFetch.error;
    }

    if (fetchErr || !order) {
      if (fetchErr) {
        console.error("[verifyRazorpayPaymentService] Order fetch failed:", fetchErr);
      }
      return {
        ok: false,
        status: fetchErr ? 500 : 403,
        error: fetchErr?.message
          ? `Order lookup failed: ${fetchErr.message}${fetchErr.code ? ` (${fetchErr.code})` : ""}`
          : "Order not found or unauthorized.",
      };
    }

    if (!order.razorpay_order_id) {
      return { ok: false, status: 400, error: "Order does not have a valid Razorpay order." };
    }

    if (input?.razorpayOrderId && input.razorpayOrderId.trim() !== order.razorpay_order_id) {
      return { ok: false, status: 400, error: "Mismatched Razorpay order identifier." };
    }

    const serverRazorpayOrderId = order.razorpay_order_id;
    const effectivePaymentId = sandboxRequested
      ? `pay_test_${Date.now()}`
      : (input?.razorpayPaymentId || "").trim();
    const effectiveSignature = sandboxRequested
      ? generateDevSandboxSignature(serverRazorpayOrderId, effectivePaymentId)
      : (input?.razorpaySignature || "").trim();

    if (!sandboxRequested) {
      if (!isValidRazorpayPaymentId(effectivePaymentId) || !isValidHmacHex(effectiveSignature)) {
        return {
          ok: false,
          status: 400,
          error: "Malformed or missing payment verification details.",
        };
      }
    }

    const currentPaymentStatus = (order.payment_status || "pending") as PaymentStatus;
    const currentAuditLog = Array.isArray((order as any).payment_audit_log)
      ? ((order as any).payment_audit_log as PaymentAuditEntry[])
      : [];

    // Replay / Idempotency protection
    if (isPaymentSettled(currentPaymentStatus)) {
      if (order.razorpay_payment_id === effectivePaymentId) {
        return {
          ok: true,
          status: 200,
          data: {
            orderId: order.id,
            orderNumber: order.order_number,
            paymentStatus: currentPaymentStatus,
            fulfillmentStatus: order.status as OrderStatus,
            alreadyVerified: true,
          },
        };
      }
      return {
        ok: false,
        status: 409,
        error: "Order payment is already settled under a different payment ID.",
      };
    }

    // Cryptographic HMAC-SHA256 verification using strictly server-stored razorpay_order_id
    const isValidSig = verifyRazorpaySignature({
      razorpayOrderId: serverRazorpayOrderId,
      razorpayPaymentId: effectivePaymentId,
      razorpaySignature: effectiveSignature,
    });

    if (!isValidSig) {
      const correlationId = createCorrelationId(order.id);
      const failLog = [
        ...currentAuditLog,
        createAuditEntry({
          event: "signature_verification_failed",
          from_status: currentPaymentStatus,
          to_status: "failed",
          actor: "system",
          correlation_id: correlationId,
          razorpay_payment_id: effectivePaymentId,
          note: "Invalid Razorpay HMAC signature rejected",
        }),
      ];

      await updateSupabaseOrderSafely(
        db,
        order.id,
        {
          payment_status: "failed",
          payment_audit_log: failLog,
          updated_at: new Date().toISOString(),
        },
        {
          payment_status: "failed",
          updated_at: new Date().toISOString(),
        }
      );

      logSecurityAnomaly("INVALID_HMAC_SIGNATURE", {
        correlationId,
        orderId: order.id,
        orderNumber: order.order_number,
        razorpayOrderId: serverRazorpayOrderId,
        razorpayPaymentId: effectivePaymentId,
        userId: actor.userId,
        reason: "Checkout callback signature failed HMAC-SHA256 verification",
      });
      recordAndCheckRepeatedFailures(`verify:${order.id}`, {
        correlationId,
        orderId: order.id,
        razorpayOrderId: serverRazorpayOrderId,
        razorpayPaymentId: effectivePaymentId,
        reason: "invalid_signature",
      });

      return {
        ok: false,
        status: 400,
        error: "Payment verification failed: Invalid cryptographic signature. Transaction rejected.",
      };
    }

    const verifyCorrelationId = createCorrelationId(order.id);
    // Authoritative gateway cross-check when Razorpay keys are configured
    let gatewayStatus: "authorized" | "captured" = "captured";
    let gatewayMethod: string | null = order.payment_method || "razorpay";
    let gatewayFeePaise: number | null = null;
    let gatewayTaxPaise: number | null = null;
    let gatewayCapturedAt: string | null = new Date().toISOString();

    if (!sandboxRequested && isRazorpayConfigured()) {
      const remotePayment = await fetchRazorpayPayment(effectivePaymentId, verifyCorrelationId);
      if (!remotePayment) {
        return {
          ok: false,
          status: 502,
          error: "Unable to verify transaction directly with Razorpay. Please retry.",
        };
      }

      const expectedPaise =
        typeof (order as any).amount_paise === "number"
          ? (order as any).amount_paise
          : Math.round(Number(order.total) * 100);
      const expectedCurrency = ((order as any).currency as string) || "INR";

      if (
        remotePayment.order_id !== serverRazorpayOrderId ||
        remotePayment.currency !== expectedCurrency ||
        remotePayment.amount !== expectedPaise
      ) {
        logSecurityAnomaly("PAYMENT_AMOUNT_MISMATCH", {
          correlationId: verifyCorrelationId,
          orderId: order.id,
          razorpayOrderId: serverRazorpayOrderId,
          razorpayPaymentId: effectivePaymentId,
          reason: `Gateway reported ${remotePayment.amount} ${remotePayment.currency}, expected ${expectedPaise} ${expectedCurrency}`,
        });
        return {
          ok: false,
          status: 400,
          error: "Payment details mismatch with server order amount or currency.",
        };
      }

      gatewayMethod = remotePayment.method || gatewayMethod;
      gatewayFeePaise = remotePayment.fee ?? null;
      gatewayTaxPaise = remotePayment.tax ?? null;
      gatewayCapturedAt = remotePayment.created_at
        ? new Date(remotePayment.created_at * 1000).toISOString()
        : gatewayCapturedAt;

      if (remotePayment.status === "failed") {
        await updateSupabaseOrderSafely(
          db,
          order.id,
          { payment_status: "failed", updated_at: new Date().toISOString() },
          { payment_status: "failed", updated_at: new Date().toISOString() }
        );
        recordAndCheckRepeatedFailures(`verify:${order.id}`, {
          correlationId: verifyCorrelationId,
          orderId: order.id,
          razorpayOrderId: serverRazorpayOrderId,
          razorpayPaymentId: effectivePaymentId,
          reason: "gateway_failed",
        });
        return { ok: false, status: 400, error: "Payment failed at Razorpay gateway." };
      }

      if (remotePayment.status === "authorized") {
        gatewayStatus = "authorized";
      } else if (remotePayment.status !== "captured") {
        return {
          ok: false,
          status: 409,
          error: `Payment status is '${remotePayment.status}'; awaiting capture before order confirmation.`,
        };
      }
    }

    const nowIso = new Date().toISOString();

    if (gatewayStatus === "authorized") {
      const authLog = [
        ...currentAuditLog,
        createAuditEntry({
          event: "payment_authorized",
          from_status: currentPaymentStatus,
          to_status: "authorized",
          actor: "customer",
          correlation_id: verifyCorrelationId,
          razorpay_payment_id: effectivePaymentId,
          note: "Payment authorized; awaiting capture.",
        }),
      ];

      const { error: authErr } = await updateSupabaseOrderSafely(
        db,
        order.id,
        {
          payment_status: "authorized",
          razorpay_payment_id: effectivePaymentId,
          razorpay_signature: effectiveSignature,
          gateway_payment_method: gatewayMethod,
          payment_audit_log: authLog,
          updated_at: nowIso,
        },
        {
          payment_status: "pending",
          razorpay_payment_id: effectivePaymentId,
          razorpay_signature: effectiveSignature,
          updated_at: nowIso,
        }
      );

      if (authErr) {
        return {
          ok: false,
          status: 500,
          error: formatSafeError(authErr, "Failed to update authorized payment state."),
        };
      }

      logPaymentEvent({
        event: "payment_authorized",
        correlationId: verifyCorrelationId,
        orderId: order.id,
        orderNumber: order.order_number,
        razorpayOrderId: serverRazorpayOrderId,
        razorpayPaymentId: effectivePaymentId,
        meta: { method: gatewayMethod },
      });

      return {
        ok: true,
        status: 200,
        data: {
          orderId: order.id,
          orderNumber: order.order_number,
          paymentStatus: "authorized",
          fulfillmentStatus: order.status as OrderStatus,
          requiresCapture: true,
        },
      };
    }

    const capturedLog = [
      ...currentAuditLog,
      createAuditEntry({
        event: "payment_captured_verified",
        from_status: currentPaymentStatus,
        to_status: "captured",
        actor: "customer",
        correlation_id: verifyCorrelationId,
        razorpay_payment_id: effectivePaymentId,
      }),
    ];

    const nextFulfillmentStatus: OrderStatus =
      order.status === "pending" ? "confirmed" : (order.status as OrderStatus);

    const { error: updateErr } = await updateSupabaseOrderSafely(
      db,
      order.id,
      {
        payment_status: "captured",
        status: nextFulfillmentStatus,
        fulfillment_status: nextFulfillmentStatus,
        razorpay_payment_id: effectivePaymentId,
        razorpay_signature: effectiveSignature,
        gateway_payment_method: gatewayMethod,
        gateway_fee_paise: gatewayFeePaise,
        gateway_tax_paise: gatewayTaxPaise,
        captured_at: gatewayCapturedAt || nowIso,
        payment_verified_at: nowIso,
        payment_audit_log: capturedLog,
        updated_at: nowIso,
      },
      {
        payment_status: "paid",
        status: nextFulfillmentStatus,
        razorpay_payment_id: effectivePaymentId,
        razorpay_signature: effectiveSignature,
        updated_at: nowIso,
      }
    );

    if (updateErr) {
      console.error("[verifyRazorpayPaymentService] Order update failed:", {
        code: (updateErr as any)?.code,
        message: (updateErr as any)?.message,
        details: (updateErr as any)?.details,
        hint: (updateErr as any)?.hint,
      });
      const errMsg = (updateErr as any)?.message;
      const errCode = (updateErr as any)?.code;
      return {
        ok: false,
        status: 500,
        error: errMsg
          ? `Order confirmation failed: ${errMsg}${errCode ? ` (${errCode})` : ""}`
          : formatSafeError(updateErr, "Failed to confirm order payment."),
      };
    }

    // Best-effort non-fatal record in public.payments using real schema columns
    try {
      await db.from("payments").insert({
        order_id: order.id,
        provider: "razorpay",
        kind: "payment",
        provider_order_id: serverRazorpayOrderId,
        provider_payment_id: effectivePaymentId,
        amount: Number(order.total || 0),
        currency: "INR",
        status: "captured",
        method: gatewayMethod || "online",
        captured_at: gatewayCapturedAt || nowIso,
      });
    } catch {
      // Non-fatal if payments table has stricter RLS or constraints
    }

    logPaymentEvent({
      event: "payment_captured",
      correlationId: verifyCorrelationId,
      orderId: order.id,
      orderNumber: order.order_number,
      razorpayOrderId: serverRazorpayOrderId,
      razorpayPaymentId: effectivePaymentId,
      meta: { method: gatewayMethod, feePaise: gatewayFeePaise, taxPaise: gatewayTaxPaise },
    });

    if (order.user_id) {
      await clearUserCart(order.user_id, true);
    }
    revalidateOrderPaths(order.id);

    return {
      ok: true,
      status: 200,
      data: {
        orderId: order.id,
        orderNumber: order.order_number,
        paymentStatus: "captured",
        fulfillmentStatus: nextFulfillmentStatus,
      },
    };
  } catch (err) {
    console.error("[verifyRazorpayPaymentService] Error:", err);
    return {
      ok: false,
      status: 500,
      error: formatSafeError(err, "Payment verification encountered an unexpected error."),
    };
  }
}

/**
 * Queries Razorpay directly to reconcile an uncertain/pending order payment
 * (e.g., browser closed or response timed out after payment).
 */
export async function reconcileOrderPaymentService(
  actor: AuthenticatedPaymentActor,
  rawOrderId: string,
  rateLimitIdentifier?: string
): Promise<
  PaymentServiceResult<{
    orderId: string;
    orderNumber: string;
    reconciled: boolean;
    paymentStatus: PaymentStatus;
    fulfillmentStatus: OrderStatus;
    razorpayPaymentId: string | null;
    note: string;
  }>
> {
  const rate = applyPaymentRateLimit(
    "reconcile-payment",
    rateLimitIdentifier || actor.userId,
    15,
    60_000
  );
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      rateLimited: true,
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Too many reconciliation requests. Please wait ${rate.retryAfterSeconds} seconds.`,
    };
  }

  const orderId = typeof rawOrderId === "string" ? sanitizeInputValue(rawOrderId).trim() : "";
  if (!orderId) {
    return { ok: false, status: 400, error: "Order ID is required." };
  }

  try {
    if (!isSupabaseConfigured()) {
      const ordersStore = getDemoOrdersStore();
      let matchedOrder: OrderDetails | null = null;
      for (const [, list] of ordersStore.entries()) {
        const found = list.find((o) => o.id === orderId);
        if (found) {
          matchedOrder = found;
          break;
        }
      }

      if (!matchedOrder || (!actor.isAdmin && matchedOrder.user_id !== actor.userId)) {
        return { ok: false, status: 403, error: "Order not found or unauthorized." };
      }

      if (
        !["online", "razorpay"].includes(
          String(matchedOrder.payment_method || "").toLowerCase()
        ) ||
        !matchedOrder.razorpay_order_id
      ) {
        return {
          ok: true,
          status: 200,
          data: {
            orderId: matchedOrder.id,
            orderNumber: matchedOrder.order_number,
            reconciled: false,
            paymentStatus: matchedOrder.payment_status,
            fulfillmentStatus: matchedOrder.status,
            razorpayPaymentId: matchedOrder.razorpay_payment_id,
            note: "Not a Razorpay order.",
          },
        };
      }

      if (
        isPaymentSettled(matchedOrder.payment_status) ||
        matchedOrder.payment_status === "refunded" ||
        matchedOrder.payment_status === "cancelled"
      ) {
        return {
          ok: true,
          status: 200,
          data: {
            orderId: matchedOrder.id,
            orderNumber: matchedOrder.order_number,
            reconciled: false,
            paymentStatus: matchedOrder.payment_status,
            fulfillmentStatus: matchedOrder.status,
            razorpayPaymentId: matchedOrder.razorpay_payment_id,
            note: "Order is already in a finalized payment state.",
          },
        };
      }

      const remote = await fetchRazorpayOrderPayments(matchedOrder.razorpay_order_id);
      const expectedPaise = matchedOrder.amount_paise ?? Math.round(matchedOrder.total * 100);
      const expectedCurrency = matchedOrder.currency || "INR";

      const captured = remote.payments.find(
        (p) =>
          p.status === "captured" &&
          p.currency === expectedCurrency &&
          p.amount === expectedPaise
      );

      if (captured) {
        const prev = matchedOrder.payment_status;
        matchedOrder.payment_status = "captured";
        matchedOrder.status = matchedOrder.status === "pending" ? "confirmed" : matchedOrder.status;
        matchedOrder.fulfillment_status = matchedOrder.status;
        matchedOrder.razorpay_payment_id = captured.id;
        matchedOrder.payment_verified_at = new Date().toISOString();
        matchedOrder.updated_at = new Date().toISOString();
        matchedOrder.can_cancel = false;
        matchedOrder.stock_decremented = true;
        matchedOrder.payment_audit_log = [
          ...(matchedOrder.payment_audit_log || []),
          createAuditEntry({
            event: "reconciliation_captured",
            from_status: prev,
            to_status: "captured",
            actor: "reconciliation",
            razorpay_payment_id: captured.id,
          }),
        ];
        await clearUserCart(matchedOrder.user_id);
        revalidateOrderPaths(matchedOrder.id);

        return {
          ok: true,
          status: 200,
          data: {
            orderId: matchedOrder.id,
            orderNumber: matchedOrder.order_number,
            reconciled: true,
            paymentStatus: "captured",
            fulfillmentStatus: matchedOrder.status,
            razorpayPaymentId: captured.id,
            note: "Payment confirmed via Razorpay reconciliation.",
          },
        };
      }

      const authorized = remote.payments.find(
        (p) =>
          p.status === "authorized" &&
          p.currency === expectedCurrency &&
          p.amount === expectedPaise
      );
      if (authorized && canTransitionPaymentStatus(matchedOrder.payment_status, "authorized")) {
        const prev = matchedOrder.payment_status;
        matchedOrder.payment_status = "authorized";
        matchedOrder.razorpay_payment_id = authorized.id;
        matchedOrder.updated_at = new Date().toISOString();
        matchedOrder.payment_audit_log = [
          ...(matchedOrder.payment_audit_log || []),
          createAuditEntry({
            event: "reconciliation_authorized",
            from_status: prev,
            to_status: "authorized",
            actor: "reconciliation",
            razorpay_payment_id: authorized.id,
          }),
        ];
        return {
          ok: true,
          status: 200,
          data: {
            orderId: matchedOrder.id,
            orderNumber: matchedOrder.order_number,
            reconciled: true,
            paymentStatus: "authorized",
            fulfillmentStatus: matchedOrder.status,
            razorpayPaymentId: authorized.id,
            note: "Payment authorized at gateway; awaiting capture.",
          },
        };
      }

      // Check expiration only if no valid capture/authorization exists
      if (
        matchedOrder.expires_at &&
        new Date(matchedOrder.expires_at).getTime() < Date.now() &&
        canTransitionPaymentStatus(matchedOrder.payment_status, "cancelled")
      ) {
        const prev = matchedOrder.payment_status;
        matchedOrder.payment_status = "cancelled";
        matchedOrder.status = "cancelled";
        matchedOrder.fulfillment_status = "cancelled";
        matchedOrder.can_cancel = false;
        matchedOrder.updated_at = new Date().toISOString();
        await restoreInventoryForOrder(null, matchedOrder);
        matchedOrder.payment_audit_log = [
          ...(matchedOrder.payment_audit_log || []),
          createAuditEntry({
            event: "reconciliation_expired",
            from_status: prev,
            to_status: "cancelled",
            actor: "reconciliation",
            note: "Unpaid payment session expired without capture",
          }),
        ];
        return {
          ok: true,
          status: 200,
          data: {
            orderId: matchedOrder.id,
            orderNumber: matchedOrder.order_number,
            reconciled: true,
            paymentStatus: "cancelled",
            fulfillmentStatus: "cancelled",
            razorpayPaymentId: null,
            note: "Unpaid checkout session expired.",
          },
        };
      }

      return {
        ok: true,
        status: 200,
        data: {
          orderId: matchedOrder.id,
          orderNumber: matchedOrder.order_number,
          reconciled: false,
          paymentStatus: matchedOrder.payment_status,
          fulfillmentStatus: matchedOrder.status,
          razorpayPaymentId: matchedOrder.razorpay_payment_id,
          note: "Payment still pending at gateway.",
        },
      };
    }

    // Supabase DB reconciliation
    const db = await getPrivilegedOrderClient();
    const { data: order, error } = await db
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    if (error || !order || (!actor.isAdmin && order.user_id !== actor.userId)) {
      return { ok: false, status: 403, error: "Order not found or unauthorized." };
    }

    const currentPayment = (order.payment_status || "pending") as PaymentStatus;
    const currentFulfillment = (order.status || "pending") as OrderStatus;

    if (
      !["online", "razorpay"].includes(
        String(order.payment_method || "").toLowerCase()
      ) ||
      !order.razorpay_order_id
    ) {
      return {
        ok: true,
        status: 200,
        data: {
          orderId: order.id,
          orderNumber: order.order_number,
          reconciled: false,
          paymentStatus: currentPayment,
          fulfillmentStatus: currentFulfillment,
          razorpayPaymentId: order.razorpay_payment_id,
          note: "Not a Razorpay order.",
        },
      };
    }

    if (
      isPaymentSettled(currentPayment) ||
      currentPayment === "refunded" ||
      currentPayment === "cancelled"
    ) {
      return {
        ok: true,
        status: 200,
        data: {
          orderId: order.id,
          orderNumber: order.order_number,
          reconciled: false,
          paymentStatus: currentPayment,
          fulfillmentStatus: currentFulfillment,
          razorpayPaymentId: order.razorpay_payment_id,
          note: "Order is already settled.",
        },
      };
    }

    const remote = await fetchRazorpayOrderPayments(order.razorpay_order_id);
    const expectedPaise =
      typeof (order as any).amount_paise === "number"
        ? (order as any).amount_paise
        : Math.round(Number(order.total) * 100);
    const expectedCurrency = ((order as any).currency as string) || "INR";
    const auditLog = Array.isArray((order as any).payment_audit_log)
      ? ((order as any).payment_audit_log as PaymentAuditEntry[])
      : [];

    const captured = remote.payments.find(
      (p) =>
        p.status === "captured" &&
        p.currency === expectedCurrency &&
        p.amount === expectedPaise
    );

    if (captured) {
      const nextFulfillment: OrderStatus =
        currentFulfillment === "pending" ? "confirmed" : currentFulfillment;
      const nowIso = new Date().toISOString();
      const nextAudit = [
        ...auditLog,
        createAuditEntry({
          event: "reconciliation_captured",
          from_status: currentPayment,
          to_status: "captured",
          actor: "reconciliation",
          razorpay_payment_id: captured.id,
        }),
      ];

      await updateSupabaseOrderSafely(
        db,
        order.id,
        {
          payment_status: "captured",
          status: nextFulfillment,
          fulfillment_status: nextFulfillment,
          razorpay_payment_id: captured.id,
          payment_verified_at: nowIso,
          payment_audit_log: nextAudit,
          updated_at: nowIso,
        },
        {
          payment_status: "paid",
          status: nextFulfillment,
          razorpay_payment_id: captured.id,
          updated_at: nowIso,
        }
      );

      if (order.user_id) {
        await clearUserCart(order.user_id, true);
      }
      revalidateOrderPaths(order.id);

      return {
        ok: true,
        status: 200,
        data: {
          orderId: order.id,
          orderNumber: order.order_number,
          reconciled: true,
          paymentStatus: "captured",
          fulfillmentStatus: nextFulfillment,
          razorpayPaymentId: captured.id,
          note: "Payment confirmed via Razorpay reconciliation.",
        },
      };
    }

    const authorized = remote.payments.find(
      (p) =>
        p.status === "authorized" &&
        p.currency === expectedCurrency &&
        p.amount === expectedPaise
    );
    if (authorized && canTransitionPaymentStatus(currentPayment, "authorized")) {
      const nowIso = new Date().toISOString();
      const nextAudit = [
        ...auditLog,
        createAuditEntry({
          event: "reconciliation_authorized",
          from_status: currentPayment,
          to_status: "authorized",
          actor: "reconciliation",
          razorpay_payment_id: authorized.id,
        }),
      ];

      await updateSupabaseOrderSafely(
        db,
        order.id,
        {
          payment_status: "authorized",
          razorpay_payment_id: authorized.id,
          payment_audit_log: nextAudit,
          updated_at: nowIso,
        },
        {
          payment_status: "pending",
          razorpay_payment_id: authorized.id,
          updated_at: nowIso,
        }
      );

      return {
        ok: true,
        status: 200,
        data: {
          orderId: order.id,
          orderNumber: order.order_number,
          reconciled: true,
          paymentStatus: "authorized",
          fulfillmentStatus: currentFulfillment,
          razorpayPaymentId: authorized.id,
          note: "Payment authorized; awaiting capture.",
        },
      };
    }

    const expiresAt = (order as any).expires_at as string | null | undefined;
    if (
      expiresAt &&
      new Date(expiresAt).getTime() < Date.now() &&
      canTransitionPaymentStatus(currentPayment, "cancelled")
    ) {
      const nowIso = new Date().toISOString();
      const nextAudit = [
        ...auditLog,
        createAuditEntry({
          event: "reconciliation_expired",
          from_status: currentPayment,
          to_status: "cancelled",
          actor: "reconciliation",
          note: "Unpaid payment session expired without capture",
        }),
      ];

      await updateSupabaseOrderSafely(
        db,
        order.id,
        {
          payment_status: "cancelled",
          status: "cancelled",
          fulfillment_status: "cancelled",
          payment_audit_log: nextAudit,
          updated_at: nowIso,
        },
        {
          payment_status: "failed",
          status: "cancelled",
          updated_at: nowIso,
        }
      );

      return {
        ok: true,
        status: 200,
        data: {
          orderId: order.id,
          orderNumber: order.order_number,
          reconciled: true,
          paymentStatus: "cancelled",
          fulfillmentStatus: "cancelled",
          razorpayPaymentId: null,
          note: "Unpaid checkout session expired.",
        },
      };
    }

    return {
      ok: true,
      status: 200,
      data: {
        orderId: order.id,
        orderNumber: order.order_number,
        reconciled: false,
        paymentStatus: currentPayment,
        fulfillmentStatus: currentFulfillment,
        razorpayPaymentId: order.razorpay_payment_id,
        note: "Payment still pending at gateway.",
      },
    };
  } catch (err) {
    console.error("[reconcileOrderPaymentService] Error:", err);
    return {
      ok: false,
      status: 500,
      error: formatSafeError(err, "Failed to reconcile payment status."),
    };
  }
}

/**
 * Processes raw Razorpay webhook events with constant-time signature verification,
 * raw-body parsing safety, event_id deduplication, and out-of-order transition guards.
 */
export async function processRazorpayWebhookService(params: {
  rawBody: string;
  signature: string;
  eventIdHeader?: string | null;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { rawBody, signature, eventIdHeader } = params;

  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return {
      status: 413,
      body: { error: "Webhook payload exceeds maximum allowed size." },
    };
  }

  const webhookCorrelationId = createCorrelationId(eventIdHeader || "webhook");

  if (!signature || !isValidHmacHex(signature)) {
    logSecurityAnomaly("INVALID_HMAC_SIGNATURE", {
      correlationId: webhookCorrelationId,
      reason: "Webhook request missing or malformed x-razorpay-signature header",
    });
    return {
      status: 400,
      body: { error: "Missing or malformed x-razorpay-signature header" },
    };
  }

  // Verify raw-body signature BEFORE attempting JSON.parse
  const isValid = verifyWebhookSignature({
    rawBody,
    signature,
  });

  if (!isValid) {
    logSecurityAnomaly("INVALID_HMAC_SIGNATURE", {
      correlationId: webhookCorrelationId,
      reason: "Webhook x-razorpay-signature failed HMAC-SHA256 verification",
    });
    return {
      status: 400,
      body: { error: "Invalid webhook cryptographic signature" },
    };
  }

  let eventData: any;
  try {
    eventData = JSON.parse(rawBody);
  } catch {
    return {
      status: 400,
      body: { error: "Invalid JSON webhook payload" },
    };
  }

  const eventType = typeof eventData?.event === "string" ? eventData.event : "";
  const eventId =
    (typeof eventData?.id === "string" && eventData.id.trim()) ||
    (typeof eventData?.event_id === "string" && eventData.event_id.trim()) ||
    (typeof eventIdHeader === "string" && eventIdHeader.trim()) ||
    null;

  const payload = eventData?.payload || {};
  const paymentEntity = payload?.payment?.entity || null;
  const orderEntity = payload?.order?.entity || null;
  const refundEntity = payload?.refund?.entity || null;

  const razorpayOrderId: string | null =
    paymentEntity?.order_id || orderEntity?.id || refundEntity?.order_id || null;
  const razorpayPaymentId: string | null =
    paymentEntity?.id || refundEntity?.payment_id || null;
  const razorpayRefundId: string | null = refundEntity?.id || null;

  const supportedEvents = new Set([
    "payment.authorized",
    "payment.captured",
    "order.paid",
    "payment.failed",
    "refund.created",
    "refund.processed",
    "refund.failed",
  ]);

  if (!supportedEvents.has(eventType)) {
    return {
      status: 200,
      body: { status: "ignored_unsupported_event", event: eventType },
    };
  }

  if (!razorpayOrderId && !razorpayPaymentId) {
    return {
      status: 200,
      body: { status: "ignored_no_reference_id", event: eventType },
    };
  }

  // Record-event helper for idempotency
  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    const eventsStore = getDemoWebhookEventsStore();
    if (eventId && eventsStore.has(eventId)) {
      logSecurityAnomaly("DUPLICATE_WEBHOOK_REPLAY", {
        correlationId: webhookCorrelationId,
        razorpayOrderId,
        razorpayPaymentId,
        razorpayRefundId,
        reason: `Duplicate webhook event_id '${eventId}' received for ${eventType}`,
      });
      return {
        status: 200,
        body: { status: "idempotent_duplicate_ignored", eventId, event: eventType },
      };
    }

    const ordersStore = getDemoOrdersStore();
    let matchedOrder: OrderDetails | null = null;
    let matchedUserId: string | null = null;

    for (const [uid, orders] of ordersStore.entries()) {
      const found = orders.find(
        (o) =>
          (razorpayOrderId && o.razorpay_order_id === razorpayOrderId) ||
          (razorpayPaymentId && o.razorpay_payment_id === razorpayPaymentId)
      );
      if (found) {
        matchedOrder = found;
        matchedUserId = uid;
        break;
      }
    }

    if (!matchedOrder) {
      return {
        status: 200,
        body: { status: "order_not_found_in_store", razorpayOrderId, razorpayPaymentId },
      };
    }

    const expectedPaise = matchedOrder.amount_paise ?? Math.round(matchedOrder.total * 100);
    const expectedCurrency = matchedOrder.currency || "INR";

    if (eventType === "payment.authorized") {
      if (
        paymentEntity &&
        (paymentEntity.amount !== expectedPaise ||
          (paymentEntity.currency || "INR") !== expectedCurrency)
      ) {
        logSecurityAnomaly("PAYMENT_AMOUNT_MISMATCH", {
          correlationId: webhookCorrelationId,
          orderId: matchedOrder.id,
          razorpayOrderId,
          razorpayPaymentId,
          reason: `Webhook payment.authorized amount/currency mismatch`,
        });
        return { status: 400, body: { error: "Webhook payment amount or currency mismatch" } };
      }

      if (canTransitionPaymentStatus(matchedOrder.payment_status, "authorized")) {
        const prev = matchedOrder.payment_status;
        matchedOrder.payment_status = "authorized";
        if (razorpayPaymentId) matchedOrder.razorpay_payment_id = razorpayPaymentId;
        if (paymentEntity?.method) matchedOrder.gateway_payment_method = String(paymentEntity.method);
        matchedOrder.updated_at = nowIso;
        matchedOrder.payment_audit_log = [
          ...(matchedOrder.payment_audit_log || []),
          createAuditEntry({
            event: "webhook_payment_authorized",
            from_status: prev,
            to_status: "authorized",
            actor: "webhook",
            correlation_id: webhookCorrelationId,
            razorpay_payment_id: razorpayPaymentId,
            event_id: eventId,
          }),
        ];
      }
    } else if (eventType === "payment.captured" || eventType === "order.paid") {
      const entityAmount = paymentEntity?.amount ?? orderEntity?.amount;
      const entityCurrency = paymentEntity?.currency ?? orderEntity?.currency ?? "INR";
      if (
        typeof entityAmount === "number" &&
        (entityAmount !== expectedPaise || entityCurrency !== expectedCurrency)
      ) {
        logSecurityAnomaly("PAYMENT_AMOUNT_MISMATCH", {
          correlationId: webhookCorrelationId,
          orderId: matchedOrder.id,
          razorpayOrderId,
          razorpayPaymentId,
          reason: `Webhook ${eventType} amount/currency (${entityAmount} ${entityCurrency}) != (${expectedPaise} ${expectedCurrency})`,
        });
        return { status: 400, body: { error: "Webhook captured amount or currency mismatch" } };
      }

      if (isPaymentSettled(matchedOrder.payment_status)) {
        if (eventId) {
          eventsStore.set(eventId, {
            event_id: eventId,
            event_type: eventType,
            razorpay_order_id: matchedOrder.razorpay_order_id,
            processed_at: nowIso,
          });
        }
        return {
          status: 200,
          body: {
            status: "idempotent_duplicate_ignored",
            orderNumber: matchedOrder.order_number,
            event: eventType,
          },
        };
      }

      const prev = matchedOrder.payment_status;
      matchedOrder.payment_status = "captured";
      matchedOrder.status =
        matchedOrder.status === "pending" ? "confirmed" : matchedOrder.status;
      matchedOrder.fulfillment_status = matchedOrder.status;
      matchedOrder.can_cancel = false;
      matchedOrder.payment_verified_at = nowIso;
      matchedOrder.captured_at = paymentEntity?.created_at
        ? new Date(Number(paymentEntity.created_at) * 1000).toISOString()
        : nowIso;
      if (paymentEntity?.method) matchedOrder.gateway_payment_method = String(paymentEntity.method);
      if (typeof paymentEntity?.fee === "number") matchedOrder.gateway_fee_paise = paymentEntity.fee;
      if (typeof paymentEntity?.tax === "number") matchedOrder.gateway_tax_paise = paymentEntity.tax;
      matchedOrder.updated_at = nowIso;
      if (razorpayPaymentId) matchedOrder.razorpay_payment_id = razorpayPaymentId;
      decrementDemoInventoryForOrder(matchedOrder, webhookCorrelationId);
      matchedOrder.payment_audit_log = [
        ...(matchedOrder.payment_audit_log || []),
        createAuditEntry({
          event: `webhook_${eventType.replace(".", "_")}`,
          from_status: prev,
          to_status: "captured",
          actor: "webhook",
          correlation_id: webhookCorrelationId,
          razorpay_payment_id: razorpayPaymentId,
          event_id: eventId,
        }),
      ];

      if (matchedUserId) {
        await clearUserCart(matchedUserId);
      }
    } else if (eventType === "payment.failed") {
      // Out-of-order guard: never regress settled/refunded/authorized states on stale payment.failed
      if (
        !isPaymentSettled(matchedOrder.payment_status) &&
        matchedOrder.payment_status !== "refunded" &&
        matchedOrder.payment_status !== "authorized" &&
        canTransitionPaymentStatus(matchedOrder.payment_status, "failed")
      ) {
        const prev = matchedOrder.payment_status;
        matchedOrder.payment_status = "failed";
        matchedOrder.updated_at = nowIso;
        matchedOrder.payment_audit_log = [
          ...(matchedOrder.payment_audit_log || []),
          createAuditEntry({
            event: "webhook_payment_failed",
            from_status: prev,
            to_status: "failed",
            actor: "webhook",
            correlation_id: webhookCorrelationId,
            razorpay_payment_id: razorpayPaymentId,
            event_id: eventId,
          }),
        ];
        recordAndCheckRepeatedFailures(`webhook:${matchedOrder.id}`, {
          correlationId: webhookCorrelationId,
          orderId: matchedOrder.id,
          razorpayOrderId: matchedOrder.razorpay_order_id,
          razorpayPaymentId,
          reason: "webhook_payment_failed",
        });
      }
    } else if (eventType === "refund.created") {
      const existingRefunds = matchedOrder.razorpay_refund_ids || [];
      if (razorpayRefundId && !existingRefunds.includes(razorpayRefundId)) {
        matchedOrder.razorpay_refund_ids = [...existingRefunds, razorpayRefundId];
      }
      const refundPaise = typeof refundEntity?.amount === "number" ? refundEntity.amount : expectedPaise;
      if (razorpayRefundId) {
        const records = [...(matchedOrder.refund_records || [])];
        if (!records.some((r) => r.refundId === razorpayRefundId)) {
          records.push({
            refundId: razorpayRefundId,
            amountPaise: refundPaise,
            status: "pending",
            reason: "Webhook refund.created",
            requestedAt: nowIso,
            processedAt: null,
          });
          matchedOrder.refund_records = records;
        }
      }
      matchedOrder.updated_at = nowIso;
      matchedOrder.payment_audit_log = [
        ...(matchedOrder.payment_audit_log || []),
        createAuditEntry({
          event: "webhook_refund_created",
          from_status: matchedOrder.payment_status,
          to_status: matchedOrder.payment_status,
          actor: "webhook",
          correlation_id: webhookCorrelationId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_refund_id: razorpayRefundId,
          event_id: eventId,
        }),
      ];
    } else if (eventType === "refund.processed") {
      const existingRefunds = matchedOrder.razorpay_refund_ids || [];
      if (razorpayRefundId && !existingRefunds.includes(razorpayRefundId)) {
        matchedOrder.razorpay_refund_ids = [...existingRefunds, razorpayRefundId];
      }
      const alreadyCountedRefund = Boolean(
        razorpayRefundId &&
          (matchedOrder.payment_audit_log || []).some(
            (e) => e.event === "webhook_refund_processed" && e.razorpay_refund_id === razorpayRefundId
          )
      );
      const refundPaise = typeof refundEntity?.amount === "number" ? refundEntity.amount : expectedPaise;
      if (!alreadyCountedRefund) {
        matchedOrder.refunded_amount_paise =
          (matchedOrder.refunded_amount_paise || 0) + refundPaise;
      }

      if (razorpayRefundId) {
        const records = [...(matchedOrder.refund_records || [])];
        const recIdx = records.findIndex((r) => r.refundId === razorpayRefundId);
        if (recIdx >= 0) {
          records[recIdx] = {
            ...records[recIdx],
            status: "processed",
            processedAt: nowIso,
          };
        } else {
          records.push({
            refundId: razorpayRefundId,
            amountPaise: refundPaise,
            status: "processed",
            reason: "Webhook refund.processed",
            requestedAt: nowIso,
            processedAt: nowIso,
          });
        }
        matchedOrder.refund_records = records;
      }

      const prev = matchedOrder.payment_status;
      if (
        (matchedOrder.refunded_amount_paise || 0) >= expectedPaise &&
        canTransitionPaymentStatus(prev, "refunded")
      ) {
        matchedOrder.payment_status = "refunded";
        matchedOrder.status = "refunded";
        matchedOrder.fulfillment_status = "refunded";
        matchedOrder.shipping_status = "returned";
        matchedOrder.can_cancel = false;
        await restoreInventoryForOrder(null, matchedOrder, webhookCorrelationId);
      }
      matchedOrder.updated_at = nowIso;
      matchedOrder.payment_audit_log = [
        ...(matchedOrder.payment_audit_log || []),
        createAuditEntry({
          event: "webhook_refund_processed",
          from_status: prev,
          to_status: matchedOrder.payment_status,
          actor: "webhook",
          correlation_id: webhookCorrelationId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_refund_id: razorpayRefundId,
          event_id: eventId,
          note: `Refund processed (${refundPaise} paise)`,
        }),
      ];
    } else if (eventType === "refund.failed") {
      if (razorpayRefundId) {
        const records = [...(matchedOrder.refund_records || [])];
        const recIdx = records.findIndex((r) => r.refundId === razorpayRefundId);
        if (recIdx >= 0) {
          records[recIdx] = {
            ...records[recIdx],
            status: "failed",
            errorMessage: refundEntity?.error_description || "Refund failed at gateway",
          };
          matchedOrder.refund_records = records;
        }
      }
      matchedOrder.updated_at = nowIso;
      matchedOrder.payment_audit_log = [
        ...(matchedOrder.payment_audit_log || []),
        createAuditEntry({
          event: "webhook_refund_failed",
          from_status: matchedOrder.payment_status,
          to_status: matchedOrder.payment_status,
          actor: "webhook",
          correlation_id: webhookCorrelationId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_refund_id: razorpayRefundId,
          event_id: eventId,
          note: "Refund failed at gateway",
        }),
      ];
    }

    logPaymentEvent({
      event: `webhook_processed:${eventType}`,
      correlationId: webhookCorrelationId,
      orderId: matchedOrder.id,
      orderNumber: matchedOrder.order_number,
      razorpayOrderId: matchedOrder.razorpay_order_id,
      razorpayPaymentId,
      razorpayRefundId,
      meta: { eventId, paymentStatus: matchedOrder.payment_status },
    });

    if (eventId) {
      eventsStore.set(eventId, {
        event_id: eventId,
        event_type: eventType,
        razorpay_order_id: matchedOrder.razorpay_order_id,
        processed_at: nowIso,
      });
    }

    revalidateOrderPaths(matchedOrder.id);

    return {
      status: 200,
      body: {
        status: "processed",
        orderNumber: matchedOrder.order_number,
        event: eventType,
        eventId,
      },
    };
  }

  // Remote Supabase webhook processing (must use elevated service client)
  const db = await getPrivilegedOrderClient({ requireServiceRole: true });

  // 1. Check event_id idempotency table if available
  if (eventId) {
    try {
      const { data: existingEvent, error: eventLookupErr } = await db
        .from("razorpay_webhook_events")
        .select("event_id")
        .eq("event_id", eventId)
        .maybeSingle();

      if (!eventLookupErr && existingEvent) {
        logSecurityAnomaly("DUPLICATE_WEBHOOK_REPLAY", {
          correlationId: webhookCorrelationId,
          razorpayOrderId,
          razorpayPaymentId,
          razorpayRefundId,
          reason: `Duplicate webhook event_id '${eventId}' already processed`,
        });
        return {
          status: 200,
          body: { status: "idempotent_duplicate_ignored", eventId, event: eventType },
        };
      }
    } catch {
      // Table may not exist before migration 004; fall back to order-level idempotency
    }
  }

  // 2. Locate order strictly using exact `.eq()` filters (never interpolated .or())
  let order: any = null;
  if (razorpayOrderId) {
    const res = await db
      .from("orders")
      .select("*")
      .eq("razorpay_order_id", razorpayOrderId)
      .maybeSingle();
    order = res.data || null;
  } else if (razorpayPaymentId) {
    const res = await db
      .from("orders")
      .select("*")
      .eq("razorpay_payment_id", razorpayPaymentId)
      .maybeSingle();
    order = res.data || null;
  }

  if (!order) {
    return {
      status: 200,
      body: { status: "order_not_found", razorpayOrderId, razorpayPaymentId },
    };
  }

  const currentPaymentStatus = (order.payment_status || "pending") as PaymentStatus;
  const currentFulfillment = (order.status || "pending") as OrderStatus;
  const expectedPaise =
    typeof order.amount_paise === "number"
      ? order.amount_paise
      : Math.round(Number(order.total) * 100);
  const expectedCurrency = (order.currency as string) || "INR";
  const currentAuditLog = Array.isArray(order.payment_audit_log)
    ? (order.payment_audit_log as PaymentAuditEntry[])
    : [];

  if (eventType === "payment.authorized") {
    if (
      paymentEntity &&
      (paymentEntity.amount !== expectedPaise ||
        (paymentEntity.currency || "INR") !== expectedCurrency)
    ) {
      return { status: 400, body: { error: "Webhook payment amount or currency mismatch" } };
    }

    if (canTransitionPaymentStatus(currentPaymentStatus, "authorized")) {
      const nextLog = [
        ...currentAuditLog,
        createAuditEntry({
          event: "webhook_payment_authorized",
          from_status: currentPaymentStatus,
          to_status: "authorized",
          actor: "webhook",
          razorpay_payment_id: razorpayPaymentId,
          event_id: eventId,
        }),
      ];
      await updateSupabaseOrderSafely(
        db,
        order.id,
        {
          payment_status: "authorized",
          ...(razorpayPaymentId ? { razorpay_payment_id: razorpayPaymentId } : {}),
          payment_audit_log: nextLog,
          updated_at: nowIso,
        },
        {
          payment_status: "pending",
          ...(razorpayPaymentId ? { razorpay_payment_id: razorpayPaymentId } : {}),
          updated_at: nowIso,
        }
      );
    }
  } else if (eventType === "payment.captured" || eventType === "order.paid") {
    const entityAmount = paymentEntity?.amount ?? orderEntity?.amount;
    const entityCurrency = paymentEntity?.currency ?? orderEntity?.currency ?? "INR";
    if (
      typeof entityAmount === "number" &&
      (entityAmount !== expectedPaise || entityCurrency !== expectedCurrency)
    ) {
      logSecurityAnomaly("PAYMENT_AMOUNT_MISMATCH", {
        correlationId: webhookCorrelationId,
        orderId: order.id,
        razorpayOrderId,
        razorpayPaymentId,
        reason: `Webhook ${eventType} amount/currency (${entityAmount} ${entityCurrency}) != (${expectedPaise} ${expectedCurrency})`,
      });
      return { status: 400, body: { error: "Webhook captured amount or currency mismatch" } };
    }

    if (isPaymentSettled(currentPaymentStatus)) {
      return {
        status: 200,
        body: {
          status: "idempotent_duplicate_ignored",
          orderNumber: order.order_number,
          event: eventType,
        },
      };
    }

    const nextFulfillment: OrderStatus =
      currentFulfillment === "pending" ? "confirmed" : currentFulfillment;
    const nextLog = [
      ...currentAuditLog,
      createAuditEntry({
        event: `webhook_${eventType.replace(".", "_")}`,
        from_status: currentPaymentStatus,
        to_status: "captured",
        actor: "webhook",
        correlation_id: webhookCorrelationId,
        razorpay_payment_id: razorpayPaymentId,
        event_id: eventId,
      }),
    ];

    const capturedAtIso = paymentEntity?.created_at
      ? new Date(Number(paymentEntity.created_at) * 1000).toISOString()
      : nowIso;

    await updateSupabaseOrderSafely(
      db,
      order.id,
      {
        payment_status: "captured",
        status: nextFulfillment,
        fulfillment_status: nextFulfillment,
        ...(razorpayPaymentId ? { razorpay_payment_id: razorpayPaymentId } : {}),
        ...(paymentEntity?.method ? { gateway_payment_method: String(paymentEntity.method) } : {}),
        ...(typeof paymentEntity?.fee === "number" ? { gateway_fee_paise: paymentEntity.fee } : {}),
        ...(typeof paymentEntity?.tax === "number" ? { gateway_tax_paise: paymentEntity.tax } : {}),
        captured_at: capturedAtIso,
        payment_verified_at: nowIso,
        payment_audit_log: nextLog,
        updated_at: nowIso,
      },
      {
        payment_status: "paid",
        status: nextFulfillment,
        ...(razorpayPaymentId ? { razorpay_payment_id: razorpayPaymentId } : {}),
        updated_at: nowIso,
      }
    );

    await clearUserCart(order.user_id, true);
  } else if (eventType === "payment.failed") {
    if (
      !isPaymentSettled(currentPaymentStatus) &&
      currentPaymentStatus !== "refunded" &&
      currentPaymentStatus !== "authorized" &&
      canTransitionPaymentStatus(currentPaymentStatus, "failed")
    ) {
      const nextLog = [
        ...currentAuditLog,
        createAuditEntry({
          event: "webhook_payment_failed",
          from_status: currentPaymentStatus,
          to_status: "failed",
          actor: "webhook",
          correlation_id: webhookCorrelationId,
          razorpay_payment_id: razorpayPaymentId,
          event_id: eventId,
        }),
      ];

      await updateSupabaseOrderSafely(
        db,
        order.id,
        {
          payment_status: "failed",
          payment_audit_log: nextLog,
          updated_at: nowIso,
        },
        {
          payment_status: "failed",
          updated_at: nowIso,
        }
      );

      recordAndCheckRepeatedFailures(`webhook:${order.id}`, {
        correlationId: webhookCorrelationId,
        orderId: order.id,
        razorpayOrderId: order.razorpay_order_id,
        razorpayPaymentId,
        reason: "webhook_payment_failed",
      });
    }
  } else if (eventType === "refund.created") {
    const existingRefunds: string[] = Array.isArray(order.razorpay_refund_ids)
      ? order.razorpay_refund_ids
      : [];
    const nextRefunds =
      razorpayRefundId && !existingRefunds.includes(razorpayRefundId)
        ? [...existingRefunds, razorpayRefundId]
        : existingRefunds;
    const refundPaise = typeof refundEntity?.amount === "number" ? refundEntity.amount : expectedPaise;
    const existingRecords: RefundRecord[] = Array.isArray(order.refund_records)
      ? [...(order.refund_records as RefundRecord[])]
      : [];
    if (razorpayRefundId && !existingRecords.some((r) => r.refundId === razorpayRefundId)) {
      existingRecords.push({
        refundId: razorpayRefundId,
        amountPaise: refundPaise,
        status: "pending",
        reason: "Webhook refund.created",
        requestedAt: nowIso,
        processedAt: null,
      });
    }
    const nextLog = [
      ...currentAuditLog,
      createAuditEntry({
        event: "webhook_refund_created",
        from_status: currentPaymentStatus,
        to_status: currentPaymentStatus,
        actor: "webhook",
        correlation_id: webhookCorrelationId,
        razorpay_payment_id: razorpayPaymentId,
        razorpay_refund_id: razorpayRefundId,
        event_id: eventId,
      }),
    ];

    await updateSupabaseOrderSafely(
      db,
      order.id,
      {
        razorpay_refund_ids: nextRefunds,
        refund_records: existingRecords,
        payment_audit_log: nextLog,
        updated_at: nowIso,
      },
      {
        updated_at: nowIso,
      }
    );
  } else if (eventType === "refund.processed") {
    const existingRefunds: string[] = Array.isArray(order.razorpay_refund_ids)
      ? order.razorpay_refund_ids
      : [];
    const nextRefunds =
      razorpayRefundId && !existingRefunds.includes(razorpayRefundId)
        ? [...existingRefunds, razorpayRefundId]
        : existingRefunds;
    const alreadyCountedRefund = Boolean(
      razorpayRefundId &&
        currentAuditLog.some(
          (e) => e.event === "webhook_refund_processed" && e.razorpay_refund_id === razorpayRefundId
        )
    );
    const refundPaise = typeof refundEntity?.amount === "number" ? refundEntity.amount : expectedPaise;
    const currentRefundedPaise = Number(order.refunded_amount_paise || 0);
    const nextRefundedPaise = !alreadyCountedRefund
      ? currentRefundedPaise + refundPaise
      : currentRefundedPaise;
    const markRefunded =
      nextRefundedPaise >= expectedPaise &&
      canTransitionPaymentStatus(currentPaymentStatus, "refunded");

    const nextPaymentStatus: PaymentStatus = markRefunded ? "refunded" : currentPaymentStatus;
    const nextFulfillmentStatus: OrderStatus = markRefunded ? "refunded" : currentFulfillment;

    const existingRecords: RefundRecord[] = Array.isArray(order.refund_records)
      ? [...(order.refund_records as RefundRecord[])]
      : [];
    if (razorpayRefundId) {
      const recIdx = existingRecords.findIndex((r) => r.refundId === razorpayRefundId);
      if (recIdx >= 0) {
        existingRecords[recIdx] = {
          ...existingRecords[recIdx],
          status: "processed",
          processedAt: nowIso,
        };
      } else {
        existingRecords.push({
          refundId: razorpayRefundId,
          amountPaise: refundPaise,
          status: "processed",
          reason: "Webhook refund.processed",
          requestedAt: nowIso,
          processedAt: nowIso,
        });
      }
    }

    const nextLog = [
      ...currentAuditLog,
      createAuditEntry({
        event: "webhook_refund_processed",
        from_status: currentPaymentStatus,
        to_status: nextPaymentStatus,
        actor: "webhook",
        correlation_id: webhookCorrelationId,
        razorpay_payment_id: razorpayPaymentId,
        razorpay_refund_id: razorpayRefundId,
        event_id: eventId,
        note: `Refund processed (${refundPaise} paise)`,
      }),
    ];

    await updateSupabaseOrderSafely(
      db,
      order.id,
      {
        razorpay_refund_ids: nextRefunds,
        refund_records: existingRecords,
        refunded_amount_paise: nextRefundedPaise,
        payment_status: nextPaymentStatus,
        status: nextFulfillmentStatus,
        fulfillment_status: nextFulfillmentStatus,
        ...(markRefunded ? { shipping_status: "returned" } : {}),
        payment_audit_log: nextLog,
        updated_at: nowIso,
      },
      {
        payment_status: mapLegacyDbPaymentStatus(nextPaymentStatus),
        status: nextFulfillmentStatus,
        updated_at: nowIso,
      }
    );

    if (markRefunded) {
      await restoreInventoryForOrder(db, order, webhookCorrelationId);
    }
  } else if (eventType === "refund.failed") {
    const existingRecords: RefundRecord[] = Array.isArray(order.refund_records)
      ? [...(order.refund_records as RefundRecord[])]
      : [];
    if (razorpayRefundId) {
      const recIdx = existingRecords.findIndex((r) => r.refundId === razorpayRefundId);
      if (recIdx >= 0) {
        existingRecords[recIdx] = {
          ...existingRecords[recIdx],
          status: "failed",
          errorMessage: refundEntity?.error_description || "Refund failed at gateway",
        };
      }
    }
    const nextLog = [
      ...currentAuditLog,
      createAuditEntry({
        event: "webhook_refund_failed",
        from_status: currentPaymentStatus,
        to_status: currentPaymentStatus,
        actor: "webhook",
        correlation_id: webhookCorrelationId,
        razorpay_payment_id: razorpayPaymentId,
        razorpay_refund_id: razorpayRefundId,
        event_id: eventId,
      }),
    ];

    await updateSupabaseOrderSafely(
      db,
      order.id,
      {
        refund_records: existingRecords,
        payment_audit_log: nextLog,
        updated_at: nowIso,
      },
      {
        updated_at: nowIso,
      }
    );
  }

  logPaymentEvent({
    event: `webhook_processed:${eventType}`,
    correlationId: webhookCorrelationId,
    orderId: order.id,
    orderNumber: order.order_number,
    razorpayOrderId: order.razorpay_order_id,
    razorpayPaymentId,
    razorpayRefundId,
    meta: { eventId },
  });

  // 3. Persist event_id in idempotency store (unique PK prevents duplicate replays)
  if (eventId) {
    try {
      await db.from("razorpay_webhook_events").insert({
        event_id: eventId,
        event_type: eventType,
        razorpay_order_id: order.razorpay_order_id,
        razorpay_payment_id: razorpayPaymentId,
        payload_hash: signature,
        processed_at: nowIso,
      });
    } catch {
      // Ignore if migration 004 not yet run or unique race already inserted
    }
  }

  revalidateOrderPaths(order.id);

  return {
    status: 200,
    body: {
      status: "processed",
      orderNumber: order.order_number,
      event: eventType,
      eventId,
    },
  };
}
