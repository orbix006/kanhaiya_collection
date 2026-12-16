if (typeof window !== "undefined") {
  throw new Error("SECURITY VIOLATION: lib/offers/config.server.ts must never be imported in client code.");
}

import fs from "node:fs";
import path from "node:path";
import rawBundledOffers from "@/config/offers.json";
import type { OffersConfig } from "./engine";
import { normalizeOffersConfig } from "./config";
import { getStoreDeliverySettings } from "@/lib/data/cms";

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

/**
 * Authoritative server offers loader combining offers config with live DB
 * store_settings free-delivery configuration (never uses hardcoded fallback thresholds).
 */
export async function getDbOffersConfig(): Promise<OffersConfig> {
  const base = getServerOffersConfig();
  const delivery = await getStoreDeliverySettings();
  return {
    ...base,
    freeDeliveryEnabled: delivery.freeDeliveryEnabled,
    freeDeliveryThreshold: delivery.freeDeliveryEnabled
      ? delivery.freeDeliveryThreshold
      : null,
    standardShippingFee: delivery.standardShippingFee,
  };
}
