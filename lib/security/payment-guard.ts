import { NextRequest, NextResponse } from "next/server";
import type { AddressSnapshot } from "@/lib/data/order-types";
import { checkRateLimit } from "./rate-limit";
import { logSecurityAnomaly } from "./logger";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const PROHIBITED_INSTRUMENT_KEYS = new Set([
  "card_number",
  "cardnumber",
  "pan",
  "cvv",
  "cvc",
  "cvv2",
  "card_pin",
  "pin",
  "otp",
  "expiry_month",
  "expiry_year",
]);

/**
 * Verifies no raw card numbers, CVVs, PINs, or OTPs are present in an API payload.
 * All payment instruments must remain strictly inside Razorpay Checkout.
 */
export function detectProhibitedPaymentInstrumentFields(
  value: unknown,
  depth = 0
): string | null {
  if (depth > 8 || !value || typeof value !== "object") return null;

  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = detectProhibitedPaymentInstrumentFields(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }

  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (PROHIBITED_INSTRUMENT_KEYS.has(normalizedKey)) {
      return key;
    }
    const nestedHit = detectProhibitedPaymentInstrumentFields(val, depth + 1);
    if (nestedHit) return nestedHit;
  }

  return null;
}

/**
 * Strips prototype-pollution keys and Mongo-style '$' operators recursively,
 * and trims control characters from strings to prevent NoSQL/SQL payload smuggling.
 */
export function sanitizeInputValue<T>(value: T, depth = 0): T {
  if (depth > 8) return value;

  if (typeof value === "string") {
    return value
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .trim() as unknown as T;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => sanitizeInputValue(item, depth + 1)) as unknown as T;
  }

  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key) || key.startsWith("$")) {
        continue;
      }
      out[key] = sanitizeInputValue(val, depth + 1);
    }
    return out as T;
  }

  return value;
}

export function getAllowedOrigins(req?: NextRequest): Set<string> {
  const origins = new Set<string>();

  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    try {
      origins.add(new URL(raw).origin);
    } catch {
      // Ignore malformed env origin
    }
  }

  if (req) {
    const host = req.headers.get("host");
    const proto = req.headers.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
    if (host) {
      origins.add(`${proto}://${host}`);
      origins.add(`http://${host}`);
      origins.add(`https://${host}`);
    }
    if (req.nextUrl?.origin) {
      origins.add(req.nextUrl.origin);
    }
  }

  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }

  return origins;
}

export function buildRestrictiveCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get("origin");
  const allowed = getAllowedOrigins(req);

  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-CSRF-Token, X-Requested-With, Authorization",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store, no-cache, must-revalidate",
  };

  if (origin && allowed.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }

  return headers;
}

/**
 * Enforces Origin / Sec-Fetch-Site CSRF defense and CORS origin restriction on cookie-authenticated POST routes.
 */
export function verifyCsrfAndOrigin(req: NextRequest): { ok: boolean; error?: string } {
  const allowed = getAllowedOrigins(req);
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const fetchSite = req.headers.get("sec-fetch-site");

  if (fetchSite && !["same-origin", "same-site", "none"].includes(fetchSite.toLowerCase())) {
    return { ok: false, error: "Forbidden: Cross-site request rejected." };
  }

  if (origin) {
    if (!allowed.has(origin)) {
      return { ok: false, error: "Forbidden: Request origin is not allowed." };
    }
  } else if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowed.has(refOrigin)) {
        return { ok: false, error: "Forbidden: Request referer origin is not allowed." };
      }
    } catch {
      return { ok: false, error: "Forbidden: Malformed referer header." };
    }
  }

  return { ok: true };
}

/**
 * Reads JSON body safely while enforcing strict byte size limit (HTTP 413 on oversize).
 */
export async function parseBoundedJsonBody<T = Record<string, unknown>>(
  req: NextRequest,
  maxBytes = 32 * 1024
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, status: 413, error: "Request payload exceeds maximum allowed size." };
  }

  try {
    const rawBuffer = Buffer.from(await req.arrayBuffer());
    if (rawBuffer.byteLength > maxBytes) {
      return { ok: false, status: 413, error: "Request payload exceeds maximum allowed size." };
    }
    if (rawBuffer.byteLength === 0) {
      return { ok: false, status: 400, error: "Request body cannot be empty." };
    }

    const parsed = JSON.parse(rawBuffer.toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: "Invalid JSON request body." };
    }

    const prohibitedField = detectProhibitedPaymentInstrumentFields(parsed);
    if (prohibitedField) {
      logSecurityAnomaly("PROHIBITED_PAYMENT_INSTRUMENT_DATA", {
        reason: `Rejected request containing prohibited raw payment field '${prohibitedField}'`,
        meta: { field: prohibitedField },
      });
      return {
        ok: false,
        status: 400,
        error: "Direct submission of card numbers, CVVs, PINs, or OTPs is strictly prohibited. Use Razorpay Checkout.",
      };
    }

    return { ok: true, data: sanitizeInputValue(parsed) as T };
  } catch {
    return { ok: false, status: 400, error: "Malformed JSON request payload." };
  }
}

export function getClientIp(req?: NextRequest): string {
  if (!req) return "server-action";
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown-ip";
}

export function applyPaymentRateLimit(
  action:
    | "create-order"
    | "verify-payment"
    | "reconcile-payment"
    | "cod-order"
    | "admin-refund"
    | "admin-cancel",
  identifier: string,
  limit = 15,
  windowMs = 60_000
) {
  return checkRateLimit({
    key: `payment:${action}:${identifier}`,
    limit,
    windowMs,
  });
}

export function validateAddressSnapshot(
  raw: unknown
): { valid: true; address: AddressSnapshot } | { valid: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, error: "Please provide a valid address object." };
  }

  const sanitized = sanitizeInputValue(raw as Record<string, unknown>);
  const full_name = String(sanitized.full_name || "").slice(0, 120);
  const phone = String(sanitized.phone || "").replace(/[^\d+\s-]/g, "").slice(0, 20);
  const address_line1 = String(sanitized.address_line1 || "").slice(0, 240);
  const address_line2 = sanitized.address_line2 ? String(sanitized.address_line2).slice(0, 240) : null;
  const city = String(sanitized.city || "").slice(0, 80);
  const state = String(sanitized.state || "").slice(0, 80);
  const postal_code = String(sanitized.postal_code || "").replace(/[^A-Za-z0-9\s-]/g, "").slice(0, 16);
  const country = String(sanitized.country || "India").slice(0, 60);

  if (
    full_name.length < 2 ||
    phone.replace(/\D/g, "").length < 7 ||
    address_line1.length < 3 ||
    city.length < 2 ||
    state.length < 2 ||
    postal_code.length < 4
  ) {
    return { valid: false, error: "Please provide a complete, valid delivery address." };
  }

  return {
    valid: true,
    address: {
      full_name,
      phone,
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
      country,
    },
  };
}

export function isValidRazorpayOrderId(id?: string | null): boolean {
  return typeof id === "string" && /^order_[A-Za-z0-9_]{4,64}$/.test(id);
}

export function isValidRazorpayPaymentId(id?: string | null): boolean {
  return typeof id === "string" && /^pay_[A-Za-z0-9_]{4,64}$/.test(id);
}

export function isValidHmacHex(sig?: string | null): boolean {
  return typeof sig === "string" && /^[a-f0-9]{64}$/i.test(sig);
}

/**
 * Formats error responses safely without leaking internal traces or DB details in production.
 */
export function formatSafeError(err: unknown, fallback = "Payment processing error."): string {
  if (process.env.NODE_ENV === "production") {
    return fallback;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function jsonWithCors(
  req: NextRequest,
  body: Record<string, unknown>,
  status = 200,
  extraHeaders: Record<string, string> = {}
) {
  return NextResponse.json(body, {
    status,
    headers: {
      ...buildRestrictiveCorsHeaders(req),
      ...extraHeaders,
    },
  });
}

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
