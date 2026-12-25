import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import offersJson from "../config/offers.json";
import { getOffersConfig } from "../lib/offers/config";
import { getDbOffersConfig, getServerOffersConfig } from "../lib/offers/config.server";
import { getCouponChips, validateOfferCoupon } from "../lib/offers/engine";
import { SEED_COUPONS, validateCoupon } from "../lib/data/coupons";
import {
  createLocalCoupon,
  deleteLocalCoupon,
  getLocalCouponsPath,
  readLocalCoupons,
  toggleLocalCouponActive,
  writeLocalCoupons,
} from "../lib/data/local-coupons";
import { calculateCartTotals, getDemoCartStore, getUserCart } from "../lib/data/cart";
import { createCouponAction } from "../app/(admin)/admin/coupons/actions";
import { createCodOrderService, createRazorpayOrderService } from "../lib/services/payment-service";
import { getLocalStoreData, saveLocalStoreData, type Product } from "../lib/store";

describe("Admin-to-Checkout Promo Code Synchronization", () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalSupabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const couponsFilePath = getLocalCouponsPath();
  const storeFilePath = path.join(process.cwd(), "data", "ecomm_store.json");
  let hadExistingCouponsFile = false;
  let existingCouponsBackup = "";
  let hadExistingStoreFile = false;
  let existingStoreBackup = "";

  before(() => {
    hadExistingCouponsFile = fs.existsSync(couponsFilePath);
    if (hadExistingCouponsFile) {
      existingCouponsBackup = fs.readFileSync(couponsFilePath, "utf8");
    }
    hadExistingStoreFile = fs.existsSync(storeFilePath);
    if (hadExistingStoreFile) {
      existingStoreBackup = fs.readFileSync(storeFilePath, "utf8");
    }

    // Exercise local Admin Panel <-> Checkout persistence deterministically
    process.env.NEXT_PUBLIC_SUPABASE_URL = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
    if (fs.existsSync(couponsFilePath)) {
      fs.unlinkSync(couponsFilePath);
    }
  });

  after(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalSupabaseKey;
    if (hadExistingCouponsFile) {
      fs.writeFileSync(couponsFilePath, existingCouponsBackup, "utf8");
    } else if (fs.existsSync(couponsFilePath)) {
      fs.unlinkSync(couponsFilePath);
    }
    if (hadExistingStoreFile) {
      fs.writeFileSync(storeFilePath, existingStoreBackup, "utf8");
    }
    getDemoCartStore().clear();
  });

  it("1. Contains zero hardcoded promo codes in offers.json, seed coupons, or server config", async () => {
    assert.equal(Array.isArray(offersJson.coupons) && offersJson.coupons.length, 0);
    assert.equal(SEED_COUPONS.length, 0);
    assert.equal(getOffersConfig().coupons.length, 0);
    assert.equal(getServerOffersConfig().coupons.length, 0);

    const dbConfig = await getDbOffersConfig();
    assert.equal(dbConfig.coupons.length, 0);
    assert.equal(getCouponChips(2500, dbConfig).length, 0);
  });

  it("2. Rejects manually submitted legacy hardcoded codes when Admin has 0 promo codes", async () => {
    const dbConfig = await getDbOffersConfig();
    for (const legacyCode of ["KANHA5", "KANHA10", "FESTIVAL20", "KANHA20", "INVALID99"]) {
      const evalRes = validateOfferCoupon(legacyCode, 5000, dbConfig);
      assert.equal(evalRes.valid, false, `${legacyCode} must be rejected`);
      assert.equal(evalRes.reason, "invalid");
      assert.equal(evalRes.discount, 0);

      const helperRes = validateCoupon(legacyCode, 5000, dbConfig);
      assert.equal(helperRes.valid, false);
      assert.equal(helperRes.discount, 0);
    }

    // Unauthenticated callers to Admin coupon server action are rejected
    const unauthCreate = await createCouponAction({
      code: "UNAUTH10",
      discount_type: "percent",
      discount_value: 10,
    });
    assert.equal(unauthCreate.success, undefined);
    assert.match(unauthCreate.error || "", /unauthorized|forbidden|authentication/i);
  });

  it("3. Syncs Admin-created promo codes to Checkout offers & enforces caps, minimums, expiry, and deactivation", async () => {
    // A. Create a percentage promo code with min order & max cap
    const createPct = createLocalCoupon({
      code: "BHAKTI15",
      description: "15% off above ₹1,000 (max ₹300)",
      discount_type: "percent",
      discount_value: 15,
      min_order_amount: 1000,
      max_discount: 300,
      is_active: true,
    });
    assert.equal(createPct.success, true);
    assert.ok(createPct.coupon);

    // B. Create a fixed flat-rupee promo code
    const createFixed = createLocalCoupon({
      code: "FLAT250",
      description: "Flat ₹250 off above ₹1,200",
      discount_type: "fixed",
      discount_value: 250,
      min_order_amount: 1200,
      is_active: true,
    });
    assert.equal(createFixed.success, true);
    assert.ok(createFixed.coupon);

    // C. Checkout offers loader reflects ONLY Admin-created active codes
    let dbConfig = await getDbOffersConfig();
    assert.deepEqual(
      dbConfig.coupons.map((c) => c.code).sort(),
      ["BHAKTI15", "FLAT250"]
    );

    // D. Minimum order enforcement
    const belowMin = validateOfferCoupon("BHAKTI15", 800, dbConfig);
    assert.equal(belowMin.valid, false);
    assert.equal(belowMin.reason, "below_min");

    // E. Percentage calculation + max discount cap enforcement (15% of 4000 = 600 -> capped at 300)
    const cappedEval = validateOfferCoupon("BHAKTI15", 4000, dbConfig);
    assert.equal(cappedEval.valid, true);
    assert.equal(cappedEval.discount, 300);

    // F. Fixed discount calculation + CartSummary mapping accuracy
    const fixedTotals = calculateCartTotals(
      [
        {
          id: "it-1",
          user_id: "usr-test",
          product_id: "prod-1",
          variant_id: null,
          quantity: 1,
          added_at: new Date().toISOString(),
          unit_price: 1500,
          subtotal: 1500,
          available_stock: 10,
          is_out_of_stock: false,
          exceeds_stock: false,
          product: {
            id: "prod-1",
            name: "Brass Murti",
            slug: "brass-murti",
            base_price: 1500,
            compare_at_price: null,
            stock_quantity: 10,
            is_active: true,
            primary_image: null,
          },
          variant: null,
        },
      ],
      "FLAT250",
      { config: dbConfig }
    );
    assert.equal(fixedTotals.coupon_discount, 250);
    assert.equal(fixedTotals.applied_coupon?.code, "FLAT250");
    assert.equal(fixedTotals.applied_coupon?.discount_type, "fixed");
    assert.equal(fixedTotals.applied_coupon?.discount_value, 250);

    // G. Deactivating removes from Checkout offers and blocks application
    const toggleRes = toggleLocalCouponActive(createPct.coupon!.id, false);
    assert.equal(toggleRes.success, true);

    dbConfig = await getDbOffersConfig();
    assert.deepEqual(
      dbConfig.coupons.map((c) => c.code),
      ["FLAT250"]
    );
    assert.equal(validateOfferCoupon("BHAKTI15", 2000, dbConfig).valid, false);

    // H. Deleting removes completely
    const delRes = deleteLocalCoupon(createFixed.coupon!.id);
    assert.equal(delRes.success, true);

    dbConfig = await getDbOffersConfig();
    assert.equal(dbConfig.coupons.length, 0);
  });

  it("4. Rejects expired and usage-limit-exhausted promo codes in both UI chips and backend validation", async () => {
    const expiredRes = createLocalCoupon({
      code: "OLD50",
      discount_type: "percent",
      discount_value: 50,
      min_order_amount: 0,
      expires_at: "2020-01-01T00:00:00.000Z",
      is_active: true,
    });
    assert.equal(expiredRes.success, true);

    const limitRes = createLocalCoupon({
      code: "ONCE10",
      discount_type: "percent",
      discount_value: 10,
      min_order_amount: 0,
      usage_limit: 1,
      is_active: true,
    });
    assert.equal(limitRes.success, true);

    // Simulate 1/1 redemptions used
    const localRows = readLocalCoupons();
    const target = localRows.find((r) => r.code === "ONCE10");
    assert.ok(target);
    target.used_count = 1;
    writeLocalCoupons(localRows);

    const dbConfig = await getDbOffersConfig();
    assert.equal(getCouponChips(2000, dbConfig).length, 0);
    assert.equal(validateOfferCoupon("OLD50", 2000, dbConfig).valid, false);
    assert.equal(validateOfferCoupon("ONCE10", 2000, dbConfig).valid, false);
  });

  it("5. Backend checkout APIs show empty eligible offers and reject fabricated/hardcoded promo codes", async () => {
    writeLocalCoupons([]);

    const store = getLocalStoreData();
    const existingActive = store.products.find(
      (p) => p.is_active && Number(p.stock_quantity ?? 0) > 0
    );
    const activeProd: Product = existingActive ?? {
      id: "prod-promo-test-1",
      name: "Test Laddu Gopal Poshak",
      slug: "test-laddu-gopal-poshak",
      category_id: store.categories[0]?.id || "cat-poshak",
      base_price: 1500,
      compare_at_price: null,
      stock_quantity: 10,
      is_active: true,
      is_featured_top_seller: false,
      top_seller_display_order: null,
      sold_count: 0,
      avg_rating: 5,
      review_count: 0,
      description: "Test fixture",
      brand: "Kanhaiya Collection",
      sku: "TEST-001",
      image_url: "",
      images: [],
      variants: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (!existingActive) {
      saveLocalStoreData({
        ...store,
        products: [activeProd, ...store.products],
      });
    }

    const demoUserId = "demo-user-id";
    getDemoCartStore().set(demoUserId, [
      {
        id: "cart-test-1",
        user_id: demoUserId,
        product_id: activeProd.id,
        variant_id: null,
        quantity: 1,
        added_at: new Date().toISOString(),
      },
    ]);

    const cartSummary = await getUserCart(demoUserId);
    assert.equal(cartSummary.eligible_coupons.length, 0);
    assert.equal(cartSummary.coupon_discount, 0);
    assert.equal(cartSummary.applied_coupon, undefined);

    const actor = {
      userId: demoUserId,
      email: "customer@example.com",
      role: "user",
      isAdmin: false,
      authSource: "local" as const,
      isDemoActor: true,
    };

    const validAddress = {
      full_name: "Test Devotee",
      phone: "9876543210",
      address_line1: "12 Temple Road",
      city: "Mathura",
      state: "Uttar Pradesh",
      postal_code: "281121",
      country: "India",
    };

    const rzpRejectKanha5 = await createRazorpayOrderService(actor, {
      shippingAddress: validAddress,
      couponCode: "KANHA5",
    });
    assert.equal(rzpRejectKanha5.ok, false);
    assert.equal(rzpRejectKanha5.status, 400);
    assert.match(rzpRejectKanha5.error || "", /invalid/i);

    const rzpRejectFestival = await createRazorpayOrderService(actor, {
      shippingAddress: validAddress,
      couponCode: "FESTIVAL20",
    });
    assert.equal(rzpRejectFestival.ok, false);
    assert.equal(rzpRejectFestival.status, 400);
    assert.match(rzpRejectFestival.error || "", /invalid/i);

    const codReject = await createCodOrderService(actor, {
      shippingAddress: validAddress,
      couponCode: "KANHA5",
    });
    assert.equal(codReject.ok, false);
  });
});
