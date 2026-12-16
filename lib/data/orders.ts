import { createClient } from "@/lib/supabase/server";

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

  const { data: orders, error } = await supabase
    .from("orders")
    .select(`
      *,
      order_items (
        id,
        order_id,
        product_id,
        variant_id,
        product_name,
        variant_name,
        unit_price,
        quantity,
        subtotal
      )
    `)
    .eq("user_id", userId)
    .order("placed_at", { ascending: false });

  if (error || !orders) {
    console.error("[getUserOrders] Query error:", error?.message);
    return [];
  }

  return orders.map((o: any) => mapDbOrderRow(o));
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
    return found ? { ...found, can_cancel: found.status === "pending" } : null;
  }

  const supabase = await createClient();

  const { data: order, error } = await supabase
    .from("orders")
    .select(`
      *,
      order_items (
        id,
        order_id,
        product_id,
        variant_id,
        product_name,
        variant_name,
        unit_price,
        quantity,
        subtotal
      )
    `)
    .eq("id", orderId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !order) {
    return null;
  }

  return mapDbOrderRow(order);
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

  let query = supabase
    .from("orders")
    .select(`
      *,
      profiles:profiles(id, full_name, avatar_url, phone),
      order_items (
        id,
        order_id,
        product_id,
        variant_id,
        product_name,
        variant_name,
        unit_price,
        quantity,
        subtotal
      )
    `)
    .order("placed_at", { ascending: false });

  if (filterParams?.status && filterParams.status !== "all") {
    query = query.eq("status", filterParams.status);
  }

  if (filterParams?.paymentStatus && filterParams.paymentStatus !== "all") {
    query = query.eq("payment_status", filterParams.paymentStatus);
  }

  if (filterParams?.paymentMethod && filterParams.paymentMethod !== "all") {
    query = query.eq("payment_method", filterParams.paymentMethod);
  }

  const { data: dbOrders, error } = await query;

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

  let mapped: OrderDetails[] = dbOrders.map((o: any) => {
    const rawProfile = Array.isArray(o.profiles) ? o.profiles[0] : o.profiles;
    const customer = rawProfile
      ? {
          id: rawProfile.id,
          full_name: rawProfile.full_name,
          email: null,
          phone: rawProfile.phone,
          avatar_url: rawProfile.avatar_url,
        }
      : null;
    return mapDbOrderRow(o, customer);
  });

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

  // Calculate status counts
  const { data: allStatuses } = await supabase
    .from("orders")
    .select("status, total");

  let pendingCount = 0;
  let confirmedCount = 0;
  let processingCount = 0;
  let shippedCount = 0;
  let deliveredCount = 0;
  let cancelledCount = 0;
  let refundedCount = 0;
  let totalRevenue = 0;

  if (allStatuses) {
    for (const row of allStatuses) {
      if (row.status === "pending") pendingCount++;
      else if (row.status === "confirmed") confirmedCount++;
      else if (row.status === "processing") processingCount++;
      else if (row.status === "shipped") shippedCount++;
      else if (row.status === "delivered") deliveredCount++;
      else if (row.status === "cancelled") cancelledCount++;
      else if (row.status === "refunded") refundedCount++;

      if (row.status !== "cancelled" && row.status !== "refunded") {
        totalRevenue += Number(row.total || 0);
      }
    }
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

  let orderQuery = supabase
    .from("orders")
    .select(`
      *,
      profiles:profiles(id, full_name, avatar_url, phone),
      order_items (
        id,
        order_id,
        product_id,
        variant_id,
        product_name,
        variant_name,
        unit_price,
        quantity,
        subtotal
      )
    `);

  orderQuery = isUuid
    ? orderQuery.eq("id", cleanLookup)
    : orderQuery.eq("order_number", cleanLookup);

  const { data: order, error } = await orderQuery.maybeSingle();

  if (error || !order) {
    return null;
  }

  const rawProfile = Array.isArray((order as any).profiles)
    ? (order as any).profiles[0]
    : (order as any).profiles;

  const customer = rawProfile
    ? {
        id: rawProfile.id,
        full_name: rawProfile.full_name,
        email: null,
        phone: rawProfile.phone,
        avatar_url: rawProfile.avatar_url,
      }
    : null;

  return mapDbOrderRow(order, customer);
}

/**
 * Public Order Tracking Lookup:
 * Allows a patron to look up order status and milestone progression by order_number and phone/email verification.
 * Verifies contact against shipping_address phone or email to prevent unauthorized data exposure.
 */
export async function trackPublicOrder(
  orderNumber: string,
  contact: string
): Promise<OrderDetails | null> {
  const cleanOrderNumber = orderNumber.trim().toUpperCase();
  const cleanContact = contact.trim().toLowerCase().replace(/[\s\-\(\)\+]/g, "");

  if (!cleanOrderNumber || !cleanContact) {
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

    // Contact verification
    const phone = (found.shipping_address?.phone || "").replace(/[\s\-\(\)\+]/g, "");
    const email = (found.customer?.email || "").toLowerCase();
    const phoneMatches = phone && (phone.endsWith(cleanContact) || cleanContact.endsWith(phone));
    const emailMatches = email && email === contact.trim().toLowerCase();

    // If contact is roughly matching or demo phone is present
    if (!phoneMatches && !emailMatches && !phone.includes(cleanContact)) {
      return null;
    }

    return found;
  }

  const supabase = await createClient();
  const { data: order, error } = await supabase
    .from("orders")
    .select(`
      *,
      order_items (
        id,
        order_id,
        product_id,
        variant_id,
        product_name,
        variant_name,
        unit_price,
        quantity,
        subtotal
      )
    `)
    .ilike("order_number", cleanOrderNumber)
    .maybeSingle();

  if (error || !order) {
    return null;
  }

  const shippingAddr = order.shipping_address as any;
  const billingAddr = order.billing_address as any;
  const phone = (shippingAddr?.phone || billingAddr?.phone || "").replace(/[\s\-\(\)\+]/g, "");
  const shippingEmail = (shippingAddr?.email || billingAddr?.email || "").trim().toLowerCase();
  const phoneMatches = phone && (phone.endsWith(cleanContact) || cleanContact.endsWith(phone));
  const emailMatches = shippingEmail && shippingEmail === contact.trim().toLowerCase();

  if (!phoneMatches && !emailMatches) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("phone")
      .eq("id", order.user_id)
      .maybeSingle();

    const profilePhone = (profile?.phone || "").replace(/[\s\-\(\)\+]/g, "");
    const profilePhoneMatches = profilePhone && (profilePhone.endsWith(cleanContact) || cleanContact.endsWith(profilePhone));

    if (!profilePhoneMatches) {
      return null;
    }
  }

  return mapDbOrderRow(order);
}

export function getDemoOrdersStore() {
  return demoOrdersStore;
}

export function getDemoWebhookEventsStore() {
  return demoWebhookEventsStore;
}

