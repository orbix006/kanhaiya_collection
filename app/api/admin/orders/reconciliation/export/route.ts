import { NextRequest, NextResponse } from "next/server";
import { resolvePaymentActor } from "@/lib/services/payment-service";
import { getAdminOrders } from "@/lib/data/orders";
import { isPaymentSettled } from "@/lib/data/order-types";
import { maskPhone } from "@/lib/security/logger";
import { jsonWithCors } from "@/lib/security/payment-guard";

/**
 * Escapes CSV cells safely and neutralizes Excel/Sheets formula injection (=, +, -, @).
 */
export function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? "" : String(raw);
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

export async function GET(req: NextRequest) {
  const actor = await resolvePaymentActor();
  if (!actor) {
    return jsonWithCors(req, { error: "Authentication required.", requiresAuth: true }, 401);
  }
  if (!actor.isAdmin) {
    return jsonWithCors(req, { error: "Forbidden: Administrator access required." }, 403);
  }

  const paymentStatusFilter = req.nextUrl.searchParams.get("paymentStatus") || "all";
  const result = await getAdminOrders();

  const filtered = result.orders.filter((order) => {
    if (paymentStatusFilter !== "all" && order.payment_status !== paymentStatusFilter) {
      return false;
    }
    return true;
  });

  const headers = [
    "Internal Order ID",
    "Order Number",
    "Razorpay Order ID",
    "Razorpay Payment ID",
    "Razorpay Refund IDs",
    "Gateway Method",
    "Customer Phone (Masked)",
    "Gross Amount (INR)",
    "Gateway Fee (INR)",
    "Gateway Tax (INR)",
    "Refunded Amount (INR)",
    "Net Captured Amount (INR)",
    "Currency",
    "Payment Status",
    "Fulfillment Status",
    "Placed At",
    "Captured At",
    "Updated At",
  ];

  const rows = filtered.map((o) => {
    const grossPaise = o.amount_paise ?? Math.round((o.total || 0) * 100);
    const refundedPaise = o.refunded_amount_paise || 0;
    const feePaise = o.gateway_fee_paise ?? null;
    const taxPaise = o.gateway_tax_paise ?? null;
    const isSettledOrRefunded = isPaymentSettled(o.payment_status) || o.payment_status === "refunded";
    const netPaise = isSettledOrRefunded
      ? Math.max(0, grossPaise - refundedPaise - (feePaise || 0))
      : 0;

    return [
      o.id,
      o.order_number,
      o.razorpay_order_id || "",
      o.razorpay_payment_id || "",
      (o.razorpay_refund_ids || []).join(" | "),
      o.gateway_payment_method || o.payment_method || "",
      maskPhone(o.customer?.phone || o.shipping_address?.phone),
      (grossPaise / 100).toFixed(2),
      feePaise !== null ? (feePaise / 100).toFixed(2) : "",
      taxPaise !== null ? (taxPaise / 100).toFixed(2) : "",
      (refundedPaise / 100).toFixed(2),
      (netPaise / 100).toFixed(2),
      o.currency || "INR",
      o.payment_status,
      o.fulfillment_status || o.status,
      o.placed_at,
      o.captured_at || o.payment_verified_at || "",
      o.updated_at,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csvContent = [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
  const dateStamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kanhaiya-reconciliation-${dateStamp}.csv"`,
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
