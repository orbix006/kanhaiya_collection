import rawBundledOffers from "@/config/offers.json";
import type {
  BundleOfferConfig,
  OfferCouponConfig,
  OffersConfig,
} from "./engine";

function sanitizeCoupon(entry: Partial<OfferCouponConfig>): OfferCouponConfig | null {
  const code = typeof entry.code === "string" ? entry.code.trim().toUpperCase() : "";
  if (!code) return null;

  const isFixed = entry.discountType === "fixed";
  if (isFixed) {
    const fixedAmount = Number(entry.fixedAmount ?? 0);
    if (!Number.isFinite(fixedAmount) || fixedAmount <= 0) return null;
    return {
      code,
      minCart: Math.max(0, Math.round(Number(entry.minCart || 0))),
      percent: 0,
      discountType: "fixed",
      fixedAmount: Math.round(fixedAmount),
      maxDiscount: null,
      usageLimit:
        entry.usageLimit !== undefined && entry.usageLimit !== null
          ? Math.max(1, Math.floor(Number(entry.usageLimit)))
          : null,
      usedCount: Math.max(0, Math.floor(Number(entry.usedCount || 0))),
      startsAt: entry.startsAt || null,
      endsAt: entry.endsAt || null,
      active: entry.active !== false,
      description: entry.description || null,
      isCampaignCode: Boolean(entry.isCampaignCode),
    };
  }

  const percent = Number(entry.percent);
  if (!Number.isFinite(percent) || percent <= 0) return null;

  return {
    code,
    minCart: Math.max(0, Math.round(Number(entry.minCart || 0))),
    percent: Math.min(100, Math.max(0, percent)),
    discountType: "percentage",
    maxDiscount:
      entry.maxDiscount !== undefined && entry.maxDiscount !== null
        ? Math.max(0, Math.round(Number(entry.maxDiscount)))
        : null,
    usageLimit:
      entry.usageLimit !== undefined && entry.usageLimit !== null
        ? Math.max(1, Math.floor(Number(entry.usageLimit)))
        : null,
    usedCount: Math.max(0, Math.floor(Number(entry.usedCount || 0))),
    startsAt: entry.startsAt || null,
    endsAt: entry.endsAt || null,
    active: entry.active !== false,
    description: entry.description || null,
    isCampaignCode: Boolean(entry.isCampaignCode),
  };
}

export function normalizeOffersConfig(raw: unknown): OffersConfig {
  const fallback = rawBundledOffers as OffersConfig;
  const source =
    raw && typeof raw === "object" ? (raw as Partial<OffersConfig>) : fallback;

  const coupons = Array.isArray(source.coupons)
    ? source.coupons
        .map(sanitizeCoupon)
        .filter((c): c is OfferCouponConfig => c !== null)
    : fallback.coupons;

  const bundles = Array.isArray(source.bundles)
    ? (source.bundles as BundleOfferConfig[]).filter(
        (b) => b && typeof b.id === "string" && b.active !== false
      )
    : fallback.bundles;

  const rawThreshold =
    source.freeDeliveryThreshold === null || source.freeDeliveryThreshold === undefined
      ? null
      : Math.round(Number(source.freeDeliveryThreshold));
  const validThreshold =
    rawThreshold !== null && Number.isFinite(rawThreshold) && rawThreshold > 0
      ? rawThreshold
      : null;
  const freeDeliveryEnabled =
    source.freeDeliveryEnabled === true && validThreshold !== null;

  return {
    currency: "INR",
    freeDeliveryEnabled,
    freeDeliveryThreshold: freeDeliveryEnabled ? validThreshold : null,
    standardShippingFee: Math.max(
      0,
      Math.round(Number(source.standardShippingFee ?? fallback.standardShippingFee ?? 99))
    ),
    codFee: Math.max(
      0,
      Math.round(Number(source.codFee ?? fallback.codFee ?? 49))
    ),
    prepaid: {
      enabled: source.prepaid?.enabled !== false,
      extraPercent: Math.max(
        0,
        Number(source.prepaid?.extraPercent ?? fallback.prepaid?.extraPercent ?? 2)
      ),
      maxDiscount:
        source.prepaid?.maxDiscount !== undefined && source.prepaid?.maxDiscount !== null
          ? Math.max(0, Math.round(Number(source.prepaid.maxDiscount)))
          : fallback.prepaid?.maxDiscount ?? 250,
      freeGiftName:
        (source.prepaid?.freeGiftName ?? fallback.prepaid?.freeGiftName ?? "").trim(),
      freeGiftMinimumSubtotal: Math.max(
        0,
        Math.round(
          Number(
            source.prepaid?.freeGiftMinimumSubtotal ??
              fallback.prepaid?.freeGiftMinimumSubtotal ??
              0
          )
        )
      ),
      headline:
        source.prepaid?.headline ||
        fallback.prepaid?.headline ||
        "Pay online and get a free gift",
    },
    stacking: {
      maxCouponsPerOrder: 1,
      allowFreeDeliveryWithCoupon:
        source.stacking?.allowFreeDeliveryWithCoupon !== false,
      allowPrepaidGiftWithCoupon:
        source.stacking?.allowPrepaidGiftWithCoupon !== false,
      allowPrepaidDiscountWithCoupon:
        source.stacking?.allowPrepaidDiscountWithCoupon !== false,
    },
    coupons,
    bundles,
  };
}

/**
 * Isomorphic offers config reader safe for both client and server bundles.
 */
export function getOffersConfig(): OffersConfig {
  return normalizeOffersConfig(rawBundledOffers);
}

/**
 * Unifies active CMS festive campaigns (such as the existing 20% campaign) with
 * the central offers configuration so campaign discounts use the same engine.
 */
export function mergeCampaignsIntoOffersConfig(
  baseConfig: OffersConfig,
  campaigns?: Array<{
    name?: string | null;
    discount_percent?: number | null;
    starts_at?: string | null;
    ends_at?: string | null;
    is_active?: boolean | null;
  }>
): OffersConfig {
  if (!Array.isArray(campaigns) || campaigns.length === 0) {
    return baseConfig;
  }

  const nowMs = Date.now();
  const activeCampaign = campaigns.find((c) => {
    if (c.is_active === false) return false;
    const pct = Number(c.discount_percent ?? 0);
    if (!Number.isFinite(pct) || pct <= 0) return false;
    if (c.starts_at && new Date(c.starts_at).getTime() > nowMs) return false;
    if (c.ends_at && new Date(c.ends_at).getTime() < nowMs) return false;
    return true;
  });

  if (!activeCampaign) return baseConfig;

  const pct = Math.min(100, Math.max(1, Math.round(Number(activeCampaign.discount_percent))));
  const updatedCoupons = [...baseConfig.coupons];
  const festivalIdx = updatedCoupons.findIndex((c) => c.code === "FESTIVAL20" || c.isCampaignCode);

  const syncedCampaignCoupon: OfferCouponConfig = {
    code: festivalIdx >= 0 ? updatedCoupons[festivalIdx].code : `FESTIVAL${pct}`,
    minCart: festivalIdx >= 0 ? updatedCoupons[festivalIdx].minCart : 0,
    percent: pct,
    maxDiscount: festivalIdx >= 0 ? updatedCoupons[festivalIdx].maxDiscount : 2000,
    startsAt: activeCampaign.starts_at || null,
    endsAt: activeCampaign.ends_at || null,
    active: true,
    description:
      activeCampaign.name
        ? `${pct}% off — ${activeCampaign.name}`
        : `${pct}% festive campaign savings`,
    isCampaignCode: true,
  };

  if (festivalIdx >= 0) {
    updatedCoupons[festivalIdx] = syncedCampaignCoupon;
  } else {
    updatedCoupons.push(syncedCampaignCoupon);
  }

  return {
    ...baseConfig,
    coupons: updatedCoupons,
  };
}
