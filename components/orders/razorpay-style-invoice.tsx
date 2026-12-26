"use client";

import React, { useEffect } from "react";
import { Printer, X, Download } from "lucide-react";
import type { OrderDetails } from "@/lib/data/order-types";
import { CONTACT_CONFIG } from "@/lib/constants";
import {
  amountToIndianWords,
  formatInr,
  formatInvoicePaymentMethod,
  getInvoiceAmountPaid,
  getInvoiceNumber,
  getInvoicePaymentBadge,
} from "@/lib/orders/invoice";

interface RazorpayStyleInvoiceProps {
  order: OrderDetails;
}

function formatAddressLines(addr?: OrderDetails["shipping_address"] | null) {
  if (!addr) return [];
  const lines: string[] = [];
  if (addr.address_line1) lines.push(addr.address_line1);
  if (addr.address_line2) lines.push(addr.address_line2);
  if (addr.landmark) lines.push(`Landmark: ${addr.landmark}`);
  const cityState = [addr.city, addr.state].filter(Boolean).join(", ");
  const postal = addr.postal_code ? ` - ${addr.postal_code}` : "";
  if (cityState || postal) lines.push(`${cityState}${postal}`.trim());
  if (addr.country) lines.push(addr.country);
  return lines;
}

export function RazorpayStyleInvoice({ order }: RazorpayStyleInvoiceProps) {
  const invoiceNumber = getInvoiceNumber(order);
  const badge = getInvoicePaymentBadge(order);
  const issueDate = new Date(order.placed_at).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const paidTimestamp = order.captured_at || order.payment_verified_at || null;
  const paidDate = paidTimestamp
    ? new Date(paidTimestamp).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : null;

  const billing = order.billing_address || order.shipping_address;
  const billingLines = formatAddressLines(billing);
  const shippingLines = formatAddressLines(order.shipping_address);

  const items = order.items || [];
  const total = Number(order.total || 0);
  const subtotal = Number(order.subtotal || 0);
  const discount = Number(order.discount || 0);
  const shippingFee = Number(order.shipping_fee || 0);
  const tax = Number(order.tax || 0);
  const refundedInr = (order.refunded_amount_paise || 0) / 100;
  const amountPaid = getInvoiceAmountPaid(order);
  const balanceDue = Math.max(0, total - amountPaid - refundedInr);

  const badgeStyles: Record<string, string> = {
    paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    failed: "bg-rose-50 text-rose-700 border-rose-200",
    refunded: "bg-amber-50 text-amber-800 border-amber-200",
    pending: "bg-slate-100 text-slate-700 border-slate-300",
  };

  return (
    <div className="w-full max-w-[820px] mx-auto bg-white text-slate-900 border border-slate-200 print:border-0 rounded-xl print:rounded-none overflow-hidden shadow-xs print:shadow-none font-sans">
      {/* Signature Razorpay-style Top Navy & Blue Accent Bar */}
      <div className="h-2 w-full bg-[#072654]" />
      <div className="h-1 w-full bg-[#2563EB]" />

      <div className="p-6 sm:p-9 space-y-7">
        {/* Top Business Identity & Invoice Metadata Grid */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-slate-200">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="Kanhaiya Collection"
                className="h-11 w-11 rounded-lg object-contain border border-slate-200 bg-white p-0.5"
              />
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-[#072654]">
                  Kanhaiya Collection
                </h1>
                <p className="text-[11px] font-medium text-slate-500">
                  Laddu Gopal Poshak, Shringar & Devotional Accessories
                </p>
              </div>
            </div>
            <div className="text-xs text-slate-600 space-y-0.5 pt-1">
              <p>{CONTACT_CONFIG.address}</p>
              <p>Phone: {CONTACT_CONFIG.phoneDisplay}</p>
              {CONTACT_CONFIG.email && <p>Email: {CONTACT_CONFIG.email}</p>}
            </div>
          </div>

          <div className="sm:text-right space-y-2 shrink-0">
            <div className="flex sm:justify-end items-center gap-2.5">
              <span className="text-2xl font-black tracking-tight text-[#072654] uppercase">
                {tax > 0 ? "Tax Invoice" : "Invoice"}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold tracking-wide border ${
                  badgeStyles[badge.tone]
                }`}
              >
                {badge.label}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:inline-grid gap-x-4 gap-y-1 text-xs pt-1">
              <span className="text-slate-500 sm:text-right">Invoice No.</span>
              <span className="font-mono font-bold text-slate-900">{invoiceNumber}</span>

              <span className="text-slate-500 sm:text-right">Order No.</span>
              <span className="font-mono font-semibold text-slate-800">
                #{order.order_number}
              </span>

              <span className="text-slate-500 sm:text-right">Invoice Date</span>
              <span className="font-medium text-slate-800">{issueDate}</span>
            </div>
          </div>
        </div>

        {/* Billing & Shipping Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Billed To
            </p>
            <p className="text-sm font-bold text-slate-900">
              {billing?.full_name || order.customer?.full_name || "Customer"}
            </p>
            {order.customer?.email && (
              <p className="text-xs text-slate-600 break-all">{order.customer.email}</p>
            )}
            {(billing?.phone || order.customer?.phone) && (
              <p className="text-xs text-slate-600 font-mono">
                {billing?.phone || order.customer?.phone}
              </p>
            )}
            <div className="text-xs text-slate-600 pt-0.5 space-y-0.5">
              {billingLines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Shipped To
            </p>
            <p className="text-sm font-bold text-slate-900">
              {order.shipping_address?.full_name || order.customer?.full_name || "Customer"}
            </p>
            {order.shipping_address?.phone && (
              <p className="text-xs text-slate-600 font-mono">
                {order.shipping_address.phone}
              </p>
            )}
            <div className="text-xs text-slate-600 pt-0.5 space-y-0.5">
              {shippingLines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          </div>
        </div>

        {/* Itemized Line Table */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-3.5 w-10">#</th>
                <th className="py-3 px-3.5">Item & Description</th>
                <th className="py-3 px-3.5 text-center w-16">Qty</th>
                <th className="py-3 px-3.5 text-right w-28">Rate</th>
                <th className="py-3 px-3.5 text-right w-32">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item, idx) => (
                <tr key={item.id || idx} className="bg-white">
                  <td className="py-3.5 px-3.5 text-slate-500 font-mono align-top">
                    {idx + 1}
                  </td>
                  <td className="py-3.5 px-3.5 align-top">
                    <p className="font-semibold text-slate-900">{item.product_name}</p>
                    {item.variant_name && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Size / Variant: {item.variant_name}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 px-3.5 text-center font-medium text-slate-800 align-top">
                    {item.quantity}
                  </td>
                  <td className="py-3.5 px-3.5 text-right font-mono text-slate-700 align-top">
                    {formatInr(item.unit_price)}
                  </td>
                  <td className="py-3.5 px-3.5 text-right font-mono font-semibold text-slate-900 align-top">
                    {formatInr(item.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Lower Split: Payment Reference & Summary Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
          {/* Left: Amount in Words + Transaction Details */}
          <div className="sm:col-span-7 space-y-4">
            <div className="space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Total Amount in Words
              </p>
              <p className="text-xs font-semibold text-slate-800">
                {amountToIndianWords(total)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#072654]">
                Payment Transaction Details
              </p>
              <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
                <span className="text-slate-500">Payment Mode</span>
                <span className="font-semibold text-slate-900">
                  {formatInvoicePaymentMethod(order)}
                </span>

                <span className="text-slate-500">Status</span>
                <span className="font-bold text-slate-900">{badge.label}</span>

                {order.razorpay_payment_id && (
                  <>
                    <span className="text-slate-500">Payment ID</span>
                    <span className="font-mono text-slate-800 break-all">
                      {order.razorpay_payment_id}
                    </span>
                  </>
                )}

                {order.razorpay_order_id && (
                  <>
                    <span className="text-slate-500">Gateway Order ID</span>
                    <span className="font-mono text-slate-800 break-all">
                      {order.razorpay_order_id}
                    </span>
                  </>
                )}

                {order.razorpay_invoice_id && (
                  <>
                    <span className="text-slate-500">Razorpay Invoice ID</span>
                    <span className="font-mono text-slate-800 break-all">
                      {order.razorpay_invoice_id}
                    </span>
                  </>
                )}

                {paidDate && (
                  <>
                    <span className="text-slate-500">Paid On</span>
                    <span className="font-medium text-slate-800">{paidDate}</span>
                  </>
                )}
              </div>
            </div>

            <div className="text-[11px] text-slate-500 space-y-0.5 pt-1">
              <p className="font-semibold text-slate-700">Terms & Notes:</p>
              <p>1. Handcrafted items are inspected for quality before dispatch.</p>
              <p>2. Please report any transit issue within 48 hours of delivery.</p>
            </div>
          </div>

          {/* Right: Totals & Balance Box */}
          <div className="sm:col-span-5 space-y-3">
            <div className="space-y-2 text-xs px-1">
              <div className="flex justify-between text-slate-600">
                <span>Sub Total</span>
                <span className="font-mono font-medium text-slate-900">
                  {formatInr(subtotal)}
                </span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Discount Applied</span>
                  <span className="font-mono">-{formatInr(discount)}</span>
                </div>
              )}

              <div className="flex justify-between text-slate-600">
                <span>Shipping Fee</span>
                <span className="font-mono font-medium text-slate-900">
                  {shippingFee === 0 ? "Free" : formatInr(shippingFee)}
                </span>
              </div>

              {tax > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Tax / GST</span>
                  <span className="font-mono font-medium text-slate-900">
                    {formatInr(tax)}
                  </span>
                </div>
              )}

              {refundedInr > 0 && (
                <div className="flex justify-between text-amber-700 font-medium">
                  <span>Refunded</span>
                  <span className="font-mono">-{formatInr(refundedInr)}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-lg bg-[#072654] text-white px-4 py-3">
              <span className="text-xs font-bold uppercase tracking-wider">Total</span>
              <span className="text-base font-black font-mono">{formatInr(total)}</span>
            </div>

            <div className="space-y-1 text-xs px-1 pt-0.5">
              <div className="flex justify-between text-slate-600">
                <span>Amount Paid</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {formatInr(amountPaid)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Balance Due</span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatInr(balanceDue)}
                </span>
              </div>
            </div>

            <div className="pt-8 text-right px-1">
              <div className="ml-auto w-40 border-b border-slate-300 mb-1" />
              <p className="text-[11px] font-bold text-slate-800">Authorized Signatory</p>
              <p className="text-[10px] text-slate-500">Kanhaiya Collection</p>
            </div>
          </div>
        </div>

        {/* Footer Strip */}
        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px] text-slate-500">
          <p>
            Computer-generated invoice • Inquiries: {CONTACT_CONFIG.phoneDisplay}
            {CONTACT_CONFIG.email ? ` • ${CONTACT_CONFIG.email}` : ""}
          </p>
          <p className="font-semibold text-[#072654]">Thank you for your patronage</p>
        </div>
      </div>
    </div>
  );
}

interface InvoicePreviewModalProps {
  order: OrderDetails;
  isOpen: boolean;
  onClose: () => void;
}

export function InvoicePreviewModal({
  order,
  isOpen,
  onClose,
}: InvoicePreviewModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-6 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${getInvoiceNumber(order)}`}
    >
      <div className="relative flex flex-col w-full max-w-[880px] max-h-[92vh] rounded-2xl bg-slate-100 border border-border shadow-2xl overflow-hidden">
        {/* Modal Toolbar */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 bg-[#072654] text-white shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-200">
              Invoice Preview
            </p>
            <p className="text-sm font-extrabold font-mono truncate">
              {getInvoiceNumber(order)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => typeof window !== "undefined" && window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-500 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Razorpay-style Sheet */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <RazorpayStyleInvoice order={order} />
        </div>
      </div>
    </div>
  );
}
