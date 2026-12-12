"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  getUserCart,
  getUserCartCount,
  getDemoCartStore,
  getCartUserId,
  createGuestCartSessionId,
  readGuestCartCookie,
  writeGuestCartCookie,
  clearGuestCartCookies,
  mergeGuestCartToAuthenticatedUser,
  GUEST_ID_COOKIE,
  type AddToCartInput,
  type UpdateQuantityInput,
} from "@/lib/data/cart";
import { getProductById } from "@/lib/store";

function safeRevalidate(path: string, type?: "layout" | "page") {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch {
    // Standalone script context fallback
  }
}

function extractProductId(cartItemId: string): string {
  const sepIdx = cartItemId.lastIndexOf("_");
  return sepIdx >= 0 ? cartItemId.slice(sepIdx + 1) : cartItemId;
}

/**
 * Server action to fetch the user's authenticated (or guest) cart.
 * Automatically reconciles any lingering guest cookie items into authenticated DB cart.
 */
export async function getCartAction() {
  const userId = await getCartUserId();
  if (userId && !userId.startsWith("guest_") && userId !== "demo-user-id") {
    await mergeGuestCartToAuthenticatedUser(userId);
  }
  const cart = await getUserCart(userId);
  return { success: true, cart };
}

/**
 * Add product to cart with strict stock validation (matches schema.txt cart_items)
 */
export async function addToCartAction(input: AddToCartInput): Promise<{
  success?: boolean;
  message?: string;
  newCartCount?: number;
  error?: string;
  requiresAuth?: boolean;
}> {
  const { productId, variantId = null, quantity } = input;

  if (!productId || typeof quantity !== "number" || quantity <= 0) {
    return { error: "Invalid product or quantity specified." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  let userId = await getCartUserId();

  // Assign a unique per-visitor guest cookie ID if guest does not have one yet
  if (!user && (userId === "guest_default" || userId === "demo-user-id")) {
    userId = createGuestCartSessionId();
  }

  // Persist guest session cookie cleanly across refreshes & login redirects
  try {
    const cookieStore = await cookies();
    if (!user && userId.startsWith("guest_")) {
      cookieStore.set(GUEST_ID_COOKIE, userId, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 30, // 30 days
      });
    }
  } catch {
    // Non-fatal
  }

  const isGuestOrLocal =
    !isConfigured || userId.startsWith("guest_") || userId === "demo-user-id";

  try {
    if (isGuestOrLocal) {
      const prod = await getProductById(productId);
      if (!prod || !prod.is_active) {
        return { error: "Product not found or unavailable." };
      }

      const availableStock = Number(
        (prod as any).stock_quantity ?? (prod as any).stock ?? 0
      );
      if (availableStock <= 0) {
        return { error: "This item is currently out of stock." };
      }

      const isGuest = userId.startsWith("guest_");
      const store = getDemoCartStore();
      const existingCookieItems = isGuest ? await readGuestCartCookie() : [];
      const userItems =
        existingCookieItems.length > 0
          ? existingCookieItems.map((it) => ({
              id: `${userId}_${it.productId}`,
              user_id: userId,
              product_id: it.productId,
              variant_id: it.variantId || null,
              quantity: it.quantity,
              added_at: it.addedAt,
            }))
          : store.get(userId) || [];

      const existingIdx = userItems.findIndex(
        (it) => it.product_id === productId && (it.variant_id || null) === (variantId || null)
      );

      const currentQty = existingIdx >= 0 ? userItems[existingIdx].quantity : 0;
      const requestedTotalQty = currentQty + quantity;

      if (requestedTotalQty > availableStock) {
        return {
          error:
            "The requested quantity exceeds currently available stock. Please reduce the quantity.",
        };
      }

      if (existingIdx >= 0) {
        userItems[existingIdx].quantity = requestedTotalQty;
      } else {
        userItems.push({
          id: `${userId}_${productId}`,
          user_id: userId,
          product_id: productId,
          variant_id: variantId || null,
          quantity: quantity,
          added_at: new Date().toISOString(),
        });
      }

      store.set(userId, userItems);
      if (isGuest) {
        await writeGuestCartCookie(
          userItems.map((it) => ({
            productId: it.product_id,
            variantId: it.variant_id,
            quantity: it.quantity,
            addedAt: it.added_at,
          }))
        );
      }

      const newCartCount = userItems.reduce((acc, i) => acc + i.quantity, 0);
      safeRevalidate("/cart");
      safeRevalidate("/checkout");
      safeRevalidate("/", "layout");

      return {
        success: true,
        message: "Added to your shopping bag!",
        newCartCount,
      };
    }

    // Authenticated Supabase flow:
    // 1. Fetch live stock from database
    const { data: product, error: pErr } = await supabase
      .from("products")
      .select("stock, is_active, name")
      .eq("id", productId)
      .maybeSingle();

    if (pErr || !product || !product.is_active) {
      return { error: "The product is no longer available." };
    }
    const availableStock = product.stock;

    if (availableStock <= 0) {
      return { error: "This item is currently out of stock." };
    }

    // 2. Check existing cart row for this user
    const { data: existingCartItem } = await supabase
      .from("cart_items")
      .select("quantity")
      .eq("user_id", userId)
      .eq("product_id", productId)
      .maybeSingle();

    const currentCartQty = existingCartItem ? existingCartItem.quantity : 0;
    const requestedTotalQty = currentCartQty + quantity;

    if (requestedTotalQty > availableStock) {
      return {
        error:
          "The requested quantity exceeds currently available stock. Please reduce the quantity.",
      };
    }

    // 3. Upsert cart item (primary key: user_id, product_id)
    const { error: upsertErr } = await supabase.from("cart_items").upsert({
      user_id: userId,
      product_id: productId,
      quantity: requestedTotalQty,
      added_at: new Date().toISOString(),
    });

    if (upsertErr) {
      return { error: upsertErr.message };
    }

    const newCartCount = await getUserCartCount(userId);

    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/", "layout");

    return {
      success: true,
      message: "Added to your shopping bag!",
      newCartCount,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to add item to cart.";
    return { error: message };
  }
}

/**
 * Update quantity for an existing cart item with live stock checks
 */
export async function updateCartQuantityAction(input: UpdateQuantityInput) {
  const { cartItemId, quantity } = input;

  if (!Number.isFinite(quantity) || quantity < 1) {
    return { error: "Quantity must be at least 1." };
  }

  const supabase = await createClient();
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = await getCartUserId();
  const isGuestOrLocal =
    !isConfigured || userId.startsWith("guest_") || userId === "demo-user-id";

  try {
    if (isGuestOrLocal) {
      const isGuest = userId.startsWith("guest_");
      const store = getDemoCartStore();
      const existingCookieItems = isGuest ? await readGuestCartCookie() : [];
      const userItems =
        existingCookieItems.length > 0
          ? existingCookieItems.map((it) => ({
              id: `${userId}_${it.productId}`,
              user_id: userId,
              product_id: it.productId,
              variant_id: it.variantId || null,
              quantity: it.quantity,
              added_at: it.addedAt,
            }))
          : store.get(userId) || [];

      const targetProductId = extractProductId(cartItemId);
      const itemIdx = userItems.findIndex(
        (it) => it.id === cartItemId || it.product_id === cartItemId || it.product_id === targetProductId
      );

      if (itemIdx < 0) {
        return { error: "Cart item not found." };
      }

      const item = userItems[itemIdx];
      const prod = await getProductById(item.product_id);
      if (!prod) return { error: "Product not found." };

      const availableStock = Number(
        (prod as any).stock_quantity ?? (prod as any).stock ?? 0
      );
      if (quantity > availableStock) {
        return {
          error:
            "Requested quantity is currently unavailable. Please choose a smaller quantity.",
        };
      }

      userItems[itemIdx].quantity = quantity;
      store.set(userId, userItems);
      if (isGuest) {
        await writeGuestCartCookie(
          userItems.map((it) => ({
            productId: it.product_id,
            variantId: it.variant_id,
            quantity: it.quantity,
            addedAt: it.added_at,
          }))
        );
      }

      const newCartCount = userItems.reduce((acc, i) => acc + i.quantity, 0);
      safeRevalidate("/cart");
      safeRevalidate("/checkout");
      safeRevalidate("/", "layout");

      return { success: true, newCartCount };
    }

    const targetProductId = extractProductId(cartItemId);

    // 1. Fetch stock
    const { data: prod, error: fetchErr } = await supabase
      .from("products")
      .select("stock, is_active")
      .eq("id", targetProductId)
      .maybeSingle();

    if (fetchErr || !prod || !prod.is_active) {
      return { error: "Product not found or unavailable." };
    }

    const availableStock = prod.stock;
    if (quantity > availableStock) {
      return {
        error:
          "Requested quantity is currently unavailable. Please choose a smaller quantity.",
      };
    }

    const { error: updateErr } = await supabase
      .from("cart_items")
      .update({ quantity })
      .eq("user_id", userId)
      .eq("product_id", targetProductId);

    if (updateErr) {
      return { error: updateErr.message };
    }

    const newCartCount = await getUserCartCount(userId);

    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/", "layout");

    return { success: true, newCartCount };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update quantity.";
    return { error: message };
  }
}

/**
 * Remove an item from the cart
 */
export async function removeCartItemAction(cartItemId: string) {
  const supabase = await createClient();
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = await getCartUserId();
  const isGuestOrLocal =
    !isConfigured || userId.startsWith("guest_") || userId === "demo-user-id";

  try {
    if (isGuestOrLocal) {
      const isGuest = userId.startsWith("guest_");
      const store = getDemoCartStore();
      const existingCookieItems = isGuest ? await readGuestCartCookie() : [];
      const userItems =
        existingCookieItems.length > 0
          ? existingCookieItems.map((it) => ({
              id: `${userId}_${it.productId}`,
              user_id: userId,
              product_id: it.productId,
              variant_id: it.variantId || null,
              quantity: it.quantity,
              added_at: it.addedAt,
            }))
          : store.get(userId) || [];

      const targetProductId = extractProductId(cartItemId);
      const filtered = userItems.filter(
        (it) => it.id !== cartItemId && it.product_id !== cartItemId && it.product_id !== targetProductId
      );
      store.set(userId, filtered);
      if (isGuest) {
        await writeGuestCartCookie(
          filtered.map((it) => ({
            productId: it.product_id,
            variantId: it.variant_id,
            quantity: it.quantity,
            addedAt: it.added_at,
          }))
        );
      }

      const newCartCount = filtered.reduce((acc, i) => acc + i.quantity, 0);
      safeRevalidate("/cart");
      safeRevalidate("/checkout");
      safeRevalidate("/", "layout");

      return { success: true, newCartCount };
    }

    const targetProductId = extractProductId(cartItemId);

    const { error } = await supabase
      .from("cart_items")
      .delete()
      .eq("user_id", userId)
      .eq("product_id", targetProductId);

    if (error) {
      return { error: error.message };
    }

    const newCartCount = await getUserCartCount(userId);

    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/", "layout");

    return { success: true, newCartCount };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to remove item.";
    return { error: message };
  }
}

/**
 * Clear all items from user's cart
 */
export async function clearCartAction() {
  const supabase = await createClient();
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = await getCartUserId();
  const isGuestOrLocal =
    !isConfigured || userId.startsWith("guest_") || userId === "demo-user-id";

  try {
    if (isGuestOrLocal) {
      const store = getDemoCartStore();
      store.delete(userId);
      await clearGuestCartCookies();

      safeRevalidate("/cart");
      safeRevalidate("/checkout");
      safeRevalidate("/", "layout");

      return { success: true, newCartCount: 0 };
    }

    const { error } = await supabase
      .from("cart_items")
      .delete()
      .eq("user_id", userId);

    if (error) {
      return { error: error.message };
    }

    try {
      const cookieStore = await cookies();
      cookieStore.delete("applied_coupon_code");
    } catch {
      // Continue
    }

    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/", "layout");

    return { success: true, newCartCount: 0 };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to clear cart.";
    return { error: message };
  }
}

/**
 * Apply a promotional coupon to the active shopping session
 */
export async function applyCouponAction(couponCode: string) {
  try {
    const userId = await getCartUserId();
    // Fetch cart with null to evaluate against pre-coupon subtotal
    const cart = await getUserCart(userId, null);

    if (cart.items.length === 0) {
      return { error: "Please add products to your bag before applying a coupon." };
    }

    const { validateCoupon } = await import("@/lib/data/coupons");
    const result = validateCoupon(couponCode, cart.subtotal);

    if (!result.valid || !result.coupon) {
      return { error: result.error || "Invalid coupon code." };
    }

    try {
      const cookieStore = await cookies();
      cookieStore.set("applied_coupon_code", result.coupon.code, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7, // 7 days
      });
    } catch {
      // Context without cookies
    }

    safeRevalidate("/cart");
    safeRevalidate("/checkout");

    return {
      success: true,
      coupon: {
        code: result.coupon.code,
        discount: result.discount,
        discount_type: result.coupon.discount_type,
        discount_value: result.coupon.discount_value,
        description: result.coupon.description,
      },
      discount: result.discount,
      message: `Coupon "${result.coupon.code}" applied successfully! You saved ₹${result.discount.toLocaleString("en-IN")}.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to apply coupon.";
    return { error: msg };
  }
}

/**
 * Remove the applied promotional coupon from the active session
 */
export async function removeCouponAction() {
  try {
    try {
      const cookieStore = await cookies();
      cookieStore.delete("applied_coupon_code");
    } catch {
      // Context without cookies
    }

    safeRevalidate("/cart");
    safeRevalidate("/checkout");

    return { success: true, message: "Coupon removed." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to remove coupon.";
    return { error: msg };
  }
}
