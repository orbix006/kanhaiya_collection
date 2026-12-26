import crypto from "crypto";
import Razorpay from "razorpay";
import { logPaymentEvent } from "@/lib/security/logger";

// Fail immediately if ever imported into a client browser bundle
if (typeof window !== "undefined") {
  throw new Error("SECURITY VIOLATION: lib/razorpay.ts must never be imported in client code.");
}

export type RazorpayMode = "live" | "test";

interface RazorpayCredentials {
  mode: RazorpayMode;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  isPlaceholder: boolean;
}

const DEV_PLACEHOLDER_KEY_ID = "rzp_test_placeholder_key";
const DEV_PLACEHOLDER_KEY_SECRET = "rzp_test_placeholder_secret";
const DEV_PLACEHOLDER_WEBHOOK_SECRET = "rzp_test_placeholder_webhook_secret";

/**
 * Resolves separated Test vs Live Razorpay credentials strictly from server-side environment variables.
 * Never reads from NEXT_PUBLIC_ secrets and fails closed in production when credentials are missing.
 */
function resolveRazorpayCredentials(): RazorpayCredentials {
  const isProd = process.env.NODE_ENV === "production";
  const explicitMode = (process.env.RAZORPAY_MODE || "").trim().toLowerCase();

  const liveKeyId = (process.env.RAZORPAY_LIVE_KEY_ID || "").trim();
  const liveKeySecret = (process.env.RAZORPAY_LIVE_KEY_SECRET || "").trim();
  const liveWebhookSecret = (process.env.RAZORPAY_LIVE_WEBHOOK_SECRET || "").trim();

  const testKeyId = (process.env.RAZORPAY_TEST_KEY_ID || "").trim();
  const testKeySecret = (process.env.RAZORPAY_TEST_KEY_SECRET || "").trim();
  const testWebhookSecret = (process.env.RAZORPAY_TEST_WEBHOOK_SECRET || "").trim();

  const genericKeyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const genericKeySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  const genericWebhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();

  let selectedMode: RazorpayMode;
  if (explicitMode === "live" || explicitMode === "test") {
    selectedMode = explicitMode;
  } else if (isProd && liveKeyId && liveKeySecret) {
    selectedMode = "live";
  } else if (genericKeyId.startsWith("rzp_live_")) {
    selectedMode = "live";
  } else {
    selectedMode = "test";
  }

  let keyId = "";
  let keySecret = "";
  let webhookSecret = "";

  if (selectedMode === "live") {
    keyId = liveKeyId || (genericKeyId.startsWith("rzp_live_") ? genericKeyId : "");
    keySecret = liveKeySecret || genericKeySecret;
    webhookSecret = liveWebhookSecret || genericWebhookSecret;
  } else {
    keyId = testKeyId || (genericKeyId.startsWith("rzp_live_") ? "" : genericKeyId);
    keySecret = testKeySecret || genericKeySecret;
    webhookSecret = testWebhookSecret || genericWebhookSecret;
  }

  const hasValidLiveKeys =
    Boolean(keyId) &&
    Boolean(keySecret) &&
    keyId !== DEV_PLACEHOLDER_KEY_ID &&
    keySecret !== DEV_PLACEHOLDER_KEY_SECRET;

  if (!hasValidLiveKeys) {
    if (isProd) {
      return {
        mode: selectedMode,
        keyId: "",
        keySecret: "",
        webhookSecret: webhookSecret && webhookSecret !== DEV_PLACEHOLDER_WEBHOOK_SECRET ? webhookSecret : "",
        isPlaceholder: true,
      };
    }

    return {
      mode: "test",
      keyId: keyId || DEV_PLACEHOLDER_KEY_ID,
      keySecret: keySecret || DEV_PLACEHOLDER_KEY_SECRET,
      webhookSecret: webhookSecret || DEV_PLACEHOLDER_WEBHOOK_SECRET,
      isPlaceholder: true,
    };
  }

  // Enforce mode prefix safety: never allow test keys in explicit live mode
  if (selectedMode === "live" && !keyId.startsWith("rzp_live_")) {
    throw new Error("Razorpay configuration mismatch: live mode requires an rzp_live_ key.");
  }

  return {
    mode: selectedMode,
    keyId,
    keySecret,
    webhookSecret:
      webhookSecret || (isProd ? "" : DEV_PLACEHOLDER_WEBHOOK_SECRET),
    isPlaceholder: false,
  };
}

export function getRazorpayMode(): RazorpayMode {
  return resolveRazorpayCredentials().mode;
}

/**
 * Only the public Key ID may ever be returned to frontend checkout.
 */
export function getPublicRazorpayKeyId(): string {
  const creds = resolveRazorpayCredentials();
  if (!creds.keyId && process.env.NODE_ENV === "production") {
    throw new Error("Razorpay public key is not configured for production.");
  }
  return creds.keyId || DEV_PLACEHOLDER_KEY_ID;
}

export function getServerRazorpayKeySecret(): string {
  return resolveRazorpayCredentials().keySecret;
}

export function getServerRazorpayWebhookSecret(): string {
  return resolveRazorpayCredentials().webhookSecret;
}

export function isRazorpayConfigured(): boolean {
  const creds = resolveRazorpayCredentials();
  return !creds.isPlaceholder && Boolean(creds.keyId) && Boolean(creds.keySecret);
}

export function isRazorpayWebhookConfigured(): boolean {
  const secret = getServerRazorpayWebhookSecret();
  if (process.env.NODE_ENV === "production") {
    return Boolean(secret) && secret !== DEV_PLACEHOLDER_WEBHOOK_SECRET;
  }
  return Boolean(secret);
}

export function getRazorpayClient(): Razorpay | null {
  const creds = resolveRazorpayCredentials();
  if (creds.isPlaceholder || !creds.keyId || !creds.keySecret) {
    return null;
  }
  return new Razorpay({
    key_id: creds.keyId,
    key_secret: creds.keySecret,
  });
}

const RAZORPAY_API_TIMEOUT_MS = 12_000;

function isTransientNetworkOrServerError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { code?: string; statusCode?: number; status?: number; message?: string };
  const code = (anyErr.code || "").toUpperCase();
  const status = Number(anyErr.statusCode || anyErr.status || 0);
  const msg = (anyErr.message || "").toLowerCase();

  return (
    code === "ETIMEDOUT" ||
    code === "ECONNRESET" ||
    code === "EAI_AGAIN" ||
    code === "ENOTFOUND" ||
    code === "ECONNREFUSED" ||
    status >= 500 ||
    msg.includes("timeout") ||
    msg.includes("socket hang up")
  );
}

/**
 * Executes an outbound Razorpay SDK call with explicit timeout and bounded exponential-backoff
 * retries. Mutating calls default to retryable=false so transient timeouts never duplicate charges/refunds.
 */
async function withRazorpayResilience<T>(
  operationName: string,
  fn: () => Promise<T>,
  options: { timeoutMs?: number; maxRetries?: number; retryable?: boolean; correlationId?: string } = {}
): Promise<T> {
  const {
    timeoutMs = RAZORPAY_API_TIMEOUT_MS,
    maxRetries = 2,
    retryable = true,
    correlationId,
  } = options;

  const attempts = retryable ? Math.max(1, maxRetries + 1) : 1;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    let timer: NodeJS.Timeout | undefined;
    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Razorpay operation '${operationName}' timed out after ${timeoutMs}ms`));
          }, timeoutMs);
        }),
      ]);
      if (timer) clearTimeout(timer);
      return result;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastErr = err;

      const canRetry = retryable && attempt < attempts && isTransientNetworkOrServerError(err);
      if (!canRetry) {
        throw err;
      }

      const backoffMs = Math.min(2000, 250 * 2 ** (attempt - 1) + Math.floor(Math.random() * 120));
      logPaymentEvent({
        level: "warn",
        event: "razorpay_api_retry",
        correlationId,
        meta: {
          operation: operationName,
          attempt,
          backoffMs,
        },
      });
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }

  throw lastErr;
}

export class RazorpayIntegrationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "RazorpayIntegrationError";
    this.statusCode = statusCode;
  }
}

export interface CreateOrderParams {
  amount: number; // integer paise (INR * 100)
  currency?: "INR";
  receipt: string;
  notes?: Record<string, string>;
  requireConfigured?: boolean;
}

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: "INR";
  receipt: string | null;
  status: string;
  isTestMode?: boolean;
}

export interface CreateInvoiceCustomerInput {
  name?: string | null;
  email?: string | null;
  contact?: string | null;
}

export interface RazorpayInvoiceLineItemInput {
  name: string;
  amount: number; // integer paise per unit
  currency: "INR";
  quantity: number;
}

export interface CreateInvoiceParams {
  amountPaise: number;
  currency?: "INR";
  receipt: string;
  description?: string;
  customer: CreateInvoiceCustomerInput;
  lineItems: RazorpayInvoiceLineItemInput[];
  smsNotify?: boolean;
  emailNotify?: boolean;
  notes?: Record<string, string>;
  requireConfigured?: boolean;
}

export interface RazorpayInvoiceResult {
  invoice_id: string;
  order_id: string;
  short_url: string | null;
  amount: number;
  currency: "INR";
  receipt: string | null;
  status: string;
  isTestMode?: boolean;
}

/**
 * Normalizes a customer name to satisfy Razorpay Invoices API rules (3-50 chars, limited punctuation).
 */
export function sanitizeInvoiceCustomerName(raw?: string | null): string {
  const cleaned = String(raw || "")
    .replace(/[^a-zA-Z0-9 .'\-()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50)
    .trim();
  if (cleaned.length >= 3) return cleaned;
  return "Kanhaiya Customer";
}

/**
 * Validates and bounds email to Razorpay's max 64-char limit. Returns undefined if invalid.
 */
export function sanitizeInvoiceEmail(raw?: string | null): string | undefined {
  const trimmed = String(raw || "").trim().toLowerCase();
  if (!trimmed || trimmed.length > 64) return undefined;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(trimmed) ? trimmed : undefined;
}

/**
 * Normalizes contact number for Razorpay Invoices API (max 15 chars, valid digits/country code).
 * Returns undefined if too short/invalid rather than causing a gateway 400.
 */
export function sanitizeInvoiceContact(raw?: string | null): string | undefined {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return undefined;
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 14) {
    return `+${digits}`;
  }
  return undefined;
}

/**
 * Builds non-GST integer-paise line items whose sum(amount * quantity) strictly equals totalPayablePaise.
 * Reconciles discounts, shipping, taxes, and any rounding remainder onto valid positive integer line items.
 */
export function buildRazorpayInvoiceLineItems(params: {
  items: Array<{ name: string; unitPriceInr: number; quantity: number }>;
  shippingFeeInr: number;
  taxInr: number;
  totalPayablePaise: number;
  orderNumber: string;
}): RazorpayInvoiceLineItemInput[] {
  const totalPayablePaise = Math.round(Number(params.totalPayablePaise));
  if (!Number.isSafeInteger(totalPayablePaise) || totalPayablePaise < 100) {
    throw new RazorpayIntegrationError(
      "Invalid invoice amount (minimum ₹1.00 / 100 paise).",
      400
    );
  }

  const shippingPaise = Math.max(0, Math.round(Number(params.shippingFeeInr || 0) * 100));
  const taxPaise = Math.max(0, Math.round(Number(params.taxInr || 0) * 100));

  const rawItems = params.items
    .map((it) => ({
      name: String(it.name || "Sacred Item").trim().slice(0, 120) || "Sacred Item",
      quantity: Math.max(1, Math.round(Number(it.quantity || 1))),
      unitPaise: Math.max(0, Math.round(Number(it.unitPriceInr || 0) * 100)),
    }))
    .filter((it) => it.unitPaise > 0);

  const rawProductsSum = rawItems.reduce((acc, it) => acc + it.unitPaise * it.quantity, 0);
  const targetProductsPaise = totalPayablePaise - shippingPaise - taxPaise;

  const built: RazorpayInvoiceLineItemInput[] = [];

  if (rawItems.length > 0 && targetProductsPaise > 0) {
    if (rawProductsSum === targetProductsPaise && rawItems.length <= 47) {
      for (const it of rawItems) {
        built.push({
          name: it.name,
          amount: it.unitPaise,
          currency: "INR",
          quantity: it.quantity,
        });
      }
    } else if (rawItems.length <= 47) {
      // Scale product line subtotals cleanly (each with quantity 1 so paise always reconcile cleanly)
      let allocated = 0;
      const lineSubtotals = rawItems.map((it, idx) => {
        if (idx === rawItems.length - 1) {
          return Math.max(0, targetProductsPaise - allocated);
        }
        const share =
          rawProductsSum > 0
            ? Math.round(((it.unitPaise * it.quantity) / rawProductsSum) * targetProductsPaise)
            : 0;
        allocated += share;
        return share;
      });

      rawItems.forEach((it, idx) => {
        const linePaise = lineSubtotals[idx];
        if (linePaise > 0) {
          built.push({
            name: it.quantity > 1 ? `${it.name} (x${it.quantity})` : it.name,
            amount: linePaise,
            currency: "INR",
            quantity: 1,
          });
        }
      });
    } else {
      built.push({
        name: `Order ${params.orderNumber} (${rawItems.length} items)`.slice(0, 120),
        amount: targetProductsPaise,
        currency: "INR",
        quantity: 1,
      });
    }

    if (shippingPaise > 0) {
      built.push({
        name: "Shipping & Handling",
        amount: shippingPaise,
        currency: "INR",
        quantity: 1,
      });
    }

    if (taxPaise > 0) {
      built.push({
        name: "Estimated Charges",
        amount: taxPaise,
        currency: "INR",
        quantity: 1,
      });
    }
  }

  const finalSum = built.reduce((acc, it) => acc + it.amount * it.quantity, 0);
  if (built.length === 0 || finalSum !== totalPayablePaise) {
    return [
      {
        name: `Kanhaiya Collection Order ${params.orderNumber}`.slice(0, 120),
        amount: totalPayablePaise,
        currency: "INR",
        quantity: 1,
      },
    ];
  }

  return built;
}

export interface RazorpayRemotePayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed" | string;
  captured: boolean;
  method?: string;
  fee?: number | null;
  tax?: number | null;
  created_at?: number | null;
  amount_refunded?: number;
  error_description?: string | null;
}

export interface RazorpayRemoteRefund {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: "pending" | "processed" | "failed" | string;
  receipt?: string | null;
  created_at?: number | null;
  isTestMode?: boolean;
}

/**
 * Creates a Razorpay Order strictly server-side in INR paise.
 */
export async function createRazorpayOrder(
  params: CreateOrderParams
): Promise<RazorpayOrderResult> {
  const { amount, currency = "INR", receipt, notes, requireConfigured = false } = params;

  if (currency !== "INR") {
    throw new RazorpayIntegrationError("Only INR currency is supported.", 400);
  }

  const amountPaise = Math.round(Number(amount));
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    throw new RazorpayIntegrationError(
      "Invalid order amount for Razorpay payment (minimum ₹1.00 / 100 paise).",
      400
    );
  }

  const client = getRazorpayClient();

  if (client) {
    try {
      const order = await withRazorpayResilience(
        "orders.create",
        () =>
          client.orders.create({
            amount: amountPaise,
            currency: "INR",
            receipt: receipt.slice(0, 40),
            notes: notes || {},
          }),
        { retryable: false }
      );

      return {
        id: order.id,
        amount: Number(order.amount),
        currency: "INR",
        receipt: order.receipt || null,
        status: order.status,
      };
    } catch (err: unknown) {
      logPaymentEvent({
        level: "error",
        event: "razorpay_order_create_error",
        meta: {
          receipt,
          message: err instanceof Error ? err.message : "unknown_error",
        },
      });
      throw new RazorpayIntegrationError("Failed to initiate payment order with Razorpay.", 502);
    }
  }

  if (process.env.NODE_ENV === "production" || requireConfigured) {
    throw new RazorpayIntegrationError(
      "Payment gateway authentication is not configured.",
      requireConfigured ? 401 : 503
    );
  }

  // Non-production dev sandbox fallback when live/test SDK keys are omitted
  const mockId = `order_test_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  return {
    id: mockId,
    amount: amountPaise,
    currency: "INR",
    receipt: receipt || null,
    status: "created",
    isTestMode: true,
  };
}

/**
 * Creates a Razorpay non-GST Invoice (type: "invoice") strictly server-side in INR paise.
 * Razorpay automatically provisions an underlying `order_id` and `short_url` receipt link.
 * Note: Razorpay's Invoices API is non-GST only; line item amounts must be integer paise.
 */
export async function createRazorpayInvoice(
  params: CreateInvoiceParams
): Promise<RazorpayInvoiceResult> {
  const {
    amountPaise: rawAmount,
    currency = "INR",
    receipt,
    description,
    customer,
    lineItems,
    smsNotify = false,
    emailNotify = process.env.RAZORPAY_INVOICE_EMAIL_NOTIFY === "1" ||
      process.env.RAZORPAY_INVOICE_EMAIL_NOTIFY === "true",
    notes,
    requireConfigured = false,
  } = params;

  if (currency !== "INR") {
    throw new RazorpayIntegrationError("Only INR currency is supported.", 400);
  }

  const amountPaise = Math.round(Number(rawAmount));
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    throw new RazorpayIntegrationError(
      "Invalid invoice amount for Razorpay payment (minimum ₹1.00 / 100 paise).",
      400
    );
  }

  const normalizedItems = lineItems.map((it) => ({
    name: String(it.name || "Order Item").trim().slice(0, 120) || "Order Item",
    amount: Math.round(Number(it.amount)),
    currency: "INR" as const,
    quantity: Math.max(1, Math.round(Number(it.quantity || 1))),
  }));

  const safeName = sanitizeInvoiceCustomerName(customer?.name);
  const safeEmail = sanitizeInvoiceEmail(customer?.email);
  const safeContact = sanitizeInvoiceContact(customer?.contact);

  const client = getRazorpayClient();

  if (client) {
    try {
      const invoice = await withRazorpayResilience(
        "invoices.create",
        () =>
          client.invoices.create({
            type: "invoice",
            currency: "INR",
            receipt: receipt.slice(0, 40),
            description: (description || `Order ${receipt}`).slice(0, 255),
            customer: {
              name: safeName,
              ...(safeEmail ? { email: safeEmail } : {}),
              ...(safeContact ? { contact: safeContact } : {}),
            },
            line_items: normalizedItems,
            sms_notify: smsNotify ? 1 : 0,
            email_notify: emailNotify ? 1 : 0,
            partial_payment: 0,
            notes: notes || {},
          }),
        { retryable: false }
      );

      if (!invoice.order_id) {
        throw new Error("Razorpay invoice response did not include an order_id.");
      }

      return {
        invoice_id: invoice.id,
        order_id: invoice.order_id,
        short_url: invoice.short_url || null,
        amount: Number(invoice.amount || amountPaise),
        currency: "INR",
        receipt: invoice.receipt || receipt || null,
        status: invoice.status || "issued",
      };
    } catch (err: unknown) {
      logPaymentEvent({
        level: "error",
        event: "razorpay_invoice_create_error",
        meta: {
          receipt,
          message: err instanceof Error ? err.message : "unknown_error",
        },
      });
      throw new RazorpayIntegrationError(
        "Failed to generate payment invoice with Razorpay.",
        502
      );
    }
  }

  if (process.env.NODE_ENV === "production" || requireConfigured) {
    throw new RazorpayIntegrationError(
      "Payment gateway authentication is not configured.",
      requireConfigured ? 401 : 503
    );
  }

  // Non-production dev sandbox fallback when live/test SDK keys are omitted
  const randSuffix = crypto.randomBytes(4).toString("hex");
  const ts = Date.now();
  const mockInvoiceId = `inv_test_${ts}_${randSuffix}`;
  const mockOrderId = `order_test_${ts}_${randSuffix}`;
  return {
    invoice_id: mockInvoiceId,
    order_id: mockOrderId,
    short_url: `https://rzp.io/i/${randSuffix}`,
    amount: amountPaise,
    currency: "INR",
    receipt: receipt || null,
    status: "issued",
    isTestMode: true,
  };
}

/**
 * Queries Razorpay's official API for an individual payment's authoritative status, fees, method, amount & currency.
 */
export async function fetchRazorpayPayment(
  razorpayPaymentId: string,
  correlationId?: string
): Promise<RazorpayRemotePayment | null> {
  const client = getRazorpayClient();
  if (!client) return null;

  try {
    const payment = await withRazorpayResilience(
      "payments.fetch",
      () => client.payments.fetch(razorpayPaymentId),
      { retryable: true, maxRetries: 2, correlationId }
    );
    return {
      id: payment.id,
      order_id: String(payment.order_id || ""),
      amount: Number(payment.amount),
      currency: String(payment.currency || ""),
      status: String(payment.status || ""),
      captured: Boolean(payment.captured),
      method: payment.method,
      fee: payment.fee !== undefined && payment.fee !== null ? Number(payment.fee) : null,
      tax: payment.tax !== undefined && payment.tax !== null ? Number(payment.tax) : null,
      created_at:
        payment.created_at !== undefined && payment.created_at !== null
          ? Number(payment.created_at)
          : null,
      amount_refunded: Number(payment.amount_refunded || 0),
      error_description: payment.error_description || null,
    };
  } catch (err) {
    logPaymentEvent({
      level: "error",
      event: "razorpay_payment_fetch_error",
      correlationId,
      razorpayPaymentId,
      meta: { message: err instanceof Error ? err.message : "unknown_error" },
    });
    return null;
  }
}

/**
 * Queries Razorpay's official API for all payment attempts tied to a Razorpay Order ID (reconciliation).
 */
export async function fetchRazorpayOrderPayments(
  razorpayOrderId: string,
  correlationId?: string
): Promise<{ orderStatus: string | null; payments: RazorpayRemotePayment[] }> {
  const client = getRazorpayClient();
  if (!client) {
    return { orderStatus: null, payments: [] };
  }

  try {
    const [remoteOrder, paymentsResp] = await withRazorpayResilience(
      "orders.fetchWithPayments",
      () =>
        Promise.all([
          client.orders.fetch(razorpayOrderId),
          client.orders.fetchPayments(razorpayOrderId),
        ]),
      { retryable: true, maxRetries: 2, correlationId }
    );

    const rawItems = Array.isArray((paymentsResp as any)?.items)
      ? (paymentsResp as any).items
      : [];

    const payments: RazorpayRemotePayment[] = rawItems.map((p: any) => ({
      id: String(p.id),
      order_id: String(p.order_id || razorpayOrderId),
      amount: Number(p.amount),
      currency: String(p.currency || ""),
      status: String(p.status || ""),
      captured: Boolean(p.captured),
      method: p.method,
      fee: p.fee !== undefined && p.fee !== null ? Number(p.fee) : null,
      tax: p.tax !== undefined && p.tax !== null ? Number(p.tax) : null,
      created_at:
        p.created_at !== undefined && p.created_at !== null ? Number(p.created_at) : null,
      amount_refunded: Number(p.amount_refunded || 0),
      error_description: p.error_description || null,
    }));

    return {
      orderStatus: remoteOrder?.status ? String(remoteOrder.status) : null,
      payments,
    };
  } catch (err) {
    logPaymentEvent({
      level: "error",
      event: "razorpay_reconcile_fetch_error",
      correlationId,
      razorpayOrderId,
      meta: { message: err instanceof Error ? err.message : "unknown_error" },
    });
    return { orderStatus: null, payments: [] };
  }
}

/**
 * Initiates a full or partial Razorpay refund safely with non-duplicate timeout protection.
 */
export async function createRazorpayRefund(params: {
  paymentId: string;
  amountPaise: number;
  receipt?: string;
  notes?: Record<string, string>;
  correlationId?: string;
}): Promise<RazorpayRemoteRefund> {
  const { paymentId, amountPaise, receipt, notes, correlationId } = params;
  const roundedPaise = Math.round(Number(amountPaise));
  if (!Number.isSafeInteger(roundedPaise) || roundedPaise < 100) {
    throw new Error("Invalid refund amount (minimum ₹1.00 / 100 paise).");
  }

  const client = getRazorpayClient();
  if (client) {
    try {
      const refund = await withRazorpayResilience(
        "payments.refund",
        () =>
          client.payments.refund(paymentId, {
            amount: roundedPaise,
            speed: "normal",
            ...(receipt ? { receipt: receipt.slice(0, 40) } : {}),
            notes: notes || {},
          }),
        { retryable: false, correlationId }
      );

      return {
        id: String(refund.id),
        payment_id: String(refund.payment_id || paymentId),
        amount: Number(refund.amount),
        currency: String(refund.currency || "INR"),
        status: String(refund.status || "pending"),
        receipt: refund.receipt || null,
        created_at: refund.created_at ? Number(refund.created_at) : null,
      };
    } catch (err) {
      logPaymentEvent({
        level: "error",
        event: "razorpay_refund_create_error",
        correlationId,
        razorpayPaymentId: paymentId,
        meta: { amountPaise: roundedPaise, message: err instanceof Error ? err.message : "unknown_error" },
      });
      throw new Error("Failed to initiate refund with Razorpay gateway.");
    }
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Refund gateway unavailable in production.");
  }

  // Dev sandbox fallback (always begins as 'pending' until synced/webhook-confirmed)
  return {
    id: `rfnd_test_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    payment_id: paymentId,
    amount: roundedPaise,
    currency: "INR",
    status: "pending",
    receipt: receipt || null,
    created_at: Math.floor(Date.now() / 1000),
    isTestMode: true,
  };
}

/**
 * Fetches authoritative refund status from Razorpay with idempotent retries.
 */
export async function fetchRazorpayRefund(
  refundId: string,
  correlationId?: string
): Promise<RazorpayRemoteRefund | null> {
  const client = getRazorpayClient();
  if (!client) return null;

  try {
    const refund = await withRazorpayResilience(
      "refunds.fetch",
      () => client.refunds.fetch(refundId),
      { retryable: true, maxRetries: 2, correlationId }
    );
    return {
      id: String(refund.id),
      payment_id: String(refund.payment_id || ""),
      amount: Number(refund.amount),
      currency: String(refund.currency || "INR"),
      status: String(refund.status || "pending"),
      receipt: refund.receipt || null,
      created_at: refund.created_at ? Number(refund.created_at) : null,
    };
  } catch (err) {
    logPaymentEvent({
      level: "warn",
      event: "razorpay_refund_fetch_error",
      correlationId,
      razorpayRefundId: refundId,
      meta: { message: err instanceof Error ? err.message : "unknown_error" },
    });
    return null;
  }
}

/**
 * Verifies Razorpay Checkout HMAC-SHA256 signature using server-stored razorpayOrderId + constant-time comparison.
 */
export function verifyRazorpaySignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  secret,
}: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  secret?: string;
}): boolean {
  const effectiveSecret = secret ?? getServerRazorpayKeySecret();
  if (!effectiveSecret) {
    return false;
  }

  if (
    typeof razorpayOrderId !== "string" ||
    typeof razorpayPaymentId !== "string" ||
    typeof razorpaySignature !== "string" ||
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !/^[a-f0-9]{64}$/i.test(razorpaySignature)
  ) {
    return false;
  }

  try {
    const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
    const expectedSignature = crypto
      .createHmac("sha256", effectiveSecret)
      .update(payload)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const actualBuffer = Buffer.from(razorpaySignature.toLowerCase(), "hex");

    if (expectedBuffer.length !== actualBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
  } catch (err) {
    console.error("[Signature Verification Error]:", err);
    return false;
  }
}

/**
 * Verifies Razorpay Webhook X-Razorpay-Signature against exact raw request bytes using constant-time comparison.
 */
export function verifyWebhookSignature({
  rawBody,
  signature,
  secret,
}: {
  rawBody: string | Buffer;
  signature: string;
  secret?: string;
}): boolean {
  const effectiveSecret = secret ?? getServerRazorpayWebhookSecret();
  if (!effectiveSecret) {
    return false;
  }

  if (
    !rawBody ||
    typeof signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  try {
    const expectedSignature = crypto
      .createHmac("sha256", effectiveSecret)
      .update(rawBody)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const actualBuffer = Buffer.from(signature.toLowerCase(), "hex");

    if (expectedBuffer.length !== actualBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
  } catch (err) {
    console.error("[Webhook Signature Verification Error]:", err);
    return false;
  }
}

/**
 * Dev-only helper for sandbox verification without exposing secrets to browser bundles.
 */
export function generateDevSandboxSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string
): string {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Sandbox signature helper is prohibited in production.");
  }
  const secret = getServerRazorpayKeySecret() || DEV_PLACEHOLDER_KEY_SECRET;
  return crypto
    .createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
}

export { getServerRazorpayWebhookSecret as getRazorpayWebhookSecret };
