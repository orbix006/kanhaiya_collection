import { NextRequest, NextResponse } from "next/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import crypto from "crypto";

export async function POST(request: NextRequest) {
  try {
    const forwardedFor = request.headers.get("x-forwarded-for") || "";
    const clientIp = forwardedFor ? forwardedFor.split(",")[0].trim() : "127.0.0.1";
    const rl = checkRateLimit({
      key: `api-track:${clientIp}`,
      limit: 120,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many tracking requests." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const isConfigured =
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co" &&
      process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http");

    if (!isConfigured || !isSupabaseServiceConfigured()) {
      return NextResponse.json({ ok: true });
    }

    const body = await request.json().catch(() => ({}));
    const rawPath = typeof body?.path === "string" ? body.path.trim() : "/";
    const normalizedPath = (rawPath.startsWith("/") ? rawPath : `/${rawPath}`).slice(0, 500);
    const referrer =
      typeof body?.referrer === "string" ? body.referrer.trim().slice(0, 1000) : "";

    // 1. Resolve or generate persistent visitor_key cookie (UUID)
    let visitorKey = request.cookies.get("kc_vid")?.value;
    let isNewVisitorCookie = false;
    if (!visitorKey || visitorKey.length > 100) {
      visitorKey = `v_${crypto.randomUUID()}`;
      isNewVisitorCookie = true;
    }

    // 2. Resolve or generate session_id cookie (30 min sliding window)
    let sessionId = request.cookies.get("kc_sid")?.value;
    if (!sessionId || sessionId.length > 100) {
      sessionId = `s_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
    }

    // 3. Anonymized IP hash (never store raw client IP)
    const userAgent = (request.headers.get("user-agent") || "unknown").slice(0, 500);
    const ipSalt = process.env.TRACK_SALT || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    const ipHash = crypto
      .createHash("sha256")
      .update(`${clientIp}:${ipSalt}`)
      .digest("hex")
      .slice(0, 32);

    // 4. Invoke authoritative public.track_page_view RPC using service role client
    const supabase = createServiceClient();
    await (supabase.rpc as any)("track_page_view", {
      p_visitor_key: visitorKey,
      p_session_id: sessionId,
      p_path: normalizedPath,
      p_referrer: referrer,
      p_user_agent: userAgent,
      p_ip_hash: ipHash,
      p_consented: false,
    });

    const response = NextResponse.json({ ok: true });
    const isSecure = process.env.NODE_ENV === "production";

    if (isNewVisitorCookie) {
      response.cookies.set("kc_vid", visitorKey, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: isSecure,
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    response.cookies.set("kc_sid", sessionId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
      maxAge: 60 * 30,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to process analytics request." },
      { status: 500 }
    );
  }
}
