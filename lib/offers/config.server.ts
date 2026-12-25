if (typeof window !== "undefined") {
  throw new Error("SECURITY VIOLATION: lib/offers/config.server.ts must never be imported in client code.");
}

import fs from "node:fs";
import path from "node:path";
import rawBundledOffers from "@/config/offers.json";
import type { OfferCouponConfig, OffersConfig } from "./engine";
import { normalizeOffersConfig } from "./config";
import { getStoreDeliverySettings } from "@/lib/data/cms";
import { readLocalCoupons } from "@/lib/data/local-coupons";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";

/**
 * Reads config/offers.json from disk on the server for store offer defaults
 * (shipping fee, COD fee, bundle definitions), without fabricating promo codes.
 */
export function getServerOffersConfig(): OffersConfig {
  try {
    const configPath = path.join(process.cwd(), "config", "offers.json");
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf8");
      return normalizeOffersConfig(JSON.parse(raw));
    }
  } catch {
    // Fallback cleanly to bundled JSON
  }
  return normalizeOffersConfig(rawBundledOffers);
}

function mapAdminCouponRowToOfferCoupon(row: any): OfferCouponConfig | null {
  if (!row?.code || !row.is_active) return null;
  if (
    row.usage_limit !== null &&
    row.usage_limit !== undefined &&
    Number(row.used_count || 0) >= Number(row.usage_limit)
  ) {
    return null;
  }

  const isFixed = String(row.discount_type || "").toLowerCase() === "fixed";
  const val = Number(row.discount_value || 0);
  if (!Number.isFinite(val) || val <= 0) return null;

  return {
    code: String(row.code).trim().toUpperCase(),
    minCart: Math.max(0, Number(row.min_order_amount || 0)),
    percent: isFixed ? 0 : Math.min(100, val),
    discountType: isFixed ? "fixed" : "percentage",
    fixedAmount: isFixed ? val : undefined,
    maxDiscount:
      !isFixed && row.max_discount !== null && row.max_discount !== undefined
        ? Math.max(0, Number(row.max_discount))
        : null,
    usageLimit:
      row.usage_limit !== null && row.usage_limit !== undefined
        ? Math.max(1, Math.floor(Number(row.usage_limit)))
        : null,
    usedCount: Math.max(0, Math.floor(Number(row.used_count || 0))),
    startsAt: row.starts_at || null,
    endsAt: row.expires_at || null,
    active: Boolean(row.is_active),
    description: row.description || null,
  };
}

async function fetchDbCoupons(): Promise<OfferCouponConfig[]> {
  if (!isSupabaseConfigured()) {
    return readLocalCoupons()
      .map(mapAdminCouponRowToOfferCoupon)
      .filter((c): c is OfferCouponConfig => c !== null);
  }

  try {
    let db: any = isSupabaseServiceConfigured()
      ? createServiceClient()
      : await createClient();
    let { data, error } = await db
      .from("coupons")
      .select(
        "code, description, discount_type, discount_value, min_order_amount, max_discount, usage_limit, used_count, starts_at, expires_at, is_active"
      )
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (
      error &&
      isSupabaseServiceConfigured() &&
      String(error.message || "").toLowerCase().includes("invalid api key")
    ) {
      db = await createClient();
      const retry = await db
        .from("coupons")
        .select(
          "code, description, discount_type, discount_value, min_order_amount, max_discount, usage_limit, used_count, starts_at, expires_at, is_active"
        )
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (error || !Array.isArray(data)) return [];

    return data
      .map(mapAdminCouponRowToOfferCoupon)
      .filter((c): c is OfferCouponConfig => c !== null);
  } catch {
    return [];
  }
}

/**
 * Authoritative server offers loader combining store delivery configuration
 * with ONLY Admin-configured promo codes from public.coupons (or local Admin fallback store).
 */
export async function getDbOffersConfig(): Promise<OffersConfig> {
  const [base, delivery, dbCoupons] = await Promise.all([
    Promise.resolve(getServerOffersConfig()),
    getStoreDeliverySettings(),
    fetchDbCoupons(),
  ]);

  return {
    ...base,
    coupons: dbCoupons,
    freeDeliveryEnabled: delivery.freeDeliveryEnabled,
    freeDeliveryThreshold: delivery.freeDeliveryEnabled
      ? delivery.freeDeliveryThreshold
      : null,
    standardShippingFee: delivery.standardShippingFee,
  };
}
