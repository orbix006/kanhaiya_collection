import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizeInputValue } from "@/lib/security/payment-guard";

const ALLOWED_EVENTS = new Set([
  "coupon_applied",
  "bundle_added",
  "free_delivery_reached",
]);

interface StoredOfferEvent {
  event: string;
  properties: Record<string, unknown>;
  path: string;
  timestamp: string;
}

export async function POST(request: NextRequest) {
  try {
    const forwardedFor = request.headers.get("x-forwarded-for") || "";
    const clientIp = forwardedFor ? forwardedFor.split(",")[0].trim() : "127.0.0.1";
    const rl = checkRateLimit({
      key: `api-analytics:${clientIp}`,
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many events." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      event?: unknown;
      properties?: unknown;
      path?: unknown;
      timestamp?: unknown;
    } | null;

    const eventName = typeof body?.event === "string" ? body.event.trim() : "";
    if (!ALLOWED_EVENTS.has(eventName)) {
      return NextResponse.json(
        { ok: false, error: "Unsupported analytics event." },
        { status: 400 }
      );
    }

    const sanitizedProps =
      body?.properties && typeof body.properties === "object"
        ? (sanitizeInputValue(body.properties) as Record<string, unknown>)
        : {};
    if (JSON.stringify(sanitizedProps).length > 2048) {
      return NextResponse.json(
        { ok: false, error: "Analytics properties payload too large." },
        { status: 400 }
      );
    }

    const eventRecord: StoredOfferEvent = {
      event: eventName,
      properties: sanitizedProps,
      path:
        typeof body?.path === "string"
          ? body.path.slice(0, 200)
          : "/",
      timestamp:
        typeof body?.timestamp === "string"
          ? body.timestamp.slice(0, 40)
          : new Date().toISOString(),
    };

    try {
      const logPath = path.join(process.cwd(), "data", "offer_analytics.json");
      let existing: StoredOfferEvent[] = [];
      if (fs.existsSync(logPath)) {
        const raw = fs.readFileSync(logPath, "utf8");
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          existing = parsed as StoredOfferEvent[];
        }
      }
      existing.push(eventRecord);
      // Keep bounded log in local environments
      const bounded = existing.slice(-500);
      fs.writeFileSync(logPath, JSON.stringify(bounded, null, 2), "utf8");
    } catch {
      // Read-only / serverless FS is non-fatal
    }

    return NextResponse.json({ ok: true, recorded: eventName });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
