import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import crypto from "crypto";
import { getLocalSession } from "@/lib/auth/local-auth";
import { getProductById } from "@/lib/store";
import { getDbOffersConfig, getServerOffersConfig } from "@/lib/offers/config.server";
import {
  isCustomCartNote,
  isCustomizationVariantName,
} from "@/lib/catalog/poshak-sizes";
import {
  computeOrderTotals,
  type CouponChipStatus,
  type OffersConfig,
  type PaymentMethodOption,
} from "@/lib/offers/engine";

export const GUEST_CART_COOKIE = "kc_guest_cart";
export const GUEST_ID_COOKIE = "guest_cart_id";
export const APPLIED_BUNDLES_COOKIE = "kc_applied_bundles";

export interface AppliedBundleCookieEntry {
  bundleId: string;
  bundleName: string;
  selectedSize: string;
  productIds: string[];
  savings: number;
}

export interface GuestCartCookieItem {
  productId: string;
  variantId: string | null;
  quantity: number;
  addedAt: string;
}

/**
 * Resolves the active user ID for cart operations across Supabase auth,
 * local development auth, or persistent guest cookie session.
 */
export async function getCartUserId(): Promise<string> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const isConfigured =
    Boolean(supabaseUrl) &&
    supabaseUrl !== "https://placeholder-project.supabase.co" &&
    supabaseUrl?.startsWith("http");

  if (isConfigured) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.id) return user.id;
    } catch {
      // Continue
    }
  }

  // Check local development auth session
  try {
    const session = await getLocalSession();
    if (session?.id) return session.id;
  } catch {
    // Continue
  }

  // Check guest cart cookie
  try {
    const cookieStore = await cookies();
    const guestCookie = cookieStore.get(GUEST_ID_COOKIE)?.value;
    if (guestCookie && guestCookie !== "demo-user-id") return guestCookie;
  } catch {
    // Continue
  }

  return "guest_default";
}

export async function readGuestCartCookie(): Promise<GuestCartCookieItem[]> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(GUEST_CART_COOKIE)?.value;
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const items: GuestCartCookieItem[] = [];
    for (const entry of parsed.slice(0, 40)) {
      const productId = typeof entry?.p === "string" ? entry.p.trim() : "";
      const quantity = Number(entry?.q);
      if (!productId || !Number.isFinite(quantity) || quantity <= 0) continue;

      items.push({
        productId,
        variantId: typeof entry?.v === "string" && entry.v.trim() ? entry.v.trim() : null,
        quantity: Math.floor(quantity),
        addedAt: typeof entry?.a === "string" ? entry.a : new Date().toISOString(),
      });
    }
    return items;
  } catch {
    return [];
  }
}

export async function writeGuestCartCookie(
  items: GuestCartCookieItem[]
): Promise<void> {
  try {
    const cookieStore = await cookies();
    if (!items || items.length === 0) {
      cookieStore.delete(GUEST_CART_COOKIE);
      return;
    }

    const compact = items.slice(0, 40).map((it) => ({
      p: it.productId,
      v: it.variantId || null,
      q: Math.max(1, Math.floor(it.quantity)),
      a: it.addedAt || new Date().toISOString(),
    }));

    cookieStore.set(GUEST_CART_COOKIE, JSON.stringify(compact), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });
  } catch {
    // Ignore outside request mutation context
  }
}

export async function clearGuestCartCookies(): Promise<void> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(GUEST_CART_COOKIE);
    cookieStore.delete(APPLIED_BUNDLES_COOKIE);
  } catch {
    // Ignore outside cookie mutation context
  }
}

export async function readAppliedBundlesCookie(): Promise<AppliedBundleCookieEntry[]> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(APPLIED_BUNDLES_COOKIE)?.value;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (b): b is AppliedBundleCookieEntry =>
          Boolean(b && typeof b.bundleId === "string" && Array.isArray(b.productIds))
      )
      .slice(0, 10);
  } catch {
    return [];
  }
}

export async function writeAppliedBundlesCookie(
  bundles: AppliedBundleCookieEntry[]
): Promise<void> {
  try {
    const cookieStore = await cookies();
    if (!bundles || bundles.length === 0) {
      cookieStore.delete(APPLIED_BUNDLES_COOKIE);
      return;
    }
    cookieStore.set(APPLIED_BUNDLES_COOKIE, JSON.stringify(bundles.slice(0, 10)), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 14,
    });
  } catch {
    // Non-fatal outside cookie mutation context
  }
}

const CUSTOM_SIZE_NOTES_COOKIE = "kc_cart_custom_notes";

export async function readCartCustomNotesCookie(): Promise<Record<string, string>> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(CUSTOM_SIZE_NOTES_COOKIE)?.value;
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

export async function writeCartCustomNoteCookie(
  productId: string,
  variantId: string | null,
  note?: string | null
): Promise<void> {
  const trimmed = (note || "").trim().slice(0, 160);
  if (!trimmed) return;
  try {
    const cookieStore = await cookies();
    const current = await readCartCustomNotesCookie();
    const key = `${productId}__${variantId || "base"}`;
    current[key] = trimmed;
    cookieStore.set(CUSTOM_SIZE_NOTES_COOKIE, JSON.stringify(current), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    });
  } catch {
    // Non-fatal outside cookie mutation context
  }
}

export function createGuestCartSessionId(): string {
  return `guest_${crypto.randomUUID()}`;
}

export interface CartProductSnapshot {
  id: string;
  name: string;
  slug: string;
  base_price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  is_active: boolean;
  primary_image: string | null;
}

export interface CartVariantSnapshot {
  id: string;
  variant_name: string;
  price: number | null;
  compare_at_price: number | null;
  stock_quantity: number;
  is_active: boolean;
}

export function resolveCartItemPricingAndStock(params: {
  productPrice?: number | null;
  productStock?: number | null;
  variant?: {
    variant_name?: string | null;
    price?: number | null;
    stock_quantity?: number | null;
  } | null;
  fallbackVariantPrice?: number | null;
  customSizeNote?: string | null;
}): {
  unitPrice: number;
  availableStock: number;
  isOutOfStock: boolean;
  isCustomizationItem: boolean;
} {
  const isCustomizationItem =
    isCustomizationVariantName(params.variant?.variant_name) ||
    isCustomCartNote(params.customSizeNote);

  if (isCustomizationItem) {
    const vPrice = Number(params.variant?.price ?? 0);
    const pPrice = Number(params.productPrice ?? 0);
    const fPrice = Number(params.fallbackVariantPrice ?? 0);
    const unitPrice =
      Number.isFinite(vPrice) && vPrice > 0
        ? vPrice
        : Number.isFinite(pPrice) && pPrice > 0
        ? pPrice
        : Number.isFinite(fPrice) && fPrice > 0
        ? fPrice
        : 0;
    const rawStock =
      params.variant &&
      params.variant.stock_quantity !== undefined &&
      params.variant.stock_quantity !== null
        ? Number(params.variant.stock_quantity)
        : Number(params.productStock ?? 0);
    const safeStock = Number.isFinite(rawStock) ? Math.max(0, rawStock) : 0;
    const availableStock = Math.max(safeStock, 10);

    return {
      unitPrice,
      availableStock,
      isOutOfStock: unitPrice <= 0,
      isCustomizationItem: true,
    };
  }

  const rawUnitPrice =
    params.variant &&
    params.variant.price !== null &&
    params.variant.price !== undefined
      ? Number(params.variant.price)
      : Number(params.productPrice ?? 0);
  const unitPrice = Number.isFinite(rawUnitPrice) ? Math.max(0, rawUnitPrice) : 0;
  const rawAvailableStock =
    params.variant &&
    params.variant.stock_quantity !== undefined &&
    params.variant.stock_quantity !== null
      ? Number(params.variant.stock_quantity)
      : Number(params.productStock ?? 0);
  const availableStock = Number.isFinite(rawAvailableStock)
    ? Math.max(0, rawAvailableStock)
    : 0;

  return {
    unitPrice,
    availableStock,
    isOutOfStock: availableStock <= 0 || unitPrice <= 0,
    isCustomizationItem: false,
  };
}

export interface AddToCartInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
  customSizeNote?: string | null;
}

export interface UpdateQuantityInput {
  cartItemId: string; // productId or userId_productId
  quantity: number;
}

export interface CartItemWithDetails {
  id: string;
  user_id: string;
  product_id: string;
  variant_id: string | null;
  quantity: number;
  added_at: string;
  custom_size_note?: string | null;
  product: CartProductSnapshot;
  variant: CartVariantSnapshot | null;
  unit_price: number;
  subtotal: number;
  available_stock: number;
  is_out_of_stock: boolean;
  exceeds_stock: boolean;
}

export interface CartAppliedCoupon {
  code: string;
  discount: number;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  description: string | null;
}

export interface CartSummary {
  items: CartItemWithDetails[];
  item_count: number;
  distinct_count: number;
  subtotal: number;
  shipping_fee: number;
  discount: number;
  coupon_discount: number;
  bundle_discount: number;
  applied_bundles: AppliedBundleCookieEntry[];
  prepaid_discount: number;
  prepaid_preview_discount: number;
  prepaid_extra_percent: number;
  free_gift_name: string | null;
  free_gift_headline: string;
  cod_fee: number;
  configured_cod_fee: number;
  payment_method?: PaymentMethodOption;
  tax: number;
  total: number;
  applied_coupon?: CartAppliedCoupon;
  eligible_coupons: CouponChipStatus[];
  has_out_of_stock: boolean;
  has_stock_exceeded: boolean;
  free_delivery_enabled: boolean;
  free_shipping_threshold: number | null;
  amount_for_free_shipping: number;
  free_delivery_progress: number;
  free_delivery_qualified: boolean;
}

// In-memory mirror for local/offline fallback
export interface DemoCartRow {
  id: string;
  user_id: string;
  product_id: string;
  variant_id: string | null;
  quantity: number;
  added_at: string;
}

const demoCartStore = new Map<string, DemoCartRow[]>();

export const STANDARD_SHIPPING_FEE = getServerOffersConfig().standardShippingFee;

/**
 * Pure merge helper: combines existing cart items and guest items without duplicates,
 * combining quantities cleanly per (productId, variantId).
 */
export function mergeCartItemsPure(
  existingItems: Array<{
    productId: string;
    variantId?: string | null;
    quantity: number;
    addedAt?: string;
  }>,
  guestItems: Array<{
    productId: string;
    variantId?: string | null;
    quantity: number;
    addedAt?: string;
  }>
): GuestCartCookieItem[] {
  const mergedMap = new Map<string, GuestCartCookieItem>();

  for (const item of [...existingItems, ...guestItems]) {
    if (!item?.productId || !Number.isFinite(item.quantity) || item.quantity <= 0) {
      continue;
    }
    const normVariant = item.variantId || null;
    const key = `${item.productId}::${normVariant || ""}`;
    const prev = mergedMap.get(key);
    if (prev) {
      prev.quantity += Math.floor(item.quantity);
    } else {
      mergedMap.set(key, {
        productId: item.productId,
        variantId: normVariant,
        quantity: Math.floor(item.quantity),
        addedAt: item.addedAt || new Date().toISOString(),
      });
    }
  }

  return Array.from(mergedMap.values());
}

/**
 * Merges guest cart items (from persistent kc_guest_cart cookie or in-memory mirror)
 * into the authenticated user's cart on login / OAuth callback without overwriting either cart.
 */
export async function mergeGuestCartToAuthenticatedUser(
  userId: string,
  supabaseClient?: any
): Promise<number> {
  if (!userId || userId.startsWith("guest_") || userId === "demo-user-id") {
    return 0;
  }

  let guestIdFromCookie: string | null = null;
  try {
    const cookieStore = await cookies();
    guestIdFromCookie = cookieStore.get(GUEST_ID_COOKIE)?.value || null;
  } catch {
    guestIdFromCookie = null;
  }

  const cookieItems = await readGuestCartCookie();
  const memoryItems = [
    ...(guestIdFromCookie ? demoCartStore.get(guestIdFromCookie) || [] : []),
    ...(demoCartStore.get("guest_default") || []),
    ...(demoCartStore.get("demo-user-id") || []),
  ].map((row) => ({
    productId: row.product_id,
    variantId: row.variant_id || null,
    quantity: row.quantity,
    addedAt: row.added_at,
  }));

  // Use cookie items when present (durable across workers), otherwise memory fallback
  const sourceGuestItems =
    cookieItems.length > 0
      ? mergeCartItemsPure([], cookieItems)
      : mergeCartItemsPure([], memoryItems);

  if (sourceGuestItems.length === 0) {
    return 0;
  }

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    const existingRows = demoCartStore.get(userId) || [];
    const merged = mergeCartItemsPure(
      existingRows.map((r) => ({
        productId: r.product_id,
        variantId: r.variant_id,
        quantity: r.quantity,
        addedAt: r.added_at,
      })),
      sourceGuestItems
    );

    demoCartStore.set(
      userId,
      merged.map((m) => ({
        id: `${userId}_${m.productId}`,
        user_id: userId,
        product_id: m.productId,
        variant_id: m.variantId,
        quantity: m.quantity,
        added_at: m.addedAt,
      }))
    );

    if (guestIdFromCookie) demoCartStore.delete(guestIdFromCookie);
    demoCartStore.delete("guest_default");
    demoCartStore.delete("demo-user-id");
    await clearGuestCartCookies();
    return sourceGuestItems.length;
  }

  try {
    const supabase = supabaseClient || (await createClient());

    // Aggregate guest quantities per product_id (cart_items PK is (user_id, product_id))
    const guestByProduct = new Map<string, number>();
    for (const item of sourceGuestItems) {
      guestByProduct.set(
        item.productId,
        (guestByProduct.get(item.productId) || 0) + item.quantity
      );
    }
    const productIds = Array.from(guestByProduct.keys());

    const [{ data: existingCart }, { data: products }] = await Promise.all([
      supabase
        .from("cart_items")
        .select("product_id, quantity")
        .eq("user_id", userId)
        .in("product_id", productIds),
      supabase
        .from("products")
        .select("id, stock, is_active")
        .in("id", productIds),
    ]);

    const existingQtyMap = new Map<string, number>();
    for (const row of (existingCart || []) as Array<{ product_id: string; quantity: number }>) {
      existingQtyMap.set(row.product_id, Number(row.quantity || 0));
    }

    const stockMap = new Map<string, number>();
    for (const prod of (products || []) as Array<{
      id: string;
      stock: number;
      is_active: boolean;
    }>) {
      if (prod.is_active) {
        stockMap.set(prod.id, Math.max(0, Number(prod.stock || 0)));
      }
    }

    const nowIso = new Date().toISOString();
    const upsertRows: Array<{
      user_id: string;
      product_id: string;
      quantity: number;
      added_at: string;
    }> = [];

    for (const [productId, guestQty] of guestByProduct.entries()) {
      const availableStock = stockMap.get(productId);
      if (availableStock === undefined || availableStock <= 0) continue;

      const existingQty = existingQtyMap.get(productId) || 0;
      const combinedQty = Math.min(existingQty + guestQty, availableStock);
      if (combinedQty > 0) {
        upsertRows.push({
          user_id: userId,
          product_id: productId,
          quantity: combinedQty,
          added_at: nowIso,
        });
      }
    }

    if (upsertRows.length > 0) {
      const { error: upsertErr } = await supabase
        .from("cart_items")
        .upsert(upsertRows, { onConflict: "user_id,product_id" });

      if (upsertErr) {
        // Keep guest cookie intact on DB failure so items are never lost
        return 0;
      }
    }

    if (guestIdFromCookie) demoCartStore.delete(guestIdFromCookie);
    demoCartStore.delete("guest_default");
    demoCartStore.delete("demo-user-id");
    await clearGuestCartCookies();
    return upsertRows.length;
  } catch {
    return 0;
  }
}

/**
 * Calculates authoritative cart totals including subtotal, bundle discount,
 * coupon discount, shipping, prepaid/COD incentives, and final payable amount in INR.
 */
export function calculateCartTotals(
  items: CartItemWithDetails[],
  couponCode?: string | null,
  options?: {
    bundleDiscount?: number;
    appliedBundles?: AppliedBundleCookieEntry[];
    paymentMethod?: PaymentMethodOption;
    config?: OffersConfig;
  }
): Pick<
  CartSummary,
  | "subtotal"
  | "shipping_fee"
  | "discount"
  | "coupon_discount"
  | "bundle_discount"
  | "applied_bundles"
  | "prepaid_discount"
  | "prepaid_preview_discount"
  | "prepaid_extra_percent"
  | "free_gift_name"
  | "free_gift_headline"
  | "cod_fee"
  | "configured_cod_fee"
  | "payment_method"
  | "tax"
  | "total"
  | "applied_coupon"
  | "eligible_coupons"
  | "free_delivery_enabled"
  | "free_shipping_threshold"
  | "amount_for_free_shipping"
  | "free_delivery_progress"
  | "free_delivery_qualified"
> {
  const config = options?.config || getServerOffersConfig();
  const subtotal = items.reduce((acc, item) => acc + item.subtotal, 0);
  const appliedBundles = options?.appliedBundles || [];
  const bundleDiscount = Math.max(
    0,
    Math.round(
      options?.bundleDiscount ??
        appliedBundles.reduce((acc, b) => acc + Number(b.savings || 0), 0)
    )
  );

  // Calculate base breakdown (either with explicit paymentMethod or cart preview)
  const paymentMethod = options?.paymentMethod;
  const pricing = computeOrderTotals({
    subtotal,
    couponCode,
    bundleDiscount,
    paymentMethod: paymentMethod || "razorpay",
    hasItems: items.length > 0,
    config,
  });

  // When paymentMethod is omitted (e.g. /cart summary before choosing Razorpay vs COD),
  // expose prepaid savings as a preview while keeping CartSummary.total clean until checkout selection.
  const effectivePrepaidDiscount = paymentMethod === "razorpay" ? pricing.prepaidDiscount : 0;
  const effectiveCodFee = paymentMethod === "cod" ? pricing.codFee : 0;
  const effectiveTotal = paymentMethod
    ? pricing.total
    : Math.max(
        0,
        subtotal - bundleDiscount - pricing.couponDiscount + pricing.shippingFee
      );

  const appliedCoupon: CartAppliedCoupon | undefined = pricing.appliedCoupon
    ? {
        code: pricing.appliedCoupon.code,
        discount: pricing.couponDiscount,
        discount_type:
          pricing.appliedCoupon.discountType === "fixed" ? "fixed" : "percentage",
        discount_value:
          pricing.appliedCoupon.discountType === "fixed"
            ? Number(pricing.appliedCoupon.fixedAmount ?? 0)
            : pricing.appliedCoupon.percent,
        description: pricing.appliedCoupon.description || null,
      }
    : undefined;

  return {
    subtotal,
    shipping_fee: pricing.shippingFee,
    discount: pricing.couponDiscount,
    coupon_discount: pricing.couponDiscount,
    bundle_discount: pricing.bundleDiscount,
    applied_bundles: appliedBundles,
    prepaid_discount: effectivePrepaidDiscount,
    prepaid_preview_discount: pricing.prepaidDiscount,
    prepaid_extra_percent: config.prepaid.enabled ? config.prepaid.extraPercent : 0,
    free_gift_name:
      config.prepaid.enabled && config.prepaid.freeGiftName
        ? config.prepaid.freeGiftName
        : null,
    free_gift_headline:
      config.prepaid.headline || "Pay online and get a free gift",
    cod_fee: effectiveCodFee,
    configured_cod_fee: config.codFee,
    payment_method: paymentMethod,
    tax: 0,
    total: effectiveTotal,
    applied_coupon: appliedCoupon,
    eligible_coupons: pricing.eligibleCoupons,
    free_delivery_enabled: pricing.freeDelivery.enabled,
    free_shipping_threshold: pricing.freeDelivery.threshold,
    amount_for_free_shipping: pricing.freeDelivery.amountRemaining,
    free_delivery_progress: pricing.freeDelivery.progressPercent,
    free_delivery_qualified: pricing.freeDelivery.qualified,
  };
}

function verifyActiveBundlesForItems(
  cookieBundles: AppliedBundleCookieEntry[],
  detailedItems: CartItemWithDetails[]
): { verifiedBundles: AppliedBundleCookieEntry[]; bundleDiscount: number } {
  if (!cookieBundles || cookieBundles.length === 0 || detailedItems.length === 0) {
    return { verifiedBundles: [], bundleDiscount: 0 };
  }
  const cartProductIds = new Set(detailedItems.map((it) => it.product_id));
  const verified: AppliedBundleCookieEntry[] = [];
  const config = getServerOffersConfig();

  for (const entry of cookieBundles) {
    const bundleDef = config.bundles.find((b) => b.id === entry.bundleId && b.active !== false);
    if (!bundleDef) continue;
    const allPresent =
      entry.productIds.length > 0 &&
      entry.productIds.every((pid) => cartProductIds.has(pid));
    if (!allPresent) continue;

    const kitSeparateSum = entry.productIds.reduce((sum, pid) => {
      const item = detailedItems.find((it) => it.product_id === pid);
      return sum + (item ? item.unit_price : 0);
    }, 0);
    const verifiedSavings = Math.max(0, Math.round(kitSeparateSum - bundleDef.bundlePrice));
    verified.push({
      ...entry,
      savings: verifiedSavings > 0 ? verifiedSavings : Math.max(0, Math.round(entry.savings || 0)),
    });
  }

  return {
    verifiedBundles: verified,
    bundleDiscount: verified.reduce((acc, b) => acc + b.savings, 0),
  };
}

/**
 * Reads user's active cart with live pricing and stock validation from the database or durable guest cookie.
 */
export async function getUserCart(
  userId: string,
  couponCodeOverride?: string | null,
  paymentMethod?: PaymentMethodOption
): Promise<CartSummary> {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  let activeCouponCode: string | null = null;
  if (couponCodeOverride !== undefined) {
    activeCouponCode = couponCodeOverride;
  } else {
    try {
      const cookieStore = await cookies();
      activeCouponCode = cookieStore.get("applied_coupon_code")?.value || null;
    } catch {
      activeCouponCode = null;
    }
  }

  const isGuestUser =
    userId.startsWith("guest_") || userId === "demo-user-id";

  // Guest / local fallback (durable HTTP cookie backed + memory mirror)
  if (!isConfigured || isGuestUser) {
    const [dbOffersConfig, bundleEntries, cookieItems, customNotes] = await Promise.all([
      getDbOffersConfig(),
      readAppliedBundlesCookie(),
      isGuestUser ? readGuestCartCookie() : Promise.resolve([]),
      readCartCustomNotesCookie(),
    ]);

    let rawItems: DemoCartRow[] = [];

    if (isGuestUser) {
      if (cookieItems.length > 0) {
        rawItems = cookieItems.map((it) => ({
          id: `${userId}_${it.productId}`,
          user_id: userId,
          product_id: it.productId,
          variant_id: it.variantId || null,
          quantity: it.quantity,
          added_at: it.addedAt,
        }));
      } else {
        rawItems = demoCartStore.get(userId) || [];
      }
    } else {
      rawItems = demoCartStore.get(userId) || [];
    }

    const detailedItems: CartItemWithDetails[] = [];

    for (const raw of rawItems) {
      const prod = await getProductById(raw.product_id);
      if (!prod) continue;

      let variantObj: any = null;
      if (raw.variant_id && Array.isArray((prod as any).variants)) {
        const matched = (prod as any).variants.find(
          (v: any) => String(v.id) === String(raw.variant_id)
        );
        if (matched) {
          variantObj = {
            id: String(matched.id),
            product_id: prod.id,
            variant_name: matched.variant_name || "Standard",
            sku: matched.sku || null,
            attributes: matched.attributes || {},
            price:
              matched.price !== null && matched.price !== undefined
                ? Number(matched.price)
                : null,
            compare_at_price:
              matched.compare_at_price !== null && matched.compare_at_price !== undefined
                ? Number(matched.compare_at_price)
                : null,
            stock_quantity: Number(matched.stock_quantity ?? 0),
            image_url: matched.image_url || null,
            is_active: matched.is_active !== false,
          };
        }
      }

      const customSizeNote =
        customNotes[`${raw.product_id}__${raw.variant_id || "base"}`] || null;
      const positiveProdVariants = Array.isArray((prod as any).variants)
        ? (prod as any).variants
            .filter((v: any) => v.is_active !== false && Number(v.price ?? 0) > 0)
            .map((v: any) => Number(v.price))
        : [];
      const fallbackVariantPrice =
        positiveProdVariants.length > 0 ? Math.min(...positiveProdVariants) : 0;

      const { unitPrice, availableStock, isOutOfStock } =
        resolveCartItemPricingAndStock({
          productPrice: (prod as any).base_price ?? (prod as any).price ?? 0,
          productStock: (prod as any).stock_quantity ?? (prod as any).stock ?? 0,
          variant: variantObj,
          fallbackVariantPrice,
          customSizeNote,
        });
      const primaryImg =
        variantObj?.image_url ||
        (prod as any).primary_image ||
        (prod.images && prod.images[0]?.image_url) ||
        null;

      const compositeId = raw.variant_id
        ? `${raw.user_id}_${raw.product_id}__${raw.variant_id}`
        : raw.id || `${raw.user_id}_${raw.product_id}`;

      detailedItems.push({
        id: compositeId,
        user_id: raw.user_id,
        product_id: raw.product_id,
        variant_id: raw.variant_id || null,
        quantity: raw.quantity,
        added_at: raw.added_at,
        custom_size_note: customSizeNote,
        product: {
          id: prod.id,
          name: prod.name,
          slug: prod.slug,
          base_price: unitPrice,
          compare_at_price: prod.compare_at_price || null,
          stock_quantity: availableStock,
          is_active: prod.is_active,
          primary_image: primaryImg,
        },
        variant: variantObj,
        unit_price: unitPrice,
        subtotal: unitPrice * raw.quantity,
        available_stock: availableStock,
        is_out_of_stock: isOutOfStock,
        exceeds_stock: raw.quantity > availableStock,
      });
    }

    const { verifiedBundles, bundleDiscount } = verifyActiveBundlesForItems(
      bundleEntries,
      detailedItems
    );

    const totals = calculateCartTotals(detailedItems, activeCouponCode, {
      bundleDiscount,
      appliedBundles: verifiedBundles,
      paymentMethod,
      config: dbOffersConfig,
    });
    const itemCount = detailedItems.reduce((acc, i) => acc + i.quantity, 0);

    return {
      items: detailedItems,
      item_count: itemCount,
      distinct_count: detailedItems.length,
      ...totals,
      has_out_of_stock: detailedItems.some((i) => i.is_out_of_stock),
      has_stock_exceeded: detailedItems.some((i) => i.exceeds_stock),
    };
  }

  const supabase = await createClient();

  // Query cart_items including variant_id and joined product_variants
  const [
    dbOffersConfig,
    bundleEntries,
    cartQueryRes,
  ] = await Promise.all([
    getDbOffersConfig(),
    readAppliedBundlesCookie(),
    (async () => {
      const withVariant = await supabase
        .from("cart_items")
        .select(`
          id,
          user_id,
          product_id,
          variant_id,
          quantity,
          added_at,
          products (
            id,
            name,
            slug,
            price,
            stock,
            is_active,
            product_images (
              url,
              is_primary,
              sort_order
            )
          ),
          product_variants (
            id,
            product_id,
            variant_name,
            sku,
            attributes,
            price,
            compare_at_price,
            stock_quantity,
            image_url,
            is_active
          )
        `)
        .eq("user_id", userId)
        .order("added_at", { ascending: false });

      if (!withVariant.error) return withVariant;

      return supabase
        .from("cart_items")
        .select(`
          user_id,
          product_id,
          quantity,
          added_at,
          products (
            id,
            name,
            slug,
            price,
            stock,
            is_active,
            product_images (
              url,
              is_primary,
              sort_order
            )
          )
        `)
        .eq("user_id", userId)
        .order("added_at", { ascending: false });
    })(),
  ]);

  const { data: cartRows, error: cartError } = cartQueryRes;

  if (cartError || !cartRows) {
    console.error("[getUserCart] Query error:", cartError?.message);
    const emptyTotals = calculateCartTotals([], null, {
      paymentMethod,
      config: dbOffersConfig,
    });
    return {
      items: [],
      item_count: 0,
      distinct_count: 0,
      ...emptyTotals,
      has_out_of_stock: false,
      has_stock_exceeded: false,
    };
  }

  const customNotes = await readCartCustomNotesCookie();
  const detailedItems: CartItemWithDetails[] = [];

  const needsFallbackPriceIds = Array.from(
    new Set(
      (cartRows as any[])
        .filter((row) => {
          const prod = row.products;
          if (!prod) return false;
          const rawVar = Array.isArray(row.product_variants)
            ? row.product_variants[0]
            : row.product_variants || null;
          const customNote =
            customNotes[`${row.product_id}__${row.variant_id || "base"}`] || null;
          const isCustom =
            isCustomizationVariantName(rawVar?.variant_name) ||
            isCustomCartNote(customNote);
          const vPrice = Number(rawVar?.price ?? 0);
          const pPrice = Number(prod.price ?? 0);
          return isCustom && vPrice <= 0 && pPrice <= 0;
        })
        .map((row) => String(row.product_id))
    )
  );

  const fallbackPriceByProductId = new Map<string, number>();
  if (needsFallbackPriceIds.length > 0) {
    const { data: fallbackVariants } = await supabase
      .from("product_variants")
      .select("product_id, price, is_active")
      .in("product_id", needsFallbackPriceIds)
      .gt("price", 0);
    for (const fv of fallbackVariants || []) {
      if (fv.is_active === false) continue;
      const pid = String(fv.product_id);
      const priceVal = Number(fv.price ?? 0);
      if (Number.isFinite(priceVal) && priceVal > 0) {
        const existing = fallbackPriceByProductId.get(pid);
        if (existing === undefined || priceVal < existing) {
          fallbackPriceByProductId.set(pid, priceVal);
        }
      }
    }
  }

  for (const row of cartRows as any[]) {
    const prod = row.products;
    if (!prod) continue;

    const rawVar = Array.isArray(row.product_variants)
      ? row.product_variants[0]
      : row.product_variants || null;
    const variantObj = rawVar
      ? {
          id: String(rawVar.id),
          product_id: prod.id,
          variant_name: rawVar.variant_name || "Standard",
          sku: rawVar.sku || null,
          attributes: rawVar.attributes || {},
          price:
            rawVar.price !== null && rawVar.price !== undefined
              ? Number(rawVar.price)
              : null,
          compare_at_price:
            rawVar.compare_at_price !== null && rawVar.compare_at_price !== undefined
              ? Number(rawVar.compare_at_price)
              : null,
          stock_quantity: Number(rawVar.stock_quantity ?? 0),
          image_url: rawVar.image_url || null,
          is_active: rawVar.is_active !== false,
        }
      : null;

    const customSizeNote =
      customNotes[`${row.product_id}__${row.variant_id || "base"}`] || null;
    const { unitPrice, availableStock, isOutOfStock } =
      resolveCartItemPricingAndStock({
        productPrice: prod.price ?? 0,
        productStock: prod.stock ?? 0,
        variant: variantObj,
        fallbackVariantPrice: fallbackPriceByProductId.get(String(row.product_id)) ?? 0,
        customSizeNote,
      });

    const images = (prod.product_images || []) as {
      url: string;
      is_primary?: boolean;
      sort_order?: number;
    }[];
    const primaryImg =
      variantObj?.image_url ||
      images.find((img) => img.is_primary)?.url ||
      images.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))[0]?.url ||
      null;

    const qty = Number(row.quantity);
    const itemId =
      row.id ||
      (row.variant_id
        ? `${row.user_id}_${row.product_id}__${row.variant_id}`
        : `${row.user_id}_${row.product_id}`);

    detailedItems.push({
      id: itemId,
      user_id: row.user_id,
      product_id: row.product_id,
      variant_id: row.variant_id || null,
      quantity: qty,
      added_at: row.added_at,
      custom_size_note: customSizeNote,
      product: {
        id: prod.id,
        name: prod.name,
        slug: prod.slug,
        base_price: unitPrice,
        compare_at_price: null,
        stock_quantity: availableStock,
        is_active: prod.is_active,
        primary_image: primaryImg,
      },
      variant: variantObj,
      unit_price: unitPrice,
      subtotal: unitPrice * qty,
      available_stock: availableStock,
      is_out_of_stock: isOutOfStock,
      exceeds_stock: qty > availableStock,
    });
  }

  const { verifiedBundles, bundleDiscount } = verifyActiveBundlesForItems(
    bundleEntries,
    detailedItems
  );

  const totals = calculateCartTotals(detailedItems, activeCouponCode, {
    bundleDiscount,
    appliedBundles: verifiedBundles,
    paymentMethod,
    config: dbOffersConfig,
  });
  const itemCount = detailedItems.reduce((acc, i) => acc + i.quantity, 0);

  return {
    items: detailedItems,
    item_count: itemCount,
    distinct_count: detailedItems.length,
    ...totals,
    has_out_of_stock: detailedItems.some((i) => i.is_out_of_stock),
    has_stock_exceeded: detailedItems.some((i) => i.exceeds_stock),
  };
}

/**
 * Returns total quantity count of items in user's cart for live header display
 */
export async function getUserCartCount(userId: string): Promise<number> {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const isGuestUser =
    userId.startsWith("guest_") || userId === "demo-user-id";

  if (!isConfigured || isGuestUser) {
    if (isGuestUser) {
      const cookieItems = await readGuestCartCookie();
      if (cookieItems.length > 0) {
        return cookieItems.reduce((acc, i) => acc + i.quantity, 0);
      }
    }
    const rawItems = demoCartStore.get(userId) || [];
    return rawItems.reduce((acc, i) => acc + i.quantity, 0);
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("cart_items")
      .select("quantity")
      .eq("user_id", userId);

    if (error || !data) return 0;
    return data.reduce((acc: number, row: any) => acc + Number(row.quantity), 0);
  } catch {
    return 0;
  }
}

// Helpers for demo mode fallback
export function getDemoCartStore() {
  return demoCartStore;
}
