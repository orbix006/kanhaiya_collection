import { describe, it } from "node:test";
import assert from "node:assert/strict";
import offersJson from "../config/offers.json";
import {
  computeBundlePricing,
  computeOrderTotals,
  evaluateFreeDelivery,
  filterActiveAnnouncements,
  getCouponChips,
  validateOfferCoupon,
  type OffersConfig,
} from "../lib/offers/engine";

const baseConfig: OffersConfig = {
  ...(offersJson as OffersConfig),
  freeDeliveryEnabled: true,
  freeDeliveryThreshold: 999,
  coupons: [
    {
      code: "TEST5",
      minCart: 0,
      percent: 5,
      maxDiscount: 500,
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2027-12-31T23:59:59.000Z",
      active: true,
      description: "5% off test fixture",
    },
    {
      code: "TEST10",
      minCart: 1499,
      percent: 10,
      maxDiscount: 1200,
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2027-12-31T23:59:59.000Z",
      active: true,
      description: "10% off above ₹1,499",
    },
    {
      code: "TESTFEST20",
      minCart: 1999,
      percent: 20,
      maxDiscount: 2000,
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2027-12-31T23:59:59.000Z",
      active: true,
      description: "20% off above ₹1,999",
      isCampaignCode: true,
    },
    {
      code: "TEST20",
      minCart: 2499,
      percent: 20,
      maxDiscount: 2500,
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2027-12-31T23:59:59.000Z",
      active: true,
      description: "20% off above ₹2,499",
    },
  ],
};

describe("Offers System — Free Delivery Threshold (INR)", () => {
  it("charges standard shipping when cart subtotal is below threshold", () => {
    const res = evaluateFreeDelivery(750, baseConfig, true);
    assert.equal(res.qualified, false);
    assert.equal(res.amountRemaining, 249);
    assert.equal(res.shippingFee, baseConfig.standardShippingFee);
    assert.equal(res.progressPercent, 75);
  });

  it("unlocks free delivery at exact threshold and preserves custom config changes", () => {
    const atDefault = evaluateFreeDelivery(999, baseConfig, true);
    assert.equal(atDefault.qualified, true);
    assert.equal(atDefault.amountRemaining, 0);
    assert.equal(atDefault.shippingFee, 0);
    assert.equal(atDefault.progressPercent, 100);

    const custom = evaluateFreeDelivery(
      1100,
      { freeDeliveryEnabled: true, freeDeliveryThreshold: 1299, standardShippingFee: 79 },
      true
    );
    assert.equal(custom.enabled, true);
    assert.equal(custom.qualified, false);
    assert.equal(custom.amountRemaining, 199);
    assert.equal(custom.shippingFee, 79);

    // Updating threshold in DB changes progress percentage and remaining amount
    const updatedThreshold = evaluateFreeDelivery(
      750,
      { freeDeliveryEnabled: true, freeDeliveryThreshold: 1500, standardShippingFee: 99 },
      true
    );
    assert.equal(updatedThreshold.amountRemaining, 750);
    assert.equal(updatedThreshold.progressPercent, 50);
  });

  it("hides free delivery progress and charges standard fee when disabled or threshold is missing", () => {
    const disabled = evaluateFreeDelivery(
      1200,
      { freeDeliveryEnabled: false, freeDeliveryThreshold: 999, standardShippingFee: 99 },
      true
    );
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.threshold, null);
    assert.equal(disabled.qualified, false);
    assert.equal(disabled.shippingFee, 99);
    assert.equal(disabled.amountRemaining, 0);

    const missing = evaluateFreeDelivery(
      1200,
      { freeDeliveryEnabled: true, freeDeliveryThreshold: null, standardShippingFee: 99 },
      true
    );
    assert.equal(missing.enabled, false);
    assert.equal(missing.threshold, null);
    assert.equal(missing.shippingFee, 99);
  });

  it("evaluates free delivery against post-coupon net amount", () => {
    // 1050 cart with TEST5 (53 INR off) drops net to 997 (< 999)
    const totals = computeOrderTotals({
      subtotal: 1050,
      couponCode: "TEST5",
      paymentMethod: "razorpay",
      config: baseConfig,
      nowMs: new Date("2026-06-15T12:00:00Z").getTime(),
    });
    assert.equal(totals.couponDiscount, 53);
    assert.equal(totals.freeDelivery.qualified, false);
    assert.equal(totals.freeDelivery.amountRemaining, 2);
    assert.equal(totals.shippingFee, baseConfig.standardShippingFee);
  });
});

describe("Offers System — Coupon Discount Ladder & Validation", () => {
  const fixedNow = new Date("2026-06-15T12:00:00Z").getTime();

  it("rejects empty, unknown, inactive, not-started, expired, and below-minimum codes clearly", () => {
    assert.equal(validateOfferCoupon("", 1500, baseConfig, fixedNow).reason, "empty");
    assert.equal(validateOfferCoupon("UNKNOWN99", 1500, baseConfig, fixedNow).reason, "invalid");

    const belowMin = validateOfferCoupon("TEST10", 1200, baseConfig, fixedNow);
    assert.equal(belowMin.valid, false);
    assert.equal(belowMin.reason, "below_min");
    assert.match(belowMin.error || "", /299/);

    const customConfig: OffersConfig = {
      ...baseConfig,
      coupons: [
        ...baseConfig.coupons,
        {
          code: "EXPIRED20",
          minCart: 0,
          percent: 20,
          maxDiscount: 500,
          startsAt: "2025-01-01T00:00:00Z",
          endsAt: "2025-12-31T23:59:59Z",
          active: true,
        },
        {
          code: "FUTURE15",
          minCart: 0,
          percent: 15,
          maxDiscount: 500,
          startsAt: "2028-01-01T00:00:00Z",
          endsAt: "2028-12-31T23:59:59Z",
          active: true,
        },
        {
          code: "PAUSED5",
          minCart: 0,
          percent: 5,
          maxDiscount: 200,
          active: false,
        },
      ],
    };

    assert.equal(validateOfferCoupon("EXPIRED20", 1000, customConfig, fixedNow).reason, "expired");
    assert.equal(validateOfferCoupon("FUTURE15", 1000, customConfig, fixedNow).reason, "not_started");
    assert.equal(validateOfferCoupon("PAUSED5", 1000, customConfig, fixedNow).reason, "inactive");
  });

  it("applies TEST5, TEST10, TEST20, and existing 20% TESTFEST20 campaign with maxDiscount caps", () => {
    const k5 = validateOfferCoupon("test5", 800, baseConfig, fixedNow);
    assert.equal(k5.valid, true);
    assert.equal(k5.discount, 40);

    const k10 = validateOfferCoupon("TEST10", 1600, baseConfig, fixedNow);
    assert.equal(k10.valid, true);
    assert.equal(k10.discount, 160);

    const fest20 = validateOfferCoupon("TESTFEST20", 2000, baseConfig, fixedNow);
    assert.equal(fest20.valid, true);
    assert.equal(fest20.discount, 400);

    const k20Capped = validateOfferCoupon("TEST20", 20000, baseConfig, fixedNow);
    assert.equal(k20Capped.valid, true);
    assert.equal(k20Capped.discount, 2500);
  });

  it("surfaces eligible chips accurately per cart subtotal", () => {
    const chips = getCouponChips(1600, baseConfig, fixedNow);
    const byCode = new Map(chips.map((c) => [c.code, c]));
    assert.equal(byCode.get("TEST5")?.eligible, true);
    assert.equal(byCode.get("TEST10")?.eligible, true);
    assert.equal(byCode.get("TESTFEST20")?.eligible, false);
    assert.equal(byCode.get("TESTFEST20")?.amountNeeded, 399);
    assert.equal(byCode.get("TEST20")?.eligible, false);
    assert.equal(byCode.get("TEST20")?.amountNeeded, 899);
  });
});

describe("Offers System — Stacking Rules, Prepaid Gift, COD Fee & Bundles", () => {
  const fixedNow = new Date("2026-06-15T12:00:00Z").getTime();

  it("allows only one coupon at a time while stacking free delivery and prepaid extra 2% + free gift", () => {
    const razorpayTotals = computeOrderTotals({
      subtotal: 2000,
      couponCode: "TEST10",
      paymentMethod: "razorpay",
      config: baseConfig,
      nowMs: fixedNow,
    });

    // Coupon: 10% of 2000 = 200 -> Net = 1800 (>= 999 free delivery -> shipping 0)
    // Prepaid 2% of 1800 = 36 -> Total = 1764 + Free Gift stacked
    assert.equal(razorpayTotals.couponDiscount, 200);
    assert.equal(razorpayTotals.appliedCoupon?.code, "TEST10");
    assert.equal(razorpayTotals.shippingFee, 0);
    assert.equal(razorpayTotals.freeDelivery.qualified, true);
    assert.equal(razorpayTotals.prepaidDiscount, 36);
    assert.equal(razorpayTotals.freeGiftName, baseConfig.prepaid.freeGiftName);
    assert.equal(razorpayTotals.codFee, 0);
    assert.equal(razorpayTotals.total, 1764);
  });

  it("charges transparent COD fee when COD is chosen and omits prepaid incentives", () => {
    const codTotals = computeOrderTotals({
      subtotal: 2000,
      couponCode: "TEST10",
      paymentMethod: "cod",
      config: baseConfig,
      nowMs: fixedNow,
    });

    assert.equal(codTotals.couponDiscount, 200);
    assert.equal(codTotals.shippingFee, 0);
    assert.equal(codTotals.prepaidDiscount, 0);
    assert.equal(codTotals.freeGiftName, null);
    assert.equal(codTotals.codFee, baseConfig.codFee);
    assert.equal(codTotals.total, 1800 + baseConfig.codFee);
  });

  it("computes bundle savings accurately versus individual items", () => {
    const kit = baseConfig.bundles[0];
    const slotPrices = kit.slots.map((s) => s.fallbackPrice);
    const summary = computeBundlePricing(slotPrices, kit.bundlePrice);

    // 649 + 329 + 249 + 349 = 1576 separate vs 1199 bundle -> You save 377 INR
    assert.equal(summary.separateTotal, 1576);
    assert.equal(summary.bundlePrice, 1199);
    assert.equal(summary.savings, 377);
    assert.ok(summary.savingsPercent > 0);
  });
});

describe("Announcements — DB Filtering & Visibility", () => {
  const nowMs = new Date("2026-06-15T12:00:00Z").getTime();

  it("returns empty array when DB has no announcements", () => {
    assert.deepEqual(filterActiveAnnouncements([], nowMs), []);
  });

  it("shows only active, non-expired, scheduled announcements ordered by sort order", () => {
    const rows = [
      {
        id: "active-2",
        text_hi: "जन्माष्टमी विशेष संग्रह",
        text_en: "Janmashtami Special Collection",
        is_active: true,
        display_order: 2,
        starts_at: "2026-06-01T00:00:00Z",
        ends_at: "2026-06-30T23:59:59Z",
      },
      {
        id: "active-1",
        text_en: "New Poshak Arrivals",
        is_active: true,
        display_order: 1,
      },
      {
        id: "expired",
        text_en: "Old Festive Offer",
        is_active: true,
        display_order: 0,
        ends_at: "2026-05-30T23:59:59Z",
      },
      {
        id: "future",
        text_en: "Upcoming Diwali Drop",
        is_active: true,
        display_order: 3,
        starts_at: "2026-10-01T00:00:00Z",
      },
      {
        id: "inactive",
        text_en: "Hidden Draft",
        is_active: false,
        display_order: 4,
      },
      {
        id: "soft-deleted",
        text_en: "Deleted Notice",
        is_active: true,
        display_order: 5,
        deleted_at: "2026-06-10T00:00:00Z",
      },
    ];

    const visible = filterActiveAnnouncements(rows, nowMs);
    assert.deepEqual(
      visible.map((v) => v.id),
      ["active-1", "active-2"]
    );
  });
});
