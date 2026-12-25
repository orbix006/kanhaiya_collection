if (typeof window !== "undefined") {
  throw new Error("SECURITY VIOLATION: lib/offers/config.server.ts must never be imported in client code.");
}

import fs from "node:fs";
import path from "node:path";
import rawBundledOffers from "@/config/offers.json";
import type { OfferCouponConfig, OffersConfig } from "./engine";
import { normalizeOffersConfig } from "./config";
import { getStoreDeliverySettings } from "@/lib/data/cms";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";

/**
 * Reads config/offers.json from disk on the server so owner config edits
 * take effect immediately without rebuilding.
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

async function fetchDbCoupons(): Promise<OfferCouponConfig[]> {
  if (!isSupabaseConfigured()) return [];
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
      .filter((row: any) => {
        if (!row?.code || !row.is_active) return false;
        if (
          row.usage_limit !== null &&
          row.usage_limit !== undefined &&
          Number(row.used_count || 0) >= Number(row.usage_limit)
        ) {
          return false;
        }
        return true;
      })
      .map((row: any) => {
        const isFixed = String(row.discount_type || "").toLowerCase() === "fixed";
        const val = Number(row.discount_value || 0);
        return {
          code: String(row.code).trim().toUpperCase(),
          minCart: Number(row.min_order_amount || 0),
          percent: isFixed ? 0 : val,
          discountType: isFixed ? "fixed" : "percentage",
          fixedAmount: isFixed ? val : undefined,
          maxDiscount:
            row.max_discount !== null && row.max_discount !== undefined
              ? Number(row.max_discount)
              : null,
          startsAt: row.starts_at || null,
          endsAt: row.expires_at || null,
          active: Boolean(row.is_active),
          description: row.description || null,
        } satisfies OfferCouponConfig;
      });
  } catch {
    return [];
  }
}

/**
 * Authoritative server offers loader combining offers config with live DB
 * store_settings free-delivery configuration and active public.coupons rows.
 */
export async function getDbOffersConfig(): Promise<OffersConfig> {
  const [base, delivery, dbCoupons] = await Promise.all([
    Promise.resolve(getServerOffersConfig()),
    getStoreDeliverySettings(),
    fetchDbCoupons(),
  ]);

  const mergedMap = new Map<string, OfferCouponConfig>();
  for (const c of dbCoupons) {
    mergedMap.set(c.code.toUpperCase(), c);
  }
  for (const c of base.coupons || []) {
    const key = c.code.toUpperCase();
    if (!mergedMap.has(key)) {
      mergedMap.set(key, c);
    }
  }

  return {
    ...base,
    coupons: Array.from(mergedMap.values()),
    freeDeliveryEnabled: delivery.freeDeliveryEnabled,
    freeDeliveryThreshold: delivery.freeDeliveryEnabled
      ? delivery.freeDeliveryThreshold
      : null,
    standardShippingFee: delivery.standardShippingFee,
  };
}
