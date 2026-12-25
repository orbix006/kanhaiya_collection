export interface OfferCouponConfig {
  code: string;
  minCart: number;
  percent: number;
  discountType?: "percentage" | "fixed";
  fixedAmount?: number;
  maxDiscount: number | null;
  usageLimit?: number | null;
  usedCount?: number;
  startsAt?: string | null;
  endsAt?: string | null;
  active: boolean;
  description?: string | null;
  isCampaignCode?: boolean;
}

export interface PrepaidOfferConfig {
  enabled: boolean;
  extraPercent: number;
  maxDiscount?: number | null;
  freeGiftName: string;
  freeGiftMinimumSubtotal?: number;
  headline?: string;
}

export interface StackingRulesConfig {
  maxCouponsPerOrder: number;
  allowFreeDeliveryWithCoupon: boolean;
  allowPrepaidGiftWithCoupon: boolean;
  allowPrepaidDiscountWithCoupon: boolean;
}

export interface BundleSlotConfig {
  key: string;
  label: string;
  role: string;
  appliesSelectedSize: boolean;
  searchKeywords: string[];
  productId?: string | null;
  fallbackPrice: number;
}

export interface BundleOfferConfig {
  id: string;
  slug: string;
  name: string;
  subtitle?: string;
  badge?: string;
  bundlePrice: number;
  sizeOptions: string[];
  defaultSize: string;
  active: boolean;
  slots: BundleSlotConfig[];
}

export interface OffersConfig {
  currency: "INR";
  freeDeliveryEnabled?: boolean;
  freeDeliveryThreshold: number | null;
  standardShippingFee: number;
  codFee: number;
  prepaid: PrepaidOfferConfig;
  stacking: StackingRulesConfig;
  coupons: OfferCouponConfig[];
  bundles: BundleOfferConfig[];
}

export type PaymentMethodOption = "razorpay" | "cod";

export interface CouponChipStatus {
  code: string;
  percent: number;
  discountType?: "percentage" | "fixed";
  fixedAmount?: number;
  minCart: number;
  maxDiscount: number | null;
  description: string;
  eligible: boolean;
  amountNeeded: number;
  estimatedSavings: number;
  isCampaignCode: boolean;
}

export interface CouponEvaluationResult {
  valid: boolean;
  coupon?: OfferCouponConfig;
  discount: number;
  reason?:
    | "empty"
    | "invalid"
    | "inactive"
    | "not_started"
    | "expired"
    | "usage_limit"
    | "below_min";
  error?: string;
}

export interface FreeDeliveryEvaluation {
  enabled: boolean;
  threshold: number | null;
  standardFee: number;
  qualified: boolean;
  shippingFee: number;
  amountRemaining: number;
  progressPercent: number;
}

export interface OrderPricingBreakdown {
  currency: "INR";
  subtotal: number;
  campaignDiscount: number;
  bundleDiscount: number;
  couponDiscount: number;
  appliedCoupon: OfferCouponConfig | null;
  prepaidDiscount: number;
  freeGiftName: string | null;
  codFee: number;
  shippingFee: number;
  tax: number;
  total: number;
  freeDelivery: FreeDeliveryEvaluation;
  eligibleCoupons: CouponChipStatus[];
}

export interface BundlePricingSummary {
  separateTotal: number;
  bundlePrice: number;
  savings: number;
  savingsPercent: number;
}

function toInr(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}

/**
 * Evaluates free delivery threshold progress and shipping fee in INR.
 * When freeDeliveryEnabled is false or threshold is missing/<=0, free delivery is disabled
 * and standard shipping applies without advertising a free-delivery threshold.
 */
export function evaluateFreeDelivery(
  netSubtotalAfterDiscounts: number,
  config: Pick<OffersConfig, "freeDeliveryEnabled" | "freeDeliveryThreshold" | "standardShippingFee">,
  hasItems = true
): FreeDeliveryEvaluation {
  const rawThreshold =
    config.freeDeliveryThreshold === null || config.freeDeliveryThreshold === undefined
      ? 0
      : toInr(config.freeDeliveryThreshold);
  const enabled = config.freeDeliveryEnabled !== false && rawThreshold > 0;
  const standardFee = Math.max(0, toInr(config.standardShippingFee));
  const safeNet = Math.max(0, toInr(netSubtotalAfterDiscounts));

  if (!enabled) {
    return {
      enabled: false,
      threshold: null,
      standardFee,
      qualified: false,
      shippingFee: hasItems && safeNet > 0 ? standardFee : 0,
      amountRemaining: 0,
      progressPercent: 0,
    };
  }

  if (!hasItems || safeNet === 0) {
    return {
      enabled: true,
      threshold: rawThreshold,
      standardFee,
      qualified: false,
      shippingFee: 0,
      amountRemaining: rawThreshold,
      progressPercent: 0,
    };
  }

  const qualified = safeNet >= rawThreshold;
  const amountRemaining = qualified ? 0 : Math.max(0, rawThreshold - safeNet);
  const progressPercent = Math.min(100, Math.round((safeNet / rawThreshold) * 100));

  return {
    enabled: true,
    threshold: rawThreshold,
    standardFee,
    qualified,
    shippingFee: qualified ? 0 : standardFee,
    amountRemaining,
    progressPercent,
  };
}

export interface DbAnnouncementRecord {
  id: string;
  text?: string | null;
  text_hi?: string | null;
  text_en?: string | null;
  link?: string | null;
  is_active?: boolean;
  active?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  display_order?: number;
  sortOrder?: number;
  deleted_at?: string | null;
}

/**
 * Filters announcements strictly by active flag, soft-delete state, and start/end schedule.
 */
export function filterActiveAnnouncements<T extends DbAnnouncementRecord>(
  items: T[],
  nowMs = Date.now()
): T[] {
  return (items || [])
    .filter((item) => {
      if (!item || item.deleted_at) return false;
      const isEnabled =
        typeof item.is_active === "boolean"
          ? item.is_active
          : typeof item.active === "boolean"
          ? item.active
          : false;
      if (!isEnabled) return false;
      if (item.starts_at) {
        const startMs = Date.parse(item.starts_at);
        if (Number.isFinite(startMs) && nowMs < startMs) return false;
      }
      if (item.ends_at) {
        const endMs = Date.parse(item.ends_at);
        if (Number.isFinite(endMs) && nowMs > endMs) return false;
      }
      const hasText = Boolean(
        item.text_hi?.trim() || item.text_en?.trim() || item.text?.trim()
      );
      return hasText;
    })
    .sort(
      (a, b) =>
        Number(a.display_order ?? a.sortOrder ?? 0) -
        Number(b.display_order ?? b.sortOrder ?? 0)
    );
}

/**
 * Computes discount for a single coupon against an INR base subtotal.
 */
export function calculateCouponAmount(
  coupon: OfferCouponConfig,
  eligibleSubtotal: number
): number {
  const safeSubtotal = Math.max(0, toInr(eligibleSubtotal));
  if (safeSubtotal <= 0) return 0;

  if (coupon.discountType === "fixed") {
    const fixed = toInr(coupon.fixedAmount ?? 0);
    if (fixed <= 0) return 0;
    return Math.min(safeSubtotal, fixed);
  }

  if (coupon.percent <= 0) return 0;
  const raw = Math.round((safeSubtotal * coupon.percent) / 100);
  const capped =
    coupon.maxDiscount !== null && coupon.maxDiscount !== undefined && coupon.maxDiscount > 0
      ? Math.min(raw, toInr(coupon.maxDiscount))
      : raw;
  return Math.min(safeSubtotal, capped);
}

/**
 * Validates one coupon code strictly against active status, schedule window, and minimum cart value.
 */
export function validateOfferCoupon(
  rawCode: string,
  cartSubtotal: number,
  config: OffersConfig,
  nowMs: number = Date.now()
): CouponEvaluationResult {
  const normalized = (rawCode || "").trim().toUpperCase();
  if (!normalized) {
    return {
      valid: false,
      discount: 0,
      reason: "empty",
      error: "Please enter a coupon code.",
    };
  }

  const found = (config.coupons || []).find(
    (c) => c.code.trim().toUpperCase() === normalized
  );

  if (!found) {
    return {
      valid: false,
      discount: 0,
      reason: "invalid",
      error: `Coupon code "${normalized}" is invalid.`,
    };
  }

  if (!found.active) {
    return {
      valid: false,
      discount: 0,
      reason: "inactive",
      error: `Coupon "${found.code}" is not active right now.`,
    };
  }

  if (found.startsAt) {
    const startMs = new Date(found.startsAt).getTime();
    if (Number.isFinite(startMs) && nowMs < startMs) {
      return {
        valid: false,
        discount: 0,
        reason: "not_started",
        error: `Coupon "${found.code}" is not active yet.`,
      };
    }
  }

  if (found.endsAt) {
    const endMs = new Date(found.endsAt).getTime();
    if (Number.isFinite(endMs) && nowMs > endMs) {
      return {
        valid: false,
        discount: 0,
        reason: "expired",
        error: `Coupon "${found.code}" has expired.`,
      };
    }
  }

  if (
    found.usageLimit !== null &&
    found.usageLimit !== undefined &&
    Number(found.usedCount || 0) >= Number(found.usageLimit)
  ) {
    return {
      valid: false,
      discount: 0,
      reason: "usage_limit",
      error: `Coupon "${found.code}" has reached its usage limit.`,
    };
  }

  const safeSubtotal = Math.max(0, toInr(cartSubtotal));
  const minCart = Math.max(0, toInr(found.minCart));
  if (safeSubtotal < minCart) {
    const deficit = minCart - safeSubtotal;
    return {
      valid: false,
      discount: 0,
      reason: "below_min",
      error: `Add ₹${deficit.toLocaleString("en-IN")} more to unlock ${found.code} (min. order ₹${minCart.toLocaleString("en-IN")}).`,
    };
  }

  const discount = calculateCouponAmount(found, safeSubtotal);
  return {
    valid: true,
    coupon: found,
    discount,
  };
}

/**
 * Lists currently active coupons and indicates whether each meets the cart minimum.
 */
export function getCouponChips(
  cartSubtotal: number,
  config: OffersConfig,
  nowMs: number = Date.now()
): CouponChipStatus[] {
  const safeSubtotal = Math.max(0, toInr(cartSubtotal));

  return (config.coupons || [])
    .filter((coupon) => {
      if (!coupon.active) return false;
      if (coupon.startsAt) {
        const startMs = new Date(coupon.startsAt).getTime();
        if (Number.isFinite(startMs) && nowMs < startMs) return false;
      }
      if (coupon.endsAt) {
        const endMs = new Date(coupon.endsAt).getTime();
        if (Number.isFinite(endMs) && nowMs > endMs) return false;
      }
      if (
        coupon.usageLimit !== null &&
        coupon.usageLimit !== undefined &&
        Number(coupon.usedCount || 0) >= Number(coupon.usageLimit)
      ) {
        return false;
      }
      return true;
    })
    .map((coupon) => {
      const minCart = Math.max(0, toInr(coupon.minCart));
      const eligible = safeSubtotal > 0 && safeSubtotal >= minCart;
      const amountNeeded = Math.max(0, minCart - safeSubtotal);
      const estimatedSavings = calculateCouponAmount(coupon, Math.max(safeSubtotal, minCart));

      return {
        code: coupon.code.toUpperCase(),
        percent: coupon.percent,
        discountType: coupon.discountType || "percentage",
        fixedAmount: coupon.fixedAmount,
        minCart,
        maxDiscount: coupon.maxDiscount ?? null,
        description:
          coupon.description ||
          (coupon.discountType === "fixed"
            ? `₹${toInr(coupon.fixedAmount ?? 0).toLocaleString("en-IN")} off${minCart > 0 ? ` above ₹${minCart.toLocaleString("en-IN")}` : ""}`
            : `${coupon.percent}% off${minCart > 0 ? ` above ₹${minCart.toLocaleString("en-IN")}` : ""}`),
        eligible,
        amountNeeded,
        estimatedSavings,
        isCampaignCode: Boolean(coupon.isCampaignCode),
      };
    })
    .sort((a, b) => a.minCart - b.minCart);
}

/**
 * Authoritative deterministic pricing & stacking engine (INR integers).
 * Rules:
 * - Only one coupon can be applied at a time.
 * - Free delivery and prepaid gift/extra discount can stack with an eligible coupon.
 * - COD fee applies only when paymentMethod === "cod".
 */
export function computeOrderTotals(params: {
  subtotal: number;
  couponCode?: string | null;
  campaignDiscount?: number;
  bundleDiscount?: number;
  paymentMethod?: PaymentMethodOption;
  hasItems?: boolean;
  config: OffersConfig;
  nowMs?: number;
}): OrderPricingBreakdown {
  const {
    subtotal: rawSubtotal,
    couponCode,
    campaignDiscount: rawCampaignDiscount = 0,
    bundleDiscount: rawBundleDiscount = 0,
    paymentMethod = "razorpay",
    hasItems = rawSubtotal > 0,
    config,
    nowMs = Date.now(),
  } = params;

  const subtotal = toInr(rawSubtotal);
  const campaignDiscount = Math.min(subtotal, toInr(rawCampaignDiscount));
  const afterCampaign = Math.max(0, subtotal - campaignDiscount);
  const bundleDiscount = Math.min(afterCampaign, toInr(rawBundleDiscount));
  const couponBase = Math.max(0, afterCampaign - bundleDiscount);

  let appliedCoupon: OfferCouponConfig | null = null;
  let couponDiscount = 0;

  if (hasItems && couponCode && couponBase > 0) {
    const evalResult = validateOfferCoupon(couponCode, couponBase, config, nowMs);
    if (evalResult.valid && evalResult.coupon) {
      appliedCoupon = evalResult.coupon;
      couponDiscount = evalResult.discount;
    }
  }

  const netAfterCoupon = Math.max(0, couponBase - couponDiscount);

  const allowFreeDelivery =
    !appliedCoupon || config.stacking?.allowFreeDeliveryWithCoupon !== false;

  const freeDelivery = evaluateFreeDelivery(
    allowFreeDelivery ? netAfterCoupon : 0,
    config,
    hasItems && subtotal > 0
  );

  // Prepaid extra discount disabled so Total Payable = max(0, subtotal - discounts + shipping)
  const prepaidDiscount = 0;
  let freeGiftName: string | null = null;

  if (
    hasItems &&
    subtotal > 0 &&
    paymentMethod === "razorpay" &&
    config.prepaid?.enabled
  ) {
    const canStackGift =
      !appliedCoupon || config.stacking?.allowPrepaidGiftWithCoupon !== false;
    const minGiftSub = Math.max(0, toInr(config.prepaid.freeGiftMinimumSubtotal || 0));
    if (canStackGift && netAfterCoupon >= minGiftSub && config.prepaid.freeGiftName?.trim()) {
      freeGiftName = config.prepaid.freeGiftName.trim();
    }
  }

  const codFee =
    hasItems && subtotal > 0 && paymentMethod === "cod"
      ? Math.max(0, toInr(config.codFee))
      : 0;

  const total = Math.max(
    0,
    netAfterCoupon + freeDelivery.shippingFee + codFee
  );

  return {
    currency: "INR",
    subtotal,
    campaignDiscount,
    bundleDiscount,
    couponDiscount,
    appliedCoupon,
    prepaidDiscount,
    freeGiftName,
    codFee,
    shippingFee: freeDelivery.shippingFee,
    tax: 0,
    total,
    freeDelivery,
    eligibleCoupons: getCouponChips(couponBase, config, nowMs),
  };
}

/**
 * Calculates individual slot total vs fixed bundle price ("You save ₹X").
 */
export function computeBundlePricing(
  slotPrices: number[],
  bundlePrice: number
): BundlePricingSummary {
  const separateTotal = slotPrices.reduce((sum, p) => sum + toInr(p), 0);
  const normalizedBundlePrice = Math.max(0, toInr(bundlePrice));
  const savings = Math.max(0, separateTotal - normalizedBundlePrice);
  const savingsPercent =
    separateTotal > 0 ? Math.round((savings / separateTotal) * 100) : 0;

  return {
    separateTotal,
    bundlePrice: normalizedBundlePrice,
    savings,
    savingsPercent,
  };
}
