import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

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

    const eventRecord: StoredOfferEvent = {
      event: eventName,
      properties:
        body?.properties && typeof body.properties === "object"
          ? (body.properties as Record<string, unknown>)
          : {},
      path:
        typeof body?.path === "string"
          ? body.path.slice(0, 200)
          : "/",
      timestamp:
        typeof body?.timestamp === "string"
          ? body.timestamp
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
