import crypto from "crypto";
import { maskEmail, maskPhone } from "./pii-mask";

export { maskEmail, maskPhone };

export type PaymentLogLevel = "info" | "warn" | "error";

export type SecurityAnomalyType =
  | "INVALID_HMAC_SIGNATURE"
  | "PAYMENT_AMOUNT_MISMATCH"
  | "REPEATED_PAYMENT_FAILURES"
  | "DUPLICATE_WEBHOOK_REPLAY"
  | "UNUSUAL_REFUND_REQUEST"
  | "PROHIBITED_PAYMENT_INSTRUMENT_DATA"
  | "UNAUTHORIZED_ORDER_ACCESS";

const SECRET_KEY_PATTERNS = [
  "key_secret",
  "keysecret",
  "webhook_secret",
  "webhooksecret",
  "service_role",
  "servicerole",
  "razorpay_signature",
  "authorization",
  "cookie",
  "password",
  "secret",
];

const PROHIBITED_INSTRUMENT_PATTERNS = [
  "card_number",
  "cardnumber",
  "pan_number",
  "cvv",
  "cvc",
  "cvv2",
  "card_pin",
  "atm_pin",
  "mpin",
  "otp",
];

// Sliding-window tracker to detect repeated payment failure anomalies
const failureTracker = new Map<string, number[]>();

export function createCorrelationId(seed?: string): string {
  const rand = crypto.randomBytes(4).toString("hex");
  const cleanSeed = seed
    ? seed.replace(/[^a-zA-Z0-9_-]/g, "").slice(-12)
    : Date.now().toString(36);
  return `cor_${cleanSeed}_${rand}`;
}

/**
 * Masks delivery address tokens while keeping city/state readable for diagnostics
 */
export function maskAddressForLog(address?: {
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address_line1?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
} | null): Record<string, string> | null {
  if (!address) return null;
  const postal = address.postal_code ? `***${String(address.postal_code).slice(-3)}` : "";
  return {
    nameInitials: address.full_name ? `${address.full_name.trim()[0] || "C"}***` : "C***",
    phone: maskPhone(address.phone),
    ...(address.email ? { email: maskEmail(address.email) } : {}),
    city: address.city || "",
    state: address.state || "",
    postal,
  };
}

/**
 * Recursively scrubs secrets, raw payment instrument keys, emails, and phones from log metadata.
 */
export function redactLogMetadata<T>(value: T, depth = 0): T {
  if (depth > 6 || value === null || value === undefined) return value;

  if (typeof value === "string") {
    // Redact accidental email patterns embedded in log strings
    return value.replace(
      /([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
      "$1***$2"
    ) as unknown as T;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactLogMetadata(item, depth + 1)) as unknown as T;
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      if (
        SECRET_KEY_PATTERNS.some((pat) => lower.includes(pat)) ||
        PROHIBITED_INSTRUMENT_PATTERNS.some((pat) => lower.includes(pat))
      ) {
        out[key] = "[REDACTED]";
        continue;
      }
      if (lower.includes("email") && typeof val === "string") {
        out[key] = maskEmail(val);
        continue;
      }
      if ((lower.includes("phone") || lower.includes("contact")) && typeof val === "string") {
        out[key] = maskPhone(val);
        continue;
      }
      out[key] = redactLogMetadata(val, depth + 1);
    }
    return out as T;
  }

  return value;
}

export interface StructuredPaymentLogInput {
  level?: PaymentLogLevel;
  event: string;
  correlationId?: string;
  orderId?: string | null;
  orderNumber?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpayRefundId?: string | null;
  userId?: string | null;
  anomaly?: SecurityAnomalyType;
  meta?: Record<string, unknown>;
}

/**
 * Emits a structured single-line JSON log record with PII & secret redaction.
 */
export function logPaymentEvent(input: StructuredPaymentLogInput): string {
  const correlationId =
    input.correlationId || createCorrelationId(input.orderId || input.razorpayOrderId || undefined);

  const entry = {
    timestamp: new Date().toISOString(),
    service: "kanhaiya-payment-engine",
    level: input.level || "info",
    event: input.event,
    correlationId,
    ...(input.orderId ? { orderId: input.orderId } : {}),
    ...(input.orderNumber ? { orderNumber: input.orderNumber } : {}),
    ...(input.razorpayOrderId ? { razorpayOrderId: input.razorpayOrderId } : {}),
    ...(input.razorpayPaymentId ? { razorpayPaymentId: input.razorpayPaymentId } : {}),
    ...(input.razorpayRefundId ? { razorpayRefundId: input.razorpayRefundId } : {}),
    ...(input.userId ? { userIdPrefix: `${input.userId.slice(0, 8)}...` } : {}),
    ...(input.anomaly ? { anomaly: input.anomaly, alert: true } : {}),
    ...(input.meta ? { meta: redactLogMetadata(input.meta) } : {}),
  };

  const serialized = JSON.stringify(entry);

  if (entry.level === "error") {
    console.error(serialized);
  } else if (entry.level === "warn") {
    console.warn(serialized);
  } else {
    console.info(serialized);
  }

  return correlationId;
}

/**
 * Explicit alerting hook for security anomalies in payment & refund flows.
 */
export function logSecurityAnomaly(
  anomaly: SecurityAnomalyType,
  params: Omit<StructuredPaymentLogInput, "level" | "anomaly" | "event"> & {
    reason: string;
  }
): string {
  const { reason, ...rest } = params;
  return logPaymentEvent({
    ...rest,
    level: anomaly === "DUPLICATE_WEBHOOK_REPLAY" ? "warn" : "error",
    event: `security_anomaly:${anomaly.toLowerCase()}`,
    anomaly,
    meta: {
      ...(rest.meta || {}),
      reason,
    },
  });
}

/**
 * Tracks payment failures per key and fires REPEATED_PAYMENT_FAILURES when threshold (>=3 in 15m) is reached.
 */
export function recordAndCheckRepeatedFailures(
  key: string,
  context: {
    correlationId?: string;
    orderId?: string | null;
    razorpayOrderId?: string | null;
    razorpayPaymentId?: string | null;
    reason?: string;
  }
): number {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const recent = (failureTracker.get(key) || []).filter((ts) => now - ts < windowMs);
  recent.push(now);
  failureTracker.set(key, recent);

  if (recent.length >= 3) {
    logSecurityAnomaly("REPEATED_PAYMENT_FAILURES", {
      correlationId: context.correlationId,
      orderId: context.orderId,
      razorpayOrderId: context.razorpayOrderId,
      razorpayPaymentId: context.razorpayPaymentId,
      reason: `Detected ${recent.length} payment failure/rejection attempts within 15 minutes`,
      meta: {
        attemptCount: recent.length,
        lastReason: context.reason || "failure",
      },
    });
  }

  return recent.length;
}
