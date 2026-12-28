import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CUSTOMIZATION_DISPLAY_LABEL,
  isCustomCartNote,
  isCustomizationVariantName,
} from "../lib/catalog/poshak-sizes";
import {
  getDemoCartStore,
  getUserCart,
  resolveCartItemPricingAndStock,
} from "../lib/data/cart";
import {
  addToCartAction,
  updateCartQuantityAction,
} from "../app/(public)/cart/actions";
import { getLocalStoreData, saveLocalStoreData, type Product } from "../lib/store";

describe("Customization Availability & Pricing", () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalSupabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const storeFilePath = path.join(process.cwd(), "data", "ecomm_store.json");
  let hadExistingStoreFile = false;
  let existingStoreBackup = "";

  before(() => {
    hadExistingStoreFile = fs.existsSync(storeFilePath);
    if (hadExistingStoreFile) {
      existingStoreBackup = fs.readFileSync(storeFilePath, "utf8");
    }
    process.env.NEXT_PUBLIC_SUPABASE_URL = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
    getDemoCartStore().clear();
  });

  after(() => {
    getDemoCartStore().clear();
    if (hadExistingStoreFile) {
      fs.writeFileSync(storeFilePath, existingStoreBackup, "utf8");
    }
    if (originalSupabaseUrl !== undefined) {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    } else {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    }
    if (originalSupabaseKey !== undefined) {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalSupabaseKey;
    } else {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    }
  });

  it("recognizes all customization variant names and custom cart notes cleanly", () => {
    assert.equal(CUSTOMIZATION_DISPLAY_LABEL, "Sizes can be Customized");
    assert.equal(isCustomizationVariantName("Sizes can be Customized"), true);
    assert.equal(isCustomizationVariantName("  sizes  can be   customized "), true);
    assert.equal(isCustomizationVariantName("Custom Size"), true);
    assert.equal(isCustomizationVariantName("custom"), true);
    assert.equal(isCustomizationVariantName("Size 2"), false);
    assert.equal(isCustomizationVariantName("Size 0 (Laddu Gopal)"), false);
    assert.equal(isCustomizationVariantName(null), false);

    assert.equal(isCustomCartNote("Custom Size: 8 inch"), true);
    assert.equal(isCustomCartNote("Sizes can be Customized: 6 inch"), true);
    assert.equal(isCustomCartNote("Colour: Red | Custom Size: 5 inch"), true);
    assert.equal(isCustomCartNote("Size: 2"), false);
    assert.equal(isCustomCartNote(null), false);
  });

  it("keeps customization available with positive fallback price while preserving regular out-of-stock sizes", () => {
    // Customization variant with 0 price and 0 stock falls back to product base price
    const customFromProductPrice = resolveCartItemPricingAndStock({
      productPrice: 120,
      productStock: 0,
      variant: {
        variant_name: "Sizes can be Customized",
        price: 0,
        stock_quantity: 0,
      },
    });
    assert.equal(customFromProductPrice.isCustomizationItem, true);
    assert.equal(customFromProductPrice.unitPrice, 120);
    assert.equal(customFromProductPrice.availableStock, 10);
    assert.equal(customFromProductPrice.isOutOfStock, false);

    // Customization variant when base product price is also 0 falls back to lowest variant price
    const customFromVariantFallback = resolveCartItemPricingAndStock({
      productPrice: 0,
      productStock: 0,
      variant: {
        variant_name: "Custom Size",
        price: 0,
        stock_quantity: 0,
      },
      fallbackVariantPrice: 249,
    });
    assert.equal(customFromVariantFallback.unitPrice, 249);
    assert.equal(customFromVariantFallback.availableStock, 10);
    assert.equal(customFromVariantFallback.isOutOfStock, false);

    // Explicit custom variant price overrides product price
    const customExplicitPrice = resolveCartItemPricingAndStock({
      productPrice: 120,
      productStock: 0,
      variant: {
        variant_name: "Sizes can be Customized",
        price: 499,
        stock_quantity: 0,
      },
    });
    assert.equal(customExplicitPrice.unitPrice, 499);
    assert.equal(customExplicitPrice.availableStock, 10);
    assert.equal(customExplicitPrice.isOutOfStock, false);

    // Base product with custom note when stock is 0 remains purchasable
    const customBaseProduct = resolveCartItemPricingAndStock({
      productPrice: 350,
      productStock: 0,
      variant: null,
      customSizeNote: "Custom Size: 10 inch",
    });
    assert.equal(customBaseProduct.isCustomizationItem, true);
    assert.equal(customBaseProduct.unitPrice, 350);
    assert.equal(customBaseProduct.availableStock, 10);
    assert.equal(customBaseProduct.isOutOfStock, false);

    // Regular size with 0 stock stays out of stock
    const regularOosSize = resolveCartItemPricingAndStock({
      productPrice: 120,
      productStock: 5,
      variant: {
        variant_name: "Size 2",
        price: 299,
        stock_quantity: 0,
      },
    });
    assert.equal(regularOosSize.isCustomizationItem, false);
    assert.equal(regularOosSize.availableStock, 0);
    assert.equal(regularOosSize.isOutOfStock, true);

    // Regular base product with 0 stock stays out of stock
    const regularBaseOos = resolveCartItemPricingAndStock({
      productPrice: 350,
      productStock: 0,
      variant: null,
      customSizeNote: null,
    });
    assert.equal(regularBaseOos.isCustomizationItem, false);
    assert.equal(regularBaseOos.availableStock, 0);
    assert.equal(regularBaseOos.isOutOfStock, true);
  });

  it("allows adding and updating customization items in cart while blocking unavailable regular sizes", async () => {
    const store = getLocalStoreData();
    const testProdId = "test-custom-poshak-1";
    const oosVariantId = "test-var-size-1-oos";
    const customVariantId = "test-var-custom-0";

    const testProduct: Product = {
      id: testProdId,
      name: "Test Kite Shape Poshak",
      slug: "test-kite-shape-poshak",
      description: "Test product",
      brand: null,
      base_price: 120,
      compare_at_price: null,
      stock_quantity: 0,
      sold_count: 0,
      sku: "TEST-KITE-01",
      category_id: store.categories[0]?.id || "cat-poshak",
      subcategory_id: null,
      sub_subcategory_id: null,
      is_featured_top_seller: false,
      is_active: true,
      image_url: "",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      images: [],
      variants: [
        {
          id: oosVariantId,
          product_id: testProdId,
          variant_name: "Size 1",
          sku: "TEST-KITE-S1",
          attributes: {},
          price: 199,
          compare_at_price: null,
          stock_quantity: 0,
          image_url: null,
          is_active: true,
        },
        {
          id: customVariantId,
          product_id: testProdId,
          variant_name: "Sizes can be Customized",
          sku: "TEST-KITE-CUST",
          attributes: {},
          price: 0,
          compare_at_price: null,
          stock_quantity: 0,
          image_url: null,
          is_active: true,
        },
      ],
    };

    saveLocalStoreData({
      ...store,
      products: [testProduct, ...store.products.filter((p) => p.id !== testProdId)],
    });

    // Regular out-of-stock variant still fails
    const regularFail = await addToCartAction({
      productId: testProdId,
      variantId: oosVariantId,
      quantity: 1,
    });
    assert.ok(regularFail.error);

    getDemoCartStore().clear();

    // Customization variant with 0 price and 0 stock succeeds using fallback price
    const customAdd = await addToCartAction({
      productId: testProdId,
      variantId: customVariantId,
      quantity: 1,
      customSizeNote: "Custom Size: 6 inch",
    });
    assert.equal(customAdd.error, undefined);
    assert.equal(customAdd.success, true);

    const activeUserId = Array.from(getDemoCartStore().keys())[0];
    assert.ok(activeUserId, "Expected cart session entry after addToCartAction");

    const cartBefore = await getUserCart(activeUserId);
    assert.equal(cartBefore.items.length, 1);
    assert.equal(cartBefore.has_out_of_stock, false);
    assert.equal(cartBefore.items[0].unit_price, 199);
    assert.equal(cartBefore.items[0].available_stock, 10);
    assert.equal(cartBefore.items[0].is_out_of_stock, false);
    assert.equal(cartBefore.subtotal, 199);

    // Move session into guest_default (the cookie-less fallback ID used by getCartUserId in unit tests)
    // and verify updateCartQuantityAction increments customization quantity cleanly.
    const storedRows = getDemoCartStore().get(activeUserId) || [];
    getDemoCartStore().set(
      "guest_default",
      storedRows.map((row) => ({
        ...row,
        id: `guest_default_${row.product_id}__${row.variant_id}`,
        user_id: "guest_default",
      }))
    );

    const qtyRes = await updateCartQuantityAction({
      cartItemId: `guest_default_${testProdId}__${customVariantId}`,
      quantity: 2,
    });
    assert.equal(qtyRes.error, undefined);
    assert.equal(qtyRes.success, true);

    const cartAfter = await getUserCart("guest_default");
    assert.equal(cartAfter.items[0].quantity, 2);
    assert.equal(cartAfter.subtotal, 398);
  });

  it("renders Sizes can be Customized without Out of Stock styling in product components", () => {
    const panelSrc = fs.readFileSync(
      path.join(process.cwd(), "components", "product", "product-purchase-panel.tsx"),
      "utf8"
    );
    const sheetSrc = fs.readFileSync(
      path.join(process.cwd(), "components", "product", "select-size-sheet.tsx"),
      "utf8"
    );

    assert.equal(panelSrc.includes("CUSTOMIZATION_DISPLAY_LABEL"), true);
    assert.equal(panelSrc.includes("isCustomizationVariantName"), true);
    assert.equal(panelSrc.includes("showCustomSizeOption = true"), true);
    assert.equal(sheetSrc.includes("CUSTOMIZATION_DISPLAY_LABEL"), true);
    assert.equal(sheetSrc.includes("isCustomizationVariantName"), true);
  });
});
