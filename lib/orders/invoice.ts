import type { OrderDetails } from "@/lib/data/order-types";

export interface InvoiceStatusBadge {
  label: string;
  tone: "paid" | "failed" | "refunded" | "pending";
}

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const unit = n % 10;
  return unit > 0 ? `${TENS[ten]} ${ONES[unit]}` : TENS[ten];
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  const parts: string[] = [];

  const crore = Math.floor(num / 10_000_000);
  num %= 10_000_000;
  const lakh = Math.floor(num / 100_000);
  num %= 100_000;
  const thousand = Math.floor(num / 1_000);
  num %= 1_000;
  const hundred = Math.floor(num / 100);
  const rest = num % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));

  return parts.join(" ");
}

/**
 * Formats an INR amount in authentic Indian numbering words (Crore / Lakh / Thousand)
 * matching standard Indian Razorpay GST/retail invoices.
 */
export function amountToIndianWords(amount: number): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const paiseTotal = Math.round(safe * 100);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;

  const rupeeWords = `Indian Rupees ${integerToIndianWords(rupees)}`;
  if (paise > 0) {
    return `${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeeWords} Only`;
}

export function getInvoiceNumber(order: OrderDetails): string {
  if (order.invoice_number && order.invoice_number.trim()) {
    return order.invoice_number.trim();
  }
  return `INV-${order.order_number}`;
}

export function getInvoicePaymentBadge(order: OrderDetails): InvoiceStatusBadge {
  const status = (order.payment_status || "pending").toLowerCase();
  if (status === "paid" || status === "captured") {
    return { label: "PAID", tone: "paid" };
  }
  if (status === "refunded" || status === "partially_refunded") {
    return {
      label: status === "partially_refunded" ? "PARTIALLY REFUNDED" : "REFUNDED",
      tone: "refunded",
    };
  }
  if (status === "failed" || status === "cancelled" || status === "voided") {
    return {
      label: status === "cancelled" ? "CANCELLED" : "PAYMENT FAILED",
      tone: "failed",
    };
  }
  if (status === "authorized") {
    return { label: "AUTHORIZED", tone: "pending" };
  }
  return {
    label: order.payment_method === "cod" ? "COD PENDING" : "PAYMENT PENDING",
    tone: "pending",
  };
}

export function formatInvoicePaymentMethod(order: OrderDetails): string {
  const method = (order.payment_method || "").toLowerCase();
  if (method === "cod") return "Cash on Delivery";
  const gw = (order.gateway_payment_method || "").trim();
  if (gw && gw !== "razorpay" && gw !== "online") {
    return `Razorpay (${gw.toUpperCase()})`;
  }
  return "Razorpay Online";
}

export function getInvoiceAmountPaid(order: OrderDetails): number {
  const status = (order.payment_status || "").toLowerCase();
  if (status === "paid" || status === "captured") {
    return Number(order.total || 0);
  }
  if (status === "refunded") {
    const refunded = (order.refunded_amount_paise || 0) / 100;
    return Math.max(0, Number(order.total || 0) - refunded);
  }
  return 0;
}
