export type OrderStatus =
  | "pending"
  | "in_progress"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type PaymentStatus = "pending" | "paid" | "failed" | "partially_refunded" | "refunded" | "voided";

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
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: string | null;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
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
  stock_decremented?: boolean;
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
 * Valid business state transition rules.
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

export const VALID_PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  pending: ["paid", "failed", "voided"],
  failed: ["pending", "paid", "voided"],
  paid: ["partially_refunded", "refunded"],
  partially_refunded: ["refunded"],
  refunded: [],
  voided: [],
};

export function canTransitionPaymentStatus(
  current: PaymentStatus,
  next: PaymentStatus
): boolean {
  if (current === next) return false;
  const allowed = VALID_PAYMENT_TRANSITIONS[current] || [];
  return allowed.includes(next);
}
