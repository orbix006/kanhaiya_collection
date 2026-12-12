import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import crypto from "crypto";
import { getLocalSession } from "@/lib/auth/local-auth";
import { getProductById } from "@/lib/store";

export const GUEST_CART_COOKIE = "kc_guest_cart";
export const GUEST_ID_COOKIE = "guest_cart_id";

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
  } catch {
    // Ignore outside cookie mutation context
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

export interface AddToCartInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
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
  tax: number;
  total: number;
  applied_coupon?: CartAppliedCoupon;
  has_out_of_stock: boolean;
  has_stock_exceeded: boolean;
  free_shipping_threshold: number;
  amount_for_free_shipping: number;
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

export const FREE_SHIPPING_THRESHOLD = 999;
export const STANDARD_SHIPPING_FEE = 99;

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
 * Calculates cart totals including subtotal, coupon discount, shipping, tax, and final payable amount.
 */
export function calculateCartTotals(
  items: CartItemWithDetails[],
  couponCode?: string | null
): Pick<
  CartSummary,
  | "subtotal"
  | "shipping_fee"
  | "discount"
  | "tax"
  | "total"
  | "applied_coupon"
  | "free_shipping_threshold"
  | "amount_for_free_shipping"
> {
  const subtotal = items.reduce((acc, item) => acc + item.subtotal, 0);

  let discount = 0;
  let appliedCoupon: CartAppliedCoupon | undefined = undefined;

  if (couponCode && subtotal > 0) {
    const { validateCoupon } = require("@/lib/data/coupons");
    const result = validateCoupon(couponCode, subtotal);
    if (result.valid && result.coupon) {
      discount = result.discount;
      appliedCoupon = {
        code: result.coupon.code,
        discount: result.discount,
        discount_type: result.coupon.discount_type,
        discount_value: result.coupon.discount_value,
        description: result.coupon.description,
      };
    }
  }

  const discountedSubtotal = Math.max(0, subtotal - discount);

  let shipping_fee = 0;
  let amount_for_free_shipping = 0;

  if (items.length > 0) {
    if (discountedSubtotal >= FREE_SHIPPING_THRESHOLD) {
      shipping_fee = 0;
      amount_for_free_shipping = 0;
    } else {
      shipping_fee = STANDARD_SHIPPING_FEE;
      amount_for_free_shipping = FREE_SHIPPING_THRESHOLD - discountedSubtotal;
    }
  }

  const tax = 0; // Tax is inclusive in catalog pricing
  const total = Math.max(0, discountedSubtotal + shipping_fee);

  return {
    subtotal,
    shipping_fee,
    discount,
    tax,
    total,
    applied_coupon: appliedCoupon,
    free_shipping_threshold: FREE_SHIPPING_THRESHOLD,
    amount_for_free_shipping,
  };
}

/**
 * Reads user's active cart with live pricing and stock validation from the database or durable guest cookie.
 */
export async function getUserCart(
  userId: string,
  couponCodeOverride?: string | null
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
    let rawItems: DemoCartRow[] = [];

    if (isGuestUser) {
      const cookieItems = await readGuestCartCookie();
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

      const unitPrice = Number((prod as any).base_price ?? (prod as any).price ?? 0);
      const availableStock = Number(
        (prod as any).stock_quantity ?? (prod as any).stock ?? 0
      );
      const primaryImg =
        (prod as any).primary_image ||
        (prod.images && prod.images[0]?.image_url) ||
        null;

      detailedItems.push({
        id: raw.id,
        user_id: raw.user_id,
        product_id: raw.product_id,
        variant_id: raw.variant_id || null,
        quantity: raw.quantity,
        added_at: raw.added_at,
        product: {
          id: prod.id,
          name: prod.name,
          slug: prod.slug,
          base_price: unitPrice,
          compare_at_price: prod.compare_at_price || null,
          stock_quantity: availableStock > 0 ? 1 : 0,
          is_active: prod.is_active,
          primary_image: primaryImg,
        },
        variant: null,
        unit_price: unitPrice,
        subtotal: unitPrice * raw.quantity,
        available_stock: availableStock > 0 ? 1 : 0,
        is_out_of_stock: availableStock <= 0,
        exceeds_stock: raw.quantity > availableStock,
      });
    }

    const totals = calculateCartTotals(detailedItems, activeCouponCode);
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

  // Primary key on cart_items is (user_id, product_id)
  const { data: cartRows, error: cartError } = await supabase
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

  if (cartError || !cartRows) {
    console.error("[getUserCart] Query error:", cartError?.message);
    return {
      items: [],
      item_count: 0,
      distinct_count: 0,
      subtotal: 0,
      shipping_fee: 0,
      discount: 0,
      tax: 0,
      total: 0,
      has_out_of_stock: false,
      has_stock_exceeded: false,
      free_shipping_threshold: FREE_SHIPPING_THRESHOLD,
      amount_for_free_shipping: FREE_SHIPPING_THRESHOLD,
    };
  }

  const detailedItems: CartItemWithDetails[] = [];

  for (const row of cartRows as any[]) {
    const prod = row.products;
    if (!prod) continue;

    const unitPrice = Number(prod.price ?? 0);
    const availableStock = Number(prod.stock ?? 0);

    const images = (prod.product_images || []) as {
      url: string;
      is_primary?: boolean;
      sort_order?: number;
    }[];
    const primaryImg =
      images.find((img) => img.is_primary)?.url ||
      images.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))[0]?.url ||
      null;

    const qty = Number(row.quantity);

    detailedItems.push({
      id: `${row.user_id}_${row.product_id}`,
      user_id: row.user_id,
      product_id: row.product_id,
      variant_id: null,
      quantity: qty,
      added_at: row.added_at,
      product: {
        id: prod.id,
        name: prod.name,
        slug: prod.slug,
        base_price: unitPrice,
        compare_at_price: null,
        stock_quantity: availableStock > 0 ? 1 : 0,
        is_active: prod.is_active,
        primary_image: primaryImg,
      },
      variant: null,
      unit_price: unitPrice,
      subtotal: unitPrice * qty,
      available_stock: availableStock > 0 ? 1 : 0,
      is_out_of_stock: availableStock <= 0,
      exceeds_stock: qty > availableStock,
    });
  }

  const totals = calculateCartTotals(detailedItems, activeCouponCode);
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
