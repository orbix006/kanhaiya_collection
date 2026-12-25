/**
 * Promo Coupons & Discount Evaluation Engine
 * Delegates strictly to the centralized offers configuration (config/offers.json)
 * and deterministic pricing engine (lib/offers/engine.ts).
 */

import { getOffersConfig } from "@/lib/offers/config";
import {
  getCouponChips,
  validateOfferCoupon,
  type CouponChipStatus,
  type OffersConfig,
} from "@/lib/offers/engine";

export interface Coupon {
  id: string;
  code: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  min_order: number;
  max_discount?: number | null;
  is_active: boolean;
  expires_at?: string | null;
  starts_at?: string | null;
  description?: string | null;
}

export interface CouponValidationResult {
  valid: boolean;
  coupon?: Coupon;
  discount: number;
  error?: string;
}

function mapCouponsFromConfig(config: OffersConfig): Coupon[] {
  return config.coupons.map((c) => ({
    id: `cpn-${c.code.toLowerCase()}`,
    code: c.code,
    discount_type: c.discountType === "fixed" ? "fixed" : "percentage",
    discount_value: c.discountType === "fixed" ? Number(c.fixedAmount ?? 0) : c.percent,
    min_order: c.minCart,
    max_discount: c.maxDiscount,
    is_active: c.active,
    starts_at: c.startsAt || null,
    expires_at: c.endsAt || null,
    description: c.description || null,
  }));
}

export const SEED_COUPONS: Coupon[] = mapCouponsFromConfig(getOffersConfig());

/**
 * Returns all configured coupons from config/offers.json mapped to the Coupon contract.
 */
export function getAllCoupons(configOverride?: OffersConfig): Coupon[] {
  return mapCouponsFromConfig(configOverride || getOffersConfig());
}

export function getEligibleCouponChips(
  subtotal: number,
  configOverride?: OffersConfig
): CouponChipStatus[] {
  return getCouponChips(subtotal, configOverride || getOffersConfig());
}

/**
 * Validates a coupon code against current subtotal using the unified offer engine.
 */
export function validateCoupon(
  code: string,
  subtotal: number,
  configOverride?: OffersConfig
): CouponValidationResult {
  const config = configOverride || getOffersConfig();
  const res = validateOfferCoupon(code, subtotal, config);

  if (!res.valid || !res.coupon) {
    return {
      valid: false,
      discount: 0,
      error: res.error || "Invalid coupon code.",
    };
  }

  return {
    valid: true,
    discount: res.discount,
    coupon: {
      id: `cpn-${res.coupon.code.toLowerCase()}`,
      code: res.coupon.code,
      discount_type: res.coupon.discountType === "fixed" ? "fixed" : "percentage",
      discount_value:
        res.coupon.discountType === "fixed"
          ? Number(res.coupon.fixedAmount ?? 0)
          : res.coupon.percent,
      min_order: res.coupon.minCart,
      max_discount: res.coupon.maxDiscount,
      is_active: res.coupon.active,
      starts_at: res.coupon.startsAt || null,
      expires_at: res.coupon.endsAt || null,
      description: res.coupon.description || null,
    },
  };
}
