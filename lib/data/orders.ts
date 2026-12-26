import { createClient } from "@/lib/supabase/server";
import { maskEmail, maskPhone } from "@/lib/security/logger";

export type {
  OrderStatus,
  FulfillmentStatus,
  ShippingStatus,
  PaymentStatus,
  RefundStatus,
  RefundRecord,
  PaymentAuditEntry,
  AddressSnapshot,
  OrderItemSnapshot,
  OrderCustomerInfo,
  OrderDetails,
  AdminOrderFilterParams,
  AdminOrderListResult,
} from "./order-types";
export {
  VALID_ORDER_TRANSITIONS,
  canTransitionOrderStatus,
  VALID_PAYMENT_TRANSITIONS,
  canTransitionPaymentStatus,
  isPaymentSettled,
  deriveShippingStatus,
  isOnlinePaidOrder,
  isOrderCancellableByCustomer,
} from "./order-types";
import type {
  OrderStatus,
  FulfillmentStatus,
  ShippingStatus,
  PaymentStatus,
  RefundRecord,
  PaymentAuditEntry,
  AddressSnapshot,
  OrderItemSnapshot,
  OrderCustomerInfo,
  OrderDetails,
  AdminOrderFilterParams,
  AdminOrderListResult,
} from "./order-types";
import {
  VALID_ORDER_TRANSITIONS,
  canTransitionOrderStatus,
  VALID_PAYMENT_TRANSITIONS,
  canTransitionPaymentStatus,
  isOrderCancellableByCustomer,
  deriveShippingStatus,
} from "./order-types";



// In-memory demo stores for offline development / test resilience
const demoOrdersStore: Map<string, OrderDetails[]> = new Map();
const demoWebhookEventsStore: Map<string, { event_id: string; event_type: string; razorpay_order_id: string | null; processed_at: string }> = new Map();

function mapDbOrderRow(o: any, customer?: OrderCustomerInfo | null): OrderDetails {
  const status = (o.status || "pending") as OrderStatus;
  return {
    id: o.id,
    user_id: o.user_id,
    order_number: o.order_number,
    status,
    fulfillment_status: (o.fulfillment_status || status) as FulfillmentStatus,
    shipping_status: deriveShippingStatus(status, o.shipping_status as ShippingStatus | null | undefined),
    payment_status: o.payment_status as PaymentStatus,
    payment_method: o.payment_method,
    razorpay_order_id: o.razorpay_order_id ?? null,
    razorpay_payment_id: o.razorpay_payment_id ?? null,
    razorpay_signature: o.razorpay_signature ?? null,
    razorpay_refund_ids: Array.isArray(o.razorpay_refund_ids) ? o.razorpay_refund_ids : [],
    refund_records: Array.isArray(o.refund_records) ? (o.refund_records as RefundRecord[]) : [],
    refunded_amount_paise: Number(o.refunded_amount_paise || 0),
    amount_paise: o.amount_paise !== null && o.amount_paise !== undefined ? Number(o.amount_paise) : Math.round(Number(o.total || 0) * 100),
    currency: o.currency || "INR",
    gateway_payment_method: o.gateway_payment_method ?? o.payment_method ?? null,
    gateway_fee_paise: o.gateway_fee_paise !== null && o.gateway_fee_paise !== undefined ? Number(o.gateway_fee_paise) : null,
    gateway_tax_paise: o.gateway_tax_paise !== null && o.gateway_tax_paise !== undefined ? Number(o.gateway_tax_paise) : null,
    captured_at: o.captured_at ?? null,
    expires_at: o.expires_at ?? null,
    payment_verified_at: o.payment_verified_at ?? null,
    payment_audit_log: Array.isArray(o.payment_audit_log) ? (o.payment_audit_log as PaymentAuditEntry[]) : [],
    stock_decremented: Boolean(o.stock_decremented),
    stock_restored: Boolean(o.stock_restored),
    subtotal: Number(o.subtotal),
    discount: Number(o.discount),
    shipping_fee: Number(o.shipping_fee),
    tax: Number(o.tax),
    total: Number(o.total),
    shipping_address: o.shipping_address as unknown as AddressSnapshot,
    billing_address: o.billing_address as unknown as AddressSnapshot | null,
    placed_at: o.placed_at,
    updated_at: o.updated_at,
    ...(customer !== undefined ? { customer } : {}),
    items: (o.order_items || []).map((it: any) => ({
      id: it.id,
      order_id: it.order_id,
      product_id: it.product_id,
      variant_id: it.variant_id,
      product_name: it.product_name,
      variant_name: it.variant_name,
      unit_price: Number(it.unit_price),
      quantity: Number(it.quantity),
      subtotal: Number(it.subtotal),
    })),
    can_cancel: status === "pending",
  };
}

// Helper to seed initial demo orders
function initDemoOrdersIfEmpty(): OrderDetails[] {
  const allOrders: OrderDetails[] = [];
  for (const list of demoOrdersStore.values()) {
    allOrders.push(...list);
  }
  return allOrders;
}

const BASE_ORDER_SELECT = `
  id,
  user_id,
  order_number,
  order_name,
  customer_name,
  customer_email,
  customer_phone,
  status,
  payment_status,
  payment_method,
  is_read,
  notes,
  subtotal,
  discount_total,
  coupon_discount,
  shipping_fee,
  tax_total,
  total,
  shipping_address,
  confirmed_at,
  delivered_at,
  cancelled_at,
  created_at,
  updated_at,
  order_items (
    id,
    order_id,
    product_id,
    product_name,
    sku,
    hsn_code,
    image_url,
    unit_price,
    list_price,
    quantity,
    line_total
  ),
  payments (
    provider_order_id,
    provider_payment_id,
    kind,
    status,
    created_at
  ),
  order_status_history (
    id,
    status,
    is_read,
    note,
    created_at
  ),
  invoices (
    id,
    invoice_number,
    status
  )
`;

function resolveEffectiveUiStatus(
  dbStatus: string,
  historyRows: Array<{ note?: string | null; status?: string | null; created_at?: string | null }>
): OrderStatus {
  if (dbStatus === "in_progress") {
    const sorted = [...historyRows].sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
    for (const row of sorted) {
      const note = row.note || "";
      const match = note.match(/\[stage:(confirmed|processing|shipped|in_progress)\]/i);
      if (match?.[1]) {
        return match[1].toLowerCase() as OrderStatus;
      }
    }
    return "in_progress";
  }
  return dbStatus as OrderStatus;
}

function mapDbOrderToOrderDetails(o: any): OrderDetails {
  const rawProfile = Array.isArray(o.profiles) ? o.profiles[0] : o.profiles;
  const rawPayments = Array.isArray(o.payments) ? o.payments : [];
  const rawHistory = Array.isArray(o.order_status_history) ? o.order_status_history : [];
  const rawInvoices = Array.isArray(o.invoices)
    ? o.invoices
    : o.invoices
      ? [o.invoices]
      : [];
  const primaryInvoice = rawInvoices[0] || null;
  const noteArchiveMatch =
    typeof o.notes === "string" ? o.notes.match(/\[ARCHIVED_AT:([^\]]+)\]/) : null;
  const resolvedArchivedAt = o.archived_at || noteArchiveMatch?.[1] || null;
  const chargePayments = rawPayments
    .filter((p: any) => !p.kind || p.kind === "charge")
    .sort(
      (a: any, b: any) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  const succeededPayment =
    chargePayments.find((p: any) => p.status === "succeeded" || p.status === "captured") ||
    chargePayments[0];

  const effectiveStatus = resolveEffectiveUiStatus(o.status, rawHistory);
  const isOnlineMethod = ["online", "razorpay"].includes((o.payment_method || "").toLowerCase());
  const hasPaidCharge = Boolean(
    chargePayments.find((p: any) => p.status === "succeeded" || p.status === "captured")
  );
  const effectivePaymentStatusForCancel =
    isOnlineMethod && hasPaidCharge ? "paid" : o.payment_status;

  const normalizedShipping = normalizeAddressSnapshot(o.shipping_address);

  return {
    id: o.id,
    user_id: o.user_id || "",
    order_number: o.order_number,
    status: effectiveStatus,
    fulfillment_status: (o.fulfillment_status || effectiveStatus) as FulfillmentStatus,
    shipping_status: deriveShippingStatus(
      effectiveStatus,
      o.shipping_status as ShippingStatus | null | undefined
    ),
    payment_status: o.payment_status as PaymentStatus,
    payment_method: o.payment_method,
    razorpay_order_id: succeededPayment?.provider_order_id || o.razorpay_order_id || null,
    razorpay_invoice_id: o.razorpay_invoice_id || null,
    invoice_url: o.invoice_url || null,
    razorpay_payment_id: succeededPayment?.provider_payment_id || o.razorpay_payment_id || null,
    razorpay_signature: o.razorpay_signature || null,
    razorpay_refund_ids: Array.isArray(o.razorpay_refund_ids) ? o.razorpay_refund_ids : [],
    refund_records: Array.isArray(o.refund_records) ? (o.refund_records as RefundRecord[]) : [],
    refunded_amount_paise: Number(o.refunded_amount_paise || 0),
    amount_paise:
      o.amount_paise !== null && o.amount_paise !== undefined
        ? Number(o.amount_paise)
        : Math.round(Number(o.total || 0) * 100),
    currency: o.currency || "INR",
    gateway_payment_method: o.gateway_payment_method ?? o.payment_method ?? null,
    gateway_fee_paise:
      o.gateway_fee_paise !== null && o.gateway_fee_paise !== undefined
        ? Number(o.gateway_fee_paise)
        : null,
    gateway_tax_paise:
      o.gateway_tax_paise !== null && o.gateway_tax_paise !== undefined
        ? Number(o.gateway_tax_paise)
        : null,
    captured_at: o.captured_at ?? null,
    expires_at: o.expires_at ?? null,
    payment_verified_at: o.payment_verified_at ?? null,
    payment_audit_log: Array.isArray(o.payment_audit_log)
      ? (o.payment_audit_log as PaymentAuditEntry[])
      : [],
    stock_decremented: Boolean(o.stock_decremented),
    stock_restored: Boolean(o.stock_restored),
    subtotal: Number(o.subtotal || 0),
    discount: Number(o.discount_total ?? o.discount ?? 0),
    shipping_fee: Number(o.shipping_fee || 0),
    tax: Number(o.tax_total ?? o.tax ?? 0),
    total: Number(o.total || 0),
    is_read: Boolean(o.is_read),
    is_archived: Boolean(resolvedArchivedAt),
    archived_at: resolvedArchivedAt,
    invoice_number: primaryInvoice?.invoice_number || null,
    has_invoice: Boolean(primaryInvoice),
    notes: o.notes || null,
    shipping_address: normalizedShipping,
    billing_address: o.billing_address
      ? normalizeAddressSnapshot(o.billing_address)
      : normalizedShipping,
    placed_at: o.created_at || o.placed_at,
    updated_at: o.updated_at,
    customer: rawProfile
      ? {
          id: rawProfile.id,
          full_name: rawProfile.full_name,
          email: rawProfile.email || o.customer_email || null,
          phone: rawProfile.phone || o.customer_phone || null,
          avatar_url: rawProfile.avatar_url,
        }
      : o.customer_name || o.customer_email
        ? {
            id: o.user_id || "",
            full_name: o.customer_name || null,
            email: o.customer_email || null,
            phone: o.customer_phone || null,
            avatar_url: null,
          }
        : null,
    items: (o.order_items || []).map((it: any) => ({
      id: it.id,
      order_id: it.order_id,
      product_id: it.product_id,
      variant_id: it.variant_id || null,
      product_name: it.product_name,
      variant_name: it.variant_name || null,
      unit_price: Number(it.unit_price || 0),
      quantity: Number(it.quantity || 0),
      subtotal: Number(
        it.line_total ?? it.subtotal ?? Number(it.unit_price || 0) * Number(it.quantity || 0)
      ),
      image_url: it.image_url || null,
    })),
    can_cancel: isOrderCancellableByCustomer({
      status: o.status,
      payment_method: o.payment_method,
      payment_status: effectivePaymentStatusForCancel,
    }),
    action_history: [...rawHistory]
      .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
      .map((h: any) => ({
        action: h.note || `Order marked as ${h.status}`,
        status: (h.status || o.status) as OrderStatus,
        timestamp: h.created_at,
        note: h.note || undefined,
      })),
  };
}

/**
 * Standardizes any address object or JSONB snapshot (from database, checkout, or stored procedure)
 * into a complete, clean AddressSnapshot.
 * Resolves full_name, phone, address_line1 / line1 / street / house_no, address_line2 / line2 / locality,
 * landmark, city, state, postal_code, and country without undefined or blank labels.
 */
export function normalizeAddressSnapshot(
  raw: any,
  fallbackType: "shipping" | "billing" = "shipping"
): AddressSnapshot {
  if (!raw) {
    return {
      full_name: "",
      phone: "",
      address_line1: "",
      address_line2: null,
      landmark: null,
      city: "",
      state: "",
      postal_code: "",
      country: "India",
      type: fallbackType,
    };
  }

  let data = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      data = { address_line1: raw };
    }
  }

  const fullName =
    data.full_name ||
    data.fullName ||
    data.name ||
    data.recipient_name ||
    "";

  const phone =
    data.phone ||
    data.mobile ||
    data.phoneNumber ||
    data.phone_number ||
    data.contact ||
    "";

  const line1 =
    data.address_line1 ||
    data.line1 ||
    data.street ||
    data.house_no ||
    data.building ||
    data.flat ||
    data.address ||
    "";

  const line2 =
    data.address_line2 ||
    data.line2 ||
    data.locality ||
    data.area ||
    data.apartment ||
    null;

  const landmark =
    data.landmark ||
    data.land_mark ||
    null;

  const city =
    data.city ||
    data.district ||
    data.town ||
    "";

  const state =
    data.state ||
    data.province ||
    data.region ||
    "";

  const postalCode =
    data.postal_code ||
    data.postalCode ||
    data.pincode ||
    data.pin_code ||
    data.pin ||
    data.zip ||
    data.zip_code ||
    "";

  const country =
    data.country ||
    data.country_code ||
    "India";

  const cleanLine1 = String(line1 || "").trim();
  const cleanLine2 = line2 ? String(line2).trim() : null;
  const cleanLandmark = landmark ? String(landmark).trim() : null;

  return {
    full_name: String(fullName || "").trim(),
    phone: String(phone || "").trim(),
    address_line1: cleanLine1,
    address_line2: cleanLine2,
    landmark: cleanLandmark,
    line1: cleanLine1,
    line2: cleanLine2,
    street: cleanLine1,
    locality: cleanLine2,
    area: cleanLine2,
    city: String(city || "").trim(),
    state: String(state || "").trim(),
    postal_code: String(postalCode || "").trim(),
    country: String(country || "India").trim() || "India",
    type: data.type || fallbackType,
    ...(data.email ? { email: String(data.email).trim() } : {}),
  } as AddressSnapshot;
}

/**
 * Returns all orders for a specific user ordered by newest first
 */
export async function getUserOrders(userId: string): Promise<OrderDetails[]> {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    initDemoOrdersIfEmpty();
    const list = demoOrdersStore.get(userId) || [];
    return [...list].sort(
      (a, b) => new Date(b.placed_at).getTime() - new Date(a.placed_at).getTime()
    );
  }

  const supabase = await createClient();

  const { data: orders, error } = await (supabase as any)
    .from("orders")
    .select(BASE_ORDER_SELECT)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !orders) {
    console.error("[getUserOrders] Query error:", error?.message);
    return [];
  }

  return attachRazorpayInvoiceColumns(supabase, orders.map(mapDbOrderToOrderDetails));
}

async function attachRazorpayInvoiceColumns(
  supabase: any,
  list: OrderDetails[]
): Promise<OrderDetails[]> {
  if (list.length === 0) return list;
  try {
    const ids = list.map((o) => o.id).filter(Boolean);
    const { data, error } = await supabase
      .from("orders")
      .select("id, razorpay_invoice_id, invoice_url")
      .in("id", ids);

    if (error || !Array.isArray(data)) {
      return list;
    }

    const byId = new Map<string, { razorpay_invoice_id?: string | null; invoice_url?: string | null }>();
    for (const row of data) {
      if (row?.id) byId.set(row.id, row);
    }

    return list.map((o) => {
      const extra = byId.get(o.id);
      if (!extra) return o;
      return {
        ...o,
        razorpay_invoice_id: extra.razorpay_invoice_id ?? o.razorpay_invoice_id ?? null,
        invoice_url: extra.invoice_url ?? o.invoice_url ?? null,
      };
    });
  } catch {
    return list;
  }
}

/**
 * Returns a single order by ID for the authorized user
 */
export async function getOrderById(
  orderId: string,
  userId: string
): Promise<OrderDetails | null> {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    initDemoOrdersIfEmpty();
    const list = demoOrdersStore.get(userId) || [];
    const found = list.find((o) => o.id === orderId || o.order_number === orderId);
    return found
      ? {
          ...found,
          can_cancel: isOrderCancellableByCustomer(found),
        }
      : null;
  }

  const supabase = await createClient();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId);
  const cleanLookup = orderId.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanLookup) return null;

  const { data: order, error } = await (supabase as any)
    .from("orders")
    .select(BASE_ORDER_SELECT)
    .eq(isUuid ? "id" : "order_number", cleanLookup)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !order) {
    return null;
  }

  const [enriched] = await attachRazorpayInvoiceColumns(supabase, [
    mapDbOrderToOrderDetails(order),
  ]);
  return enriched || null;
}

/**
 * Returns all orders across all customers for store administration
 */
export async function getAdminOrders(
  filterParams?: AdminOrderFilterParams
): Promise<AdminOrderListResult> {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    const all = initDemoOrdersIfEmpty();
    let filtered = [...all];

    if (filterParams?.status && filterParams.status !== "all") {
      filtered = filtered.filter((o) => o.status === filterParams.status);
    }

    if (filterParams?.paymentStatus && filterParams.paymentStatus !== "all") {
      filtered = filtered.filter((o) => o.payment_status === filterParams.paymentStatus);
    }

    if (filterParams?.paymentMethod && filterParams.paymentMethod !== "all") {
      filtered = filtered.filter((o) => o.payment_method === filterParams.paymentMethod);
    }

    if (filterParams?.searchQuery?.trim()) {
      const q = filterParams.searchQuery.toLowerCase().trim();
      filtered = filtered.filter((o) => {
        const orderNum = o.order_number.toLowerCase();
        const custName = (o.customer?.full_name || o.shipping_address.full_name || "").toLowerCase();
        const phone = (o.shipping_address.phone || "").toLowerCase();
        const city = (o.shipping_address.city || "").toLowerCase();
        return (
          orderNum.includes(q) ||
          custName.includes(q) ||
          phone.includes(q) ||
          city.includes(q)
        );
      });
    }

    filtered.sort(
      (a, b) => new Date(b.placed_at).getTime() - new Date(a.placed_at).getTime()
    );

    const counts = {
      pending: all.filter((o) => o.status === "pending").length,
      confirmed: all.filter((o) => o.status === "confirmed").length,
      processing: all.filter((o) => o.status === "processing").length,
      shipped: all.filter((o) => o.status === "shipped").length,
      delivered: all.filter((o) => o.status === "delivered").length,
      cancelled: all.filter((o) => o.status === "cancelled").length,
      refunded: all.filter((o) => o.status === "refunded").length,
    };

    const totalRevenue = all
      .filter((o) => o.status !== "cancelled" && o.status !== "refunded")
      .reduce((sum, o) => sum + o.total, 0);

    return {
      orders: filtered,
      totalCount: filtered.length,
      pendingCount: counts.pending,
      confirmedCount: counts.confirmed,
      processingCount: counts.processing,
      shippedCount: counts.shipped,
      deliveredCount: counts.delivered,
      cancelledCount: counts.cancelled,
      refundedCount: counts.refunded,
      totalRevenue,
    };
  }

  const supabase = await createClient();

  const baseSelectWithFk = `
    ${BASE_ORDER_SELECT},
    profiles:profiles!orders_user_id_fkey(id, full_name, avatar_url, phone, email)
  `;
  const fallbackSelectWithoutProfile = BASE_ORDER_SELECT;

  let query = (supabase as any)
    .from("orders")
    .select(baseSelectWithFk)
    .order("created_at", { ascending: false });

  if (filterParams?.status && filterParams.status !== "all") {
    const dbFilterStatus =
      filterParams.status === "confirmed" ||
      filterParams.status === "processing" ||
      filterParams.status === "shipped"
        ? "in_progress"
        : filterParams.status === "refunded"
          ? null
          : filterParams.status;
    if (dbFilterStatus) {
      query = query.eq("status", dbFilterStatus as any);
    } else if (filterParams.status === "refunded") {
      query = query.eq("payment_status", "refunded");
    }
  }

  if (filterParams?.paymentStatus && filterParams.paymentStatus !== "all") {
    query = query.eq("payment_status", filterParams.paymentStatus);
  }

  if (filterParams?.paymentMethod && filterParams.paymentMethod !== "all") {
    query = query.eq("payment_method", filterParams.paymentMethod);
  }

  const primaryRes = await query;
  let dbOrders: any[] | null = primaryRes.data;
  let error: any = primaryRes.error;

  // Handle relationship ambiguity fallback if constraint name differs or PostgREST version differs
  if (error && (error.message.includes("relationship") || error.message.includes("embed") || error.message.includes("fkey"))) {
    console.warn("[getAdminOrders] Retrying with user_id relationship identifier:", error.message);
    const retrySelect = baseSelectWithFk.replace(
      "profiles:profiles!orders_user_id_fkey",
      "profiles:profiles!user_id"
    );
    let retryQuery = (supabase as any)
      .from("orders")
      .select(retrySelect)
      .order("created_at", { ascending: false });

    if (filterParams?.status && filterParams.status !== "all") {
      retryQuery = retryQuery.eq("status", filterParams.status as any);
    }
    if (filterParams?.paymentStatus && filterParams.paymentStatus !== "all") {
      retryQuery = retryQuery.eq("payment_status", filterParams.paymentStatus);
    }
    if (filterParams?.paymentMethod && filterParams.paymentMethod !== "all") {
      retryQuery = retryQuery.eq("payment_method", filterParams.paymentMethod);
    }

    const retryRes = await retryQuery;
    if (!retryRes.error && retryRes.data) {
      dbOrders = retryRes.data;
      error = null;
    } else {
      // Direct query using customer fields directly from orders table
      console.warn("[getAdminOrders] Retrying with direct customer fields without profile embed:", retryRes.error?.message);
      let fallbackQuery = (supabase as any)
        .from("orders")
        .select(fallbackSelectWithoutProfile)
        .order("created_at", { ascending: false });

      if (filterParams?.status && filterParams.status !== "all") {
        fallbackQuery = fallbackQuery.eq("status", filterParams.status as any);
      }
      if (filterParams?.paymentStatus && filterParams.paymentStatus !== "all") {
        fallbackQuery = fallbackQuery.eq("payment_status", filterParams.paymentStatus);
      }
      if (filterParams?.paymentMethod && filterParams.paymentMethod !== "all") {
        fallbackQuery = fallbackQuery.eq("payment_method", filterParams.paymentMethod);
      }

      const fallbackRes = await fallbackQuery;
      if (!fallbackRes.error && fallbackRes.data) {
        dbOrders = fallbackRes.data;
        error = null;
      }
    }
  }

  if (error || !dbOrders) {
    console.error("[getAdminOrders] Error fetching orders:", error?.message);
    return {
      orders: [],
      totalCount: 0,
      pendingCount: 0,
      confirmedCount: 0,
      processingCount: 0,
      shippedCount: 0,
      deliveredCount: 0,
      cancelledCount: 0,
      refundedCount: 0,
      totalRevenue: 0,
    };
  }

  let mapped: OrderDetails[] = dbOrders
    .map(mapDbOrderToOrderDetails)
    .filter((o) => !o.is_archived);

  if (
    filterParams?.status &&
    ["confirmed", "processing", "shipped", "in_progress"].includes(filterParams.status)
  ) {
    if (filterParams.status !== "in_progress") {
      mapped = mapped.filter((o) => o.status === filterParams.status);
    }
  }

  if (filterParams?.searchQuery?.trim()) {
    const q = filterParams.searchQuery.toLowerCase().trim();
    mapped = mapped.filter((o) => {
      const orderNum = o.order_number.toLowerCase();
      const custName = (o.customer?.full_name || o.shipping_address?.full_name || "").toLowerCase();
      const phone = (o.shipping_address?.phone || "").toLowerCase();
      const city = (o.shipping_address?.city || "").toLowerCase();
      return (
        orderNum.includes(q) ||
        custName.includes(q) ||
        phone.includes(q) ||
        city.includes(q)
      );
    });
  }

  // Calculate status counts (active non-archived orders)
  const { data: allStatuses } = await supabase
    .from("orders")
    .select("status, is_read, total, notes");

  let pendingCount = 0;
  let confirmedCount = 0;
  let processingCount = 0;
  let shippedCount = 0;
  let deliveredCount = 0;
  let cancelledCount = 0;
  let refundedCount = 0;
  let totalRevenue = 0;

  // Exact KPIs as required:
  // 1. Total Orders: Count all orders received
  // 2. New Orders: is_read = false
  // 3. Delivered Orders: status = 'delivered'
  // 4. In Progress Orders: is_read = true AND status not in ('delivered', 'cancelled')
  let kpiTotalOrders = 0;
  let kpiNewOrders = 0;
  let kpiDeliveredOrders = 0;
  let kpiInProgressOrders = 0;

  if (allStatuses) {
    const activeStatuses = allStatuses.filter(
      (row: any) =>
        !row.archived_at &&
        !(typeof row.notes === "string" && row.notes.includes("[ARCHIVED_AT:"))
    );
    kpiTotalOrders = activeStatuses.length;
    for (const row of activeStatuses) {
      const isRead = Boolean(row.is_read);
      if (!isRead) {
        kpiNewOrders++;
      }
      if (row.status === "delivered") {
        kpiDeliveredOrders++;
        deliveredCount++;
        shippedCount++;
      } else if (row.status === "pending") {
        pendingCount++;
        if (isRead) {
          kpiInProgressOrders++;
        }
      } else if (row.status === "in_progress") {
        confirmedCount++;
        processingCount++;
        if (isRead) {
          kpiInProgressOrders++;
        }
      } else if (row.status === "cancelled") {
        cancelledCount++;
      } else {
        if (isRead && row.status !== "refunded") {
          kpiInProgressOrders++;
        }
      }

      if (row.status !== "cancelled") {
        totalRevenue += Number((row as any).total || 0);
      }
    }
  }

  // Also query admin_order_stats if available for ultimate database consistency
  try {
    const { data: rpcStats } = await supabase.rpc("admin_order_stats" as any);
    if (rpcStats && typeof rpcStats === "object") {
      const s = rpcStats as any;
      if (typeof s.total_orders === "number") kpiTotalOrders = s.total_orders;
      if (typeof s.new_orders === "number") kpiNewOrders = s.new_orders;
      if (typeof s.delivered_orders === "number") kpiDeliveredOrders = s.delivered_orders;
      if (typeof s.in_progress === "number") kpiInProgressOrders = s.in_progress;
    }
  } catch {
    // If RPC unavailable or permissions check, fallback values from table scan are already computed
  }

  return {
    orders: mapped,
    totalCount: mapped.length,
    pendingCount,
    confirmedCount,
    processingCount,
    shippedCount,
    deliveredCount,
    cancelledCount,
    refundedCount,
    totalRevenue,
    kpis: {
      totalOrders: kpiTotalOrders,
      newOrders: kpiNewOrders,
      deliveredOrders: kpiDeliveredOrders,
      inProgressOrders: kpiInProgressOrders,
    },
  };
}

/**
 * Returns full details for a single order by ID or order_number for admin inspection
 */
export async function getAdminOrderById(orderId: string): Promise<OrderDetails | null> {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    const all = initDemoOrdersIfEmpty();
    const found = all.find((o) => o.id === orderId || o.order_number === orderId);
    return found || null;
  }

  const supabase = await createClient();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId);
  const cleanLookup = orderId.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanLookup) return null;

  const lookupCol = isUuid ? "id" : "order_number";
  const singleSelectWithFk = `
    ${BASE_ORDER_SELECT},
    profiles:profiles!orders_user_id_fkey(id, full_name, avatar_url, phone, email)
  `;

  const primarySingleRes = await (supabase as any)
    .from("orders")
    .select(singleSelectWithFk)
    .eq(lookupCol, cleanLookup)
    .maybeSingle();

  let order: any = primarySingleRes.data;
  let error: any = primarySingleRes.error;

  if (error && (error.message.includes("relationship") || error.message.includes("embed") || error.message.includes("fkey"))) {
    console.warn("[getAdminOrderById] Retrying with user_id relationship identifier:", error.message);
    const retrySelect = singleSelectWithFk.replace(
      "profiles:profiles!orders_user_id_fkey",
      "profiles:profiles!user_id"
    );
    const retryRes = await (supabase as any)
      .from("orders")
      .select(retrySelect)
      .eq(lookupCol, cleanLookup)
      .maybeSingle();

    if (!retryRes.error && retryRes.data) {
      order = retryRes.data;
      error = null;
    } else {
      console.warn("[getAdminOrderById] Retrying with direct customer fields without profile embed:", retryRes.error?.message);
      const fallbackRes = await (supabase as any)
        .from("orders")
        .select(BASE_ORDER_SELECT)
        .eq(lookupCol, cleanLookup)
        .maybeSingle();

      if (!fallbackRes.error && fallbackRes.data) {
        order = fallbackRes.data;
        error = null;
      }
    }
  }

  if (error || !order) {
    return null;
  }

  const [enriched] = await attachRazorpayInvoiceColumns(supabase, [
    mapDbOrderToOrderDetails(order),
  ]);
  return enriched || null;
}

/**
 * Public Order Tracking Lookup:
 * Allows a patron to look up order status and milestone progression by order_number and phone/email verification.
 * Verifies contact against shipping_address phone or email to prevent unauthorized data exposure.
 */
function sanitizePublicTrackingOrder(order: OrderDetails): OrderDetails {
  const safeAddr: AddressSnapshot = order.shipping_address
    ? {
        full_name: order.shipping_address.full_name,
        phone: maskPhone(order.shipping_address.phone),
        address_line1: "",
        address_line2: null,
        city: order.shipping_address.city,
        state: order.shipping_address.state,
        postal_code: order.shipping_address.postal_code,
        country: order.shipping_address.country || "India",
      }
    : {
        full_name: "",
        phone: "",
        address_line1: "",
        address_line2: null,
        city: "",
        state: "",
        postal_code: "",
        country: "India",
      };

  return {
    ...order,
    user_id: "",
    razorpay_invoice_id: null,
    invoice_url: null,
    razorpay_payment_id: null,
    razorpay_signature: null,
    payment_audit_log: [],
    shipping_address: safeAddr,
    billing_address: null,
    customer: order.customer
      ? {
          id: "",
          full_name: order.customer.full_name,
          email: maskEmail(order.customer.email),
          phone: maskPhone(order.customer.phone),
          avatar_url: null,
        }
      : null,
  };
}

function isContactAuthorizedForOrder(
  rawInputContact: string,
  phoneCandidates: Array<string | null | undefined>,
  emailCandidates: Array<string | null | undefined>
): boolean {
  const trimmed = rawInputContact.trim();
  const normalizedEmail = trimmed.toLowerCase();
  const isEmailInput = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);

  if (isEmailInput) {
    return emailCandidates.some(
      (e) => Boolean(e) && e!.trim().toLowerCase() === normalizedEmail
    );
  }

  const inputDigits = trimmed.replace(/\D/g, "");
  // Require at least 10 digits so partial suffixes like "0" or "91" cannot brute-force orders
  if (inputDigits.length < 10) {
    return false;
  }
  const inputLast10 = inputDigits.slice(-10);

  return phoneCandidates.some((rawPhone) => {
    const storedDigits = (rawPhone || "").replace(/\D/g, "");
    if (storedDigits.length < 10) return false;
    return storedDigits === inputDigits || storedDigits.slice(-10) === inputLast10;
  });
}

export async function trackPublicOrder(
  orderNumber: string,
  contact: string
): Promise<OrderDetails | null> {
  const cleanOrderNumber = orderNumber.trim().toUpperCase();
  const trimmedContact = contact.trim();

  if (!cleanOrderNumber || !trimmedContact) {
    return null;
  }

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    initDemoOrdersIfEmpty();
    const allOrders: OrderDetails[] = [];
    for (const list of demoOrdersStore.values()) {
      allOrders.push(...list);
    }

    const found = allOrders.find(
      (o) => o.order_number.toUpperCase() === cleanOrderNumber || o.id === orderNumber.trim()
    );

    if (!found) return null;

    const authorized = isContactAuthorizedForOrder(
      trimmedContact,
      [found.shipping_address?.phone, found.customer?.phone],
      [found.customer?.email]
    );
    if (!authorized) {
      return null;
    }

    return sanitizePublicTrackingOrder(found);
  }

  const supabase = await createClient();
  const { data: order, error } = await (supabase as any)
    .from("orders")
    .select(BASE_ORDER_SELECT)
    .ilike("order_number", cleanOrderNumber)
    .maybeSingle();

  if (error || !order) {
    return null;
  }

  const shippingAddr = order.shipping_address as any;
  let profilePhone: string | null = null;
  if (order.user_id) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("phone")
      .eq("id", order.user_id)
      .maybeSingle();
    profilePhone = profile?.phone || null;
  }

  const authorized = isContactAuthorizedForOrder(
    trimmedContact,
    [shippingAddr?.phone, (order as any).customer_phone, profilePhone],
    [shippingAddr?.email, (order as any).customer_email]
  );
  if (!authorized) {
    return null;
  }

  return sanitizePublicTrackingOrder(mapDbOrderToOrderDetails(order));
}

export function getDemoOrdersStore() {
  return demoOrdersStore;
}

export function getDemoWebhookEventsStore() {
  return demoWebhookEventsStore;
}

