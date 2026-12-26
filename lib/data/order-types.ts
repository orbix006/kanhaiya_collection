export type OrderStatus =
  | "pending"
  | "in_progress"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type FulfillmentStatus = OrderStatus;

export type ShippingStatus =
  | "not_shipped"
  | "label_created"
  | "in_transit"
  | "delivered"
  | "returned";

export type PaymentStatus =
  | "created"
  | "pending"
  | "authorized"
  | "captured"
  | "paid" // legacy database compatibility alias for 'captured'
  | "failed"
  | "partially_refunded"
  | "cancelled"
  | "refunded"
  | "voided";

/**
 * Returns true if the order was placed via online payment (Razorpay) and payment has been captured/paid.
 */
export function isOnlinePaidOrder(order: {
  payment_method?: string | null;
  payment_status?: string | null;
}): boolean {
  const method = (order.payment_method || "").trim().toLowerCase();
  const payStatus = (order.payment_status || "").trim().toLowerCase();
  const isOnline = method === "online" || method === "razorpay";
  const isPaid =
    payStatus === "paid" ||
    payStatus === "captured" ||
    payStatus === "succeeded" ||
    payStatus === "partially_refunded" ||
    payStatus === "refunded";
  return isOnline && isPaid;
}

/**
 * Customer self-cancellation is allowed ONLY while status is 'pending' AND online payment has NOT been captured/paid.
 */
export function isOrderCancellableByCustomer(order: {
  status?: string | null;
  payment_method?: string | null;
  payment_status?: string | null;
}): boolean {
  return order.status === "pending" && !isOnlinePaidOrder(order);
}

export type RefundStatus = "pending" | "processed" | "failed";

export interface RefundRecord {
  refundId: string;
  amountPaise: number;
  status: RefundStatus;
  reason?: string | null;
  requestedBy?: string | null;
  requestedAt: string;
  processedAt?: string | null;
  errorMessage?: string | null;
}

export interface PaymentAuditEntry {
  event: string;
  from_status?: string | null;
  to_status: string;
  actor: "system" | "customer" | "webhook" | "admin" | "reconciliation";
  correlation_id?: string | null;
  razorpay_payment_id?: string | null;
  razorpay_refund_id?: string | null;
  event_id?: string | null;
  note?: string;
  timestamp: string;
}

export interface AddressSnapshot {
  full_name: string;
  phone: string;
  address_line1: string;
  address_line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  type?: "shipping" | "billing";
  line1?: string;
  line2?: string | null;
  street?: string | null;
  locality?: string | null;
  area?: string | null;
}

export interface OrderItemSnapshot {
  id: string;
  order_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  variant_name: string | null;
  unit_price: number;
  quantity: number;
  subtotal: number;
  image_url?: string | null;
}

export interface OrderCustomerInfo {
  id: string;
  full_name: string | null;
  email?: string | null;
  phone: string | null;
  avatar_url: string | null;
}

export interface OrderActionLog {
  action: string;
  status: OrderStatus;
  timestamp: string;
  note?: string;
}

export interface OrderDetails {
  id: string;
  user_id: string;
  order_number: string;
  /** Fulfillment lifecycle status (kept separate from payment_status) */
  status: OrderStatus;
  fulfillment_status?: FulfillmentStatus;
  shipping_status?: ShippingStatus;
  payment_status: PaymentStatus;
  payment_method: string | null;
  razorpay_order_id: string | null;
  razorpay_invoice_id?: string | null;
  invoice_url?: string | null;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  razorpay_refund_ids?: string[];
  refund_records?: RefundRecord[];
  refunded_amount_paise?: number;
  amount_paise?: number | null;
  currency?: string;
  gateway_payment_method?: string | null;
  gateway_fee_paise?: number | null;
  gateway_tax_paise?: number | null;
  captured_at?: string | null;
  expires_at?: string | null;
  payment_verified_at?: string | null;
  payment_audit_log?: PaymentAuditEntry[];
  stock_decremented?: boolean;
  stock_restored?: boolean;
  subtotal: number;
  discount: number;
  shipping_fee: number;
  tax: number;
  total: number;
  shipping_address: AddressSnapshot;
  billing_address: AddressSnapshot | null;
  placed_at: string;
  updated_at: string;
  items: OrderItemSnapshot[];
  customer?: OrderCustomerInfo | null;
  can_cancel: boolean;
  notes?: string | null;
  is_read?: boolean;
  is_archived?: boolean;
  archived_at?: string | null;
  invoice_number?: string | null;
  has_invoice?: boolean;
  admin_action_taken?: boolean;
  action_history?: OrderActionLog[];
}

export interface AdminOrderFilterParams {
  searchQuery?: string;
  status?: OrderStatus | "all";
  paymentStatus?: PaymentStatus | "all";
  paymentMethod?: string | "all";
  page?: number;
  pageSize?: number;
}

export interface AdminOrderListResult {
  orders: OrderDetails[];
  totalCount: number;
  pendingCount: number;
  confirmedCount: number;
  processingCount: number;
  shippedCount: number;
  deliveredCount: number;
  cancelledCount: number;
  refundedCount: number;
  totalRevenue: number;
  kpis?: {
    totalOrders: number;
    newOrders: number;
    deliveredOrders: number;
    inProgressOrders: number;
  };
}

/**
 * Helper to determine if a payment has been settled/captured
 */
export function isPaymentSettled(status?: string | null): boolean {
  return status === "captured" || status === "paid";
}

/**
 * Maps fulfillment status cleanly to shipping status defaults
 */
export function deriveShippingStatus(
  fulfillmentStatus: OrderStatus,
  explicitShippingStatus?: ShippingStatus | null
): ShippingStatus {
  if (explicitShippingStatus) return explicitShippingStatus;
  switch (fulfillmentStatus) {
    case "processing":
      return "label_created";
    case "shipped":
      return "in_transit";
    case "delivered":
      return "delivered";
    case "refunded":
      return "returned";
    default:
      return "not_shipped";
  }
}

/**
 * Valid business state transition rules for fulfillment status.
 * Strictly guarantees that 'confirmed' can ONLY be transitioned into from 'pending'.
 * Once an order leaves 'pending' and enters 'confirmed' (or beyond), it cannot return to 'confirmed'.
 * This prevents duplicate execution of schema trigger trg_order_confirmation.
 */
export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "processing", "cancelled"],
  in_progress: ["processing", "shipped", "delivered", "cancelled"],
  confirmed: ["processing", "shipped", "delivered", "cancelled"],
  processing: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
  refunded: [],
};

export function canTransitionOrderStatus(
  current: OrderStatus,
  next: OrderStatus
): boolean {
  if (current === next) return false;
  const allowed = VALID_ORDER_TRANSITIONS[current] || [];
  return allowed.includes(next);
}

/**
 * Strict payment state machine:
 * created -> pending -> authorized -> captured / failed / cancelled / refunded
 */
export const VALID_PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  created: ["pending", "authorized", "captured", "failed", "cancelled", "voided"],
  pending: ["authorized", "captured", "paid", "failed", "cancelled", "voided"],
  authorized: ["captured", "paid", "failed", "cancelled", "partially_refunded", "refunded"],
  captured: ["partially_refunded", "refunded"],
  paid: ["partially_refunded", "refunded"],
  partially_refunded: ["refunded"],
  failed: ["pending", "authorized", "captured", "paid", "cancelled", "voided"],
  cancelled: [],
  refunded: [],
  voided: [],
};

export function canTransitionPaymentStatus(
  current: PaymentStatus,
  next: PaymentStatus
): boolean {
  if (current === next) return false;
  // Disallow alias bouncing between 'paid' and 'captured'
  if (
    (current === "paid" && next === "captured") ||
    (current === "captured" && next === "paid")
  ) {
    return false;
  }
  const allowed = VALID_PAYMENT_TRANSITIONS[current] || [];
  return allowed.includes(next);
}
