import crypto from "crypto";
import Razorpay from "razorpay";

export type RazorpayMode = "test" | "live" | "unconfigured";

export function getPublicRazorpayKeyId(): string {
  return (
    process.env.RAZORPAY_KEY_ID?.trim() ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ||
    "rzp_test_placeholder_key"
  );
}

export function getRazorpayKeySecret(): string {
  return process.env.RAZORPAY_KEY_SECRET?.trim() || "rzp_test_placeholder_secret";
}

export function getRazorpayWebhookSecret(): string {
  return (
    process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ||
    "rzp_test_placeholder_webhook_secret"
  );
}

export const RAZORPAY_KEY_ID = getPublicRazorpayKeyId();

export const RAZORPAY_KEY_SECRET = getRazorpayKeySecret();

export const RAZORPAY_WEBHOOK_SECRET = getRazorpayWebhookSecret();

export class RazorpayIntegrationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "RazorpayIntegrationError";
    this.statusCode = statusCode;
  }
}

export function getKeyMode(keyId: string): RazorpayMode {
  if (keyId.startsWith("rzp_test_")) return "test";
  if (keyId.startsWith("rzp_live_")) return "live";
  return "unconfigured";
}

export function validateRazorpayEnvironment(): {
  valid: boolean;
  mode: RazorpayMode;
  error?: string;
} {
  const serverKey = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const publicKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || "";
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";

  const resolvedKey = serverKey || publicKey;
  if (
    !resolvedKey ||
    resolvedKey === "rzp_test_placeholder_key" ||
    !secret ||
    secret === "rzp_test_placeholder_secret"
  ) {
    return {
      valid: false,
      mode: "unconfigured",
      error: "Razorpay API credentials are not configured.",
    };
  }

  const serverMode = serverKey ? getKeyMode(serverKey) : null;
  const publicMode = publicKey ? getKeyMode(publicKey) : null;

  if (serverKey && publicKey && serverKey !== publicKey) {
    return {
      valid: false,
      mode: "unconfigured",
      error:
        "Razorpay key mismatch: RAZORPAY_KEY_ID and NEXT_PUBLIC_RAZORPAY_KEY_ID belong to different keys. Never mix test and live credentials.",
    };
  }

  if (serverMode && publicMode && serverMode !== publicMode) {
    return {
      valid: false,
      mode: "unconfigured",
      error:
        "Razorpay environment mismatch: test and live keys cannot be mixed.",
    };
  }

  const activeMode = getKeyMode(resolvedKey);
  if (activeMode === "unconfigured") {
    return {
      valid: false,
      mode: "unconfigured",
      error:
        "Invalid Razorpay Key ID format. Expected prefix rzp_test_ or rzp_live_.",
    };
  }

  return { valid: true, mode: activeMode };
}

export function isRazorpayConfigured(): boolean {
  return validateRazorpayEnvironment().valid;
}

export function isRazorpayWebhookConfigured(): boolean {
  const secret = getRazorpayWebhookSecret();
  return Boolean(secret) && secret !== "rzp_test_placeholder_webhook_secret";
}

export function getRazorpayClient(): Razorpay | null {
  const envCheck = validateRazorpayEnvironment();
  if (!envCheck.valid) {
    return null;
  }
  return new Razorpay({
    key_id: getPublicRazorpayKeyId(),
    key_secret: getRazorpayKeySecret(),
  });
}

export interface CreateOrderParams {
  amount: number; // in paise (minimum 100)
  currency?: string;
  receipt?: string;
  notes?: Record<string, string>;
  requireConfigured?: boolean;
}

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string | null;
  status: string;
  isTestMode?: boolean;
}

/**
 * Creates a Razorpay Order server-side (POST https://api.razorpay.com/v1/orders via SDK)
 */
export async function createRazorpayOrder(params: CreateOrderParams): Promise<RazorpayOrderResult> {
  const { amount, currency = "INR", receipt, notes, requireConfigured = false } = params;

  const envCheck = validateRazorpayEnvironment();
  if (!envCheck.valid && envCheck.error && envCheck.error.includes("mismatch")) {
    throw new RazorpayIntegrationError(envCheck.error, 400);
  }

  const amountPaise = Math.round(Number(amount));
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw new RazorpayIntegrationError(
      "Invalid order amount. Minimum amount is 100 paise (INR 1.00).",
      400
    );
  }

  const normalizedCurrency = (currency || "INR").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalizedCurrency)) {
    throw new RazorpayIntegrationError(
      "Invalid currency code. Expected a 3-letter ISO currency code such as INR.",
      400
    );
  }

  const client = getRazorpayClient();

  if (client) {
    try {
      const order = await client.orders.create({
        amount: amountPaise,
        currency: normalizedCurrency,
        receipt: receipt ? receipt.slice(0, 40) : undefined,
        notes: notes || {},
      });
      return {
        id: order.id,
        amount: Number(order.amount),
        currency: order.currency,
        receipt: order.receipt || null,
        status: order.status,
      };
    } catch (err: unknown) {
      const rzpErr = err as {
        statusCode?: number;
        error?: { description?: string; reason?: string; code?: string };
        message?: string;
      };
      const statusCode =
        typeof rzpErr?.statusCode === "number" ? rzpErr.statusCode : 500;
      const rawDesc =
        rzpErr?.error?.description ||
        rzpErr?.message ||
        "Failed to initiate Razorpay order.";
      console.error(`[Razorpay Order Creation Failed] status=${statusCode}`);
      const message =
        statusCode === 401
          ? "Razorpay API authentication failed (401). Please check that RAZORPAY_KEY_ID, NEXT_PUBLIC_RAZORPAY_KEY_ID, and RAZORPAY_KEY_SECRET are active keys from the same Razorpay Dashboard environment."
          : rawDesc;
      throw new RazorpayIntegrationError(message, statusCode);
    }
  }

  if (requireConfigured || process.env.NODE_ENV === "production") {
    throw new RazorpayIntegrationError(
      envCheck.error || "Razorpay API credentials are not configured on the server.",
      401
    );
  }

  // Development fallback only when keys are completely absent and requireConfigured is false
  const mockId = `order_test_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  return {
    id: mockId,
    amount: amountPaise,
    currency: normalizedCurrency,
    receipt: receipt || null,
    status: "created",
    isTestMode: true,
  };
}

/**
 * Verifies Razorpay HMAC-SHA256 signature server-side
 * Algorithm: HMAC-SHA256(razorpayOrderId + "|" + razorpayPaymentId, RAZORPAY_KEY_SECRET)
 */
export function verifyRazorpaySignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  secret = getRazorpayKeySecret(),
}: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  secret?: string;
}): boolean {
  if (
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !razorpaySignature ||
    !secret ||
    secret === "rzp_test_placeholder_secret"
  ) {
    return false;
  }

  try {
    const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "utf8");
    const actualBuffer = Buffer.from(razorpaySignature, "utf8");

    if (expectedBuffer.length !== actualBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
  } catch {
    return false;
  }
}

/**
 * Verifies Razorpay Webhook signature server-side
 */
export function verifyWebhookSignature({
  rawBody,
  signature,
  secret = getRazorpayWebhookSecret(),
}: {
  rawBody: string;
  signature: string;
  secret?: string;
}): boolean {
  if (
    !rawBody ||
    !signature ||
    !secret ||
    secret === "rzp_test_placeholder_webhook_secret"
  ) {
    return false;
  }

  try {
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "utf8");
    const actualBuffer = Buffer.from(signature, "utf8");

    if (expectedBuffer.length !== actualBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
  } catch {
    return false;
  }
}
