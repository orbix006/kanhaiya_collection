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
  readAppliedBundlesCookie,
  writeAppliedBundlesCookie,
  mergeGuestCartToAuthenticatedUser,
  readCartCustomNotesCookie,
  writeCartCustomNoteCookie,
  GUEST_ID_COOKIE,
  type AddToCartInput,
  type UpdateQuantityInput,
} from "@/lib/data/cart";
import { getProductById } from "@/lib/store";
import {
  isCustomCartNote,
  isCustomizationVariantName,
} from "@/lib/catalog/poshak-sizes";
import { getResolvedBundles } from "@/lib/offers/bundles";
import { getServerOffersConfig } from "@/lib/offers/config.server";

function safeRevalidate(path: string, type?: "layout" | "page") {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch {
    // Standalone script context fallback
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseCompositeCartItemId(cartItemId: string): {
  rowId: string | null;
  productId: string;
  variantId: string | null;
} {
  if (UUID_PATTERN.test(cartItemId)) {
    return { rowId: cartItemId, productId: cartItemId, variantId: null };
  }
  const variantSplitIdx = cartItemId.lastIndexOf("__");
  let basePart = cartItemId;
  let variantId: string | null = null;
  if (variantSplitIdx >= 0) {
    basePart = cartItemId.slice(0, variantSplitIdx);
    variantId = cartItemId.slice(variantSplitIdx + 2) || null;
  }
  const sepIdx = basePart.lastIndexOf("_");
  const productId = sepIdx >= 0 ? basePart.slice(sepIdx + 1) : basePart;
  return { rowId: null, productId, variantId };
}

/**
 * Server action to fetch the user's authenticated (or guest) cart.
 * Automatically reconciles any lingering guest cookie items into authenticated DB cart.
 */
export async function getCartAction() {
  const userId = await getCartUserId();
  if (userId && !userId.startsWith("guest_") && userId !== "demo-user-id") {
    try {
      const cookieStore = await cookies();
      const hasGuestCookie =
        Boolean(cookieStore.get("kc_guest_cart")?.value) ||
        Boolean(cookieStore.get(GUEST_ID_COOKIE)?.value);
      if (hasGuestCookie) {
        await mergeGuestCartToAuthenticatedUser(userId);
      }
    } catch {
      // Non-fatal
    }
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
  const { productId, variantId = null, quantity, customSizeNote = null } = input;

  if (!productId || typeof quantity !== "number" || quantity <= 0) {
    return { error: "Invalid product or quantity specified." };
  }

  if (customSizeNote && customSizeNote.trim()) {
    await writeCartCustomNoteCookie(productId, variantId, customSizeNote);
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

      const parsedStock = Number(
        (prod as any).stock_quantity ?? (prod as any).stock ?? 0
      );
      let availableStock = Number.isFinite(parsedStock) ? Math.max(0, parsedStock) : 0;
      const basePrice = Number((prod as any).base_price ?? (prod as any).price ?? 0);
      const isCustomRequest = isCustomCartNote(customSizeNote);
      const hasPositiveVariantPrice =
        Array.isArray((prod as any).variants) &&
        (prod as any).variants.some(
          (v: any) => v.is_active !== false && Number(v.price ?? 0) > 0
        );

      if (variantId && Array.isArray((prod as any).variants)) {
        const matchedVariant = (prod as any).variants.find(
          (v: any) => String(v.id) === String(variantId) && v.is_active !== false
        );
        if (!matchedVariant) {
          return { error: "Selected size option is no longer available." };
        }
        const isCustomVariant =
          isCustomRequest || isCustomizationVariantName(matchedVariant.variant_name);
        const parsedVarStock = Number(matchedVariant.stock_quantity ?? 0);
        const safeVarStock = Number.isFinite(parsedVarStock) ? Math.max(0, parsedVarStock) : 0;
        if (isCustomVariant) {
          const hasAnyPrice =
            Number(matchedVariant.price ?? 0) > 0 ||
            basePrice > 0 ||
            hasPositiveVariantPrice;
          if (!hasAnyPrice) {
            return { error: "This item is currently out of stock." };
          }
          availableStock = Math.max(safeVarStock, 10);
        } else {
          if (Number(matchedVariant.price ?? 0) <= 0) {
            return { error: "Selected size option is no longer available." };
          }
          availableStock = safeVarStock;
        }
      } else if (!variantId) {
        if (isCustomRequest) {
          if ((!Number.isFinite(basePrice) || basePrice <= 0) && !hasPositiveVariantPrice) {
            return { error: "This item is currently out of stock." };
          }
          availableStock = Math.max(availableStock, 10);
        } else if (!Number.isFinite(basePrice) || basePrice <= 0) {
          return { error: "This item is currently out of stock." };
        }
      }
      if (availableStock <= 0) {
        return { error: "This item is currently out of stock." };
      }

      const isGuest = userId.startsWith("guest_");
      const store = getDemoCartStore();
      const existingCookieItems = isGuest ? await readGuestCartCookie() : [];
      const userItems =
        existingCookieItems.length > 0
          ? existingCookieItems.map((it) => ({
              id: it.variantId
                ? `${userId}_${it.productId}__${it.variantId}`
                : `${userId}_${it.productId}`,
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

      const itemCompositeId = variantId
        ? `${userId}_${productId}__${variantId}`
        : `${userId}_${productId}`;

      if (existingIdx >= 0) {
        userItems[existingIdx].quantity = requestedTotalQty;
      } else {
        userItems.push({
          id: itemCompositeId,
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
      .select("stock, price, is_active, name")
      .eq("id", productId)
      .maybeSingle();

    if (pErr || !product || !product.is_active) {
      return { error: "The product is no longer available." };
    }
    const parsedProdStock = Number(product.stock ?? 0);
    let availableStock = Number.isFinite(parsedProdStock) ? Math.max(0, parsedProdStock) : 0;
    const isCustomRequest = isCustomCartNote(customSizeNote);

    if (variantId) {
      const { data: variantRow } = await supabase
        .from("product_variants")
        .select("variant_name, stock_quantity, price, is_active")
        .eq("id", variantId)
        .eq("product_id", productId)
        .maybeSingle();

      if (!variantRow || variantRow.is_active === false) {
        return { error: "Selected size option is no longer available." };
      }
      const isCustomVariant =
        isCustomRequest || isCustomizationVariantName(variantRow.variant_name);
      const parsedVarStock = Number(variantRow.stock_quantity ?? 0);
      const safeVarStock = Number.isFinite(parsedVarStock) ? Math.max(0, parsedVarStock) : 0;

      if (isCustomVariant) {
        let hasPositivePrice =
          Number(variantRow.price ?? 0) > 0 || Number(product.price ?? 0) > 0;
        if (!hasPositivePrice) {
          const { data: pricedVariants } = await supabase
            .from("product_variants")
            .select("id")
            .eq("product_id", productId)
            .eq("is_active", true)
            .gt("price", 0)
            .limit(1);
          hasPositivePrice = Boolean(pricedVariants && pricedVariants.length > 0);
        }
        if (!hasPositivePrice) {
          return { error: "This item is currently out of stock." };
        }
        availableStock = Math.max(safeVarStock, 10);
      } else {
        if (Number(variantRow.price ?? 0) <= 0) {
          return { error: "Selected size option is no longer available." };
        }
        availableStock = safeVarStock;
      }
    } else if (isCustomRequest) {
      let hasPositivePrice = Number(product.price ?? 0) > 0;
      if (!hasPositivePrice) {
        const { data: pricedVariants } = await supabase
          .from("product_variants")
          .select("id")
          .eq("product_id", productId)
          .eq("is_active", true)
          .gt("price", 0)
          .limit(1);
        hasPositivePrice = Boolean(pricedVariants && pricedVariants.length > 0);
      }
      if (!hasPositivePrice) {
        return { error: "This item is currently out of stock." };
      }
      availableStock = Math.max(availableStock, 10);
    } else if (Number(product.price ?? 0) <= 0) {
      return { error: "This item is currently out of stock." };
    }

    if (availableStock <= 0) {
      return { error: "This item is currently out of stock." };
    }

    // 2. Check existing cart row for this user + product + optional variant
    let existingQuery = supabase
      .from("cart_items")
      .select("id, quantity")
      .eq("user_id", userId)
      .eq("product_id", productId);

    existingQuery = variantId
      ? existingQuery.eq("variant_id", variantId)
      : existingQuery.is("variant_id", null);

    const { data: existingCartItem } = await existingQuery.maybeSingle();

    const currentCartQty = existingCartItem ? existingCartItem.quantity : 0;
    const requestedTotalQty = currentCartQty + quantity;

    if (requestedTotalQty > availableStock) {
      return {
        error:
          "The requested quantity exceeds currently available stock. Please reduce the quantity.",
      };
    }

    // 3. Update or insert cart item
    if (existingCartItem?.id) {
      const { error: updateErr } = await supabase
        .from("cart_items")
        .update({
          quantity: requestedTotalQty,
          added_at: new Date().toISOString(),
        })
        .eq("id", existingCartItem.id);
      if (updateErr) return { error: updateErr.message };
    } else {
      const { error: insertErr } = await supabase.from("cart_items").insert({
        user_id: userId,
        product_id: productId,
        variant_id: variantId || null,
        quantity: requestedTotalQty,
        added_at: new Date().toISOString(),
      });
      if (insertErr) return { error: insertErr.message };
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
 * Batch add multiple distinct products (e.g. "Add All to Bag" from Shop the Combo)
 * cleanly in a single request without cookie race conditions.
 */
export async function addManyToCartAction(
  items: Array<{ productId: string; productName?: string; quantity?: number }>
): Promise<{
  success?: boolean;
  addedProductIds?: string[];
  skippedNames?: string[];
  newCartCount?: number;
  message?: string;
  error?: string;
}> {
  if (!Array.isArray(items) || items.length === 0) {
    return { error: "No items provided to add." };
  }

  const uniqueItems: Array<{ productId: string; productName?: string; quantity: number }> = [];
  const seen = new Set<string>();
  for (const item of items) {
    const pid = typeof item?.productId === "string" ? item.productId.trim() : "";
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    uniqueItems.push({
      productId: pid,
      productName: item.productName,
      quantity: Math.max(1, Math.floor(Number(item.quantity || 1))),
    });
  }

  if (uniqueItems.length === 0) {
    return { error: "No valid products selected." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  let userId = await getCartUserId();
  if (!user && (userId === "guest_default" || userId === "demo-user-id")) {
    userId = createGuestCartSessionId();
  }

  try {
    const cookieStore = await cookies();
    if (!user && userId.startsWith("guest_")) {
      cookieStore.set(GUEST_ID_COOKIE, userId, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
  } catch {
    // Non-fatal
  }

  const isGuestOrLocal =
    !isConfigured || userId.startsWith("guest_") || userId === "demo-user-id";

  const addedProductIds: string[] = [];
  const skippedNames: string[] = [];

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

      for (const reqItem of uniqueItems) {
        const prod = await getProductById(reqItem.productId);
        if (!prod || !prod.is_active) {
          skippedNames.push(reqItem.productName || "Unavailable item");
          continue;
        }
        const availableStock = Number((prod as any).stock_quantity ?? (prod as any).stock ?? 0);
        const existingIdx = userItems.findIndex(
          (it) => it.product_id === reqItem.productId && !it.variant_id
        );
        const currentQty = existingIdx >= 0 ? userItems[existingIdx].quantity : 0;
        const targetQty = currentQty + reqItem.quantity;

        if (availableStock <= 0 || targetQty > availableStock) {
          skippedNames.push(prod.name || reqItem.productName || "Out of stock item");
          continue;
        }

        if (existingIdx >= 0) {
          userItems[existingIdx].quantity = targetQty;
        } else {
          userItems.push({
            id: `${userId}_${reqItem.productId}`,
            user_id: userId,
            product_id: reqItem.productId,
            variant_id: null,
            quantity: reqItem.quantity,
            added_at: new Date().toISOString(),
          });
        }
        addedProductIds.push(reqItem.productId);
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

      if (addedProductIds.length === 0) {
        return {
          error: "All items in this combo are currently out of stock or at maximum cart stock.",
          skippedNames,
        };
      }

      return {
        success: true,
        addedProductIds,
        skippedNames,
        newCartCount,
        message: `${addedProductIds.length} item${addedProductIds.length === 1 ? "" : "s"} added to your bag!`,
      };
    }

    // Authenticated Supabase batch flow
    for (const reqItem of uniqueItems) {
      const { data: product, error: pErr } = await supabase
        .from("products")
        .select("stock, is_active, name")
        .eq("id", reqItem.productId)
        .maybeSingle();

      if (pErr || !product || !product.is_active) {
        skippedNames.push(reqItem.productName || "Unavailable item");
        continue;
      }

      const { data: existingCartItem } = await supabase
        .from("cart_items")
        .select("quantity")
        .eq("user_id", userId)
        .eq("product_id", reqItem.productId)
        .maybeSingle();

      const currentQty = existingCartItem ? existingCartItem.quantity : 0;
      const targetQty = currentQty + reqItem.quantity;

      if (product.stock <= 0 || targetQty > product.stock) {
        skippedNames.push(product.name || reqItem.productName || "Out of stock item");
        continue;
      }

      const { error: upsertErr } = await supabase.from("cart_items").upsert({
        user_id: userId,
        product_id: reqItem.productId,
        quantity: targetQty,
        added_at: new Date().toISOString(),
      });

      if (!upsertErr) {
        addedProductIds.push(reqItem.productId);
      } else {
        skippedNames.push(product.name || reqItem.productName || "Item");
      }
    }

    const newCartCount = await getUserCartCount(userId);
    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/", "layout");

    if (addedProductIds.length === 0) {
      return {
        error: "All items in this combo are currently out of stock or at maximum cart stock.",
        skippedNames,
      };
    }

    return {
      success: true,
      addedProductIds,
      skippedNames,
      newCartCount,
      message: `${addedProductIds.length} item${addedProductIds.length === 1 ? "" : "s"} added to your bag!`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to add combo items to bag.";
    return { error: message };
  }
}

/**
 * Update quantity for an existing cart item with live stock checks
 */
export async function updateCartQuantityAction(input: UpdateQuantityInput) {
  const { cartItemId, quantity } = input;

  if (!Number.isFinite(quantity) || quantity <= 0) {
    return removeCartItemAction(cartItemId);
  }

  const supabase = await createClient();
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = await getCartUserId();
  const isGuestOrLocal =
    !isConfigured || userId.startsWith("guest_") || userId === "demo-user-id";
  const customNotes = await readCartCustomNotesCookie();
  const hasCustomNoteFor = (prodId: string, varId?: string | null) =>
    isCustomCartNote(customNotes[`${prodId}__${varId || "base"}`]);

  try {
    if (isGuestOrLocal) {
      const isGuest = userId.startsWith("guest_");
      const store = getDemoCartStore();
      const existingCookieItems = isGuest ? await readGuestCartCookie() : [];
      const userItems =
        existingCookieItems.length > 0
          ? existingCookieItems.map((it) => ({
              id: it.variantId
                ? `${userId}_${it.productId}__${it.variantId}`
                : `${userId}_${it.productId}`,
              user_id: userId,
              product_id: it.productId,
              variant_id: it.variantId || null,
              quantity: it.quantity,
              added_at: it.addedAt,
            }))
          : store.get(userId) || [];

      const parsed = parseCompositeCartItemId(cartItemId);
      const itemIdx = userItems.findIndex(
        (it) =>
          it.id === cartItemId ||
          (it.product_id === parsed.productId &&
            (it.variant_id || null) === (parsed.variantId || null))
      );

      if (itemIdx < 0) {
        return { error: "Cart item not found." };
      }

      const item = userItems[itemIdx];
      const prod = await getProductById(item.product_id);
      if (!prod) return { error: "Product not found." };

      let availableStock = Number(
        (prod as any).stock_quantity ?? (prod as any).stock ?? 0
      );
      let isCustomItem = hasCustomNoteFor(item.product_id, item.variant_id);
      if (item.variant_id && Array.isArray((prod as any).variants)) {
        const matchedVariant = (prod as any).variants.find(
          (v: any) => String(v.id) === String(item.variant_id)
        );
        if (matchedVariant) {
          availableStock = Number(matchedVariant.stock_quantity ?? 0);
          isCustomItem =
            isCustomItem || isCustomizationVariantName(matchedVariant.variant_name);
        }
      }
      if (isCustomItem) {
        availableStock = Math.max(availableStock, 10);
      }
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

      return { success: true, newCartCount };
    }

    const parsed = parseCompositeCartItemId(cartItemId);

    if (parsed.rowId) {
      const { data: cartRow } = await supabase
        .from("cart_items")
        .select("id, product_id, variant_id")
        .eq("id", parsed.rowId)
        .eq("user_id", userId)
        .maybeSingle();

      if (!cartRow) {
        return { error: "Cart item not found." };
      }

      let availableStock = 0;
      let isCustomItem = hasCustomNoteFor(cartRow.product_id, cartRow.variant_id);
      if (cartRow.variant_id) {
        const { data: vRow } = await supabase
          .from("product_variants")
          .select("variant_name, stock_quantity, is_active")
          .eq("id", cartRow.variant_id)
          .maybeSingle();
        if (!vRow || vRow.is_active === false) {
          return { error: "Selected size option is no longer available." };
        }
        availableStock = Number(vRow.stock_quantity ?? 0);
        isCustomItem = isCustomItem || isCustomizationVariantName(vRow.variant_name);
      } else {
        const { data: prod, error: fetchErr } = await supabase
          .from("products")
          .select("stock, is_active")
          .eq("id", cartRow.product_id)
          .maybeSingle();
        if (fetchErr || !prod || !prod.is_active) {
          return { error: "Product not found or unavailable." };
        }
        availableStock = Number(prod.stock ?? 0);
      }
      if (isCustomItem) {
        availableStock = Math.max(availableStock, 10);
      }

      if (quantity > availableStock) {
        return {
          error:
            "Requested quantity is currently unavailable. Please choose a smaller quantity.",
        };
      }

      const { error: updateErr } = await supabase
        .from("cart_items")
        .update({ quantity })
        .eq("id", cartRow.id)
        .eq("user_id", userId);

      if (updateErr) {
        return { error: updateErr.message };
      }
    } else {
      const targetProductId = parsed.productId;
      let availableStock = 0;
      let isCustomItem = hasCustomNoteFor(targetProductId, parsed.variantId);
      if (parsed.variantId) {
        const { data: vRow } = await supabase
          .from("product_variants")
          .select("variant_name, stock_quantity, is_active")
          .eq("id", parsed.variantId)
          .maybeSingle();
        if (!vRow || vRow.is_active === false) {
          return { error: "Selected size option is no longer available." };
        }
        availableStock = Number(vRow.stock_quantity ?? 0);
        isCustomItem = isCustomItem || isCustomizationVariantName(vRow.variant_name);
      } else {
        const { data: prod, error: fetchErr } = await supabase
          .from("products")
          .select("stock, is_active")
          .eq("id", targetProductId)
          .maybeSingle();

        if (fetchErr || !prod || !prod.is_active) {
          return { error: "Product not found or unavailable." };
        }

        availableStock = Number(prod.stock ?? 0);
      }
      if (isCustomItem) {
        availableStock = Math.max(availableStock, 10);
      }
      if (quantity > availableStock) {
        return {
          error:
            "Requested quantity is currently unavailable. Please choose a smaller quantity.",
        };
      }

      let updateQuery = supabase
        .from("cart_items")
        .update({ quantity })
        .eq("user_id", userId)
        .eq("product_id", targetProductId);

      updateQuery = parsed.variantId
        ? updateQuery.eq("variant_id", parsed.variantId)
        : updateQuery.is("variant_id", null);

      const { error: updateErr } = await updateQuery;
      if (updateErr) {
        return { error: updateErr.message };
      }
    }

    const newCartCount = await getUserCartCount(userId);

    safeRevalidate("/cart");
    safeRevalidate("/checkout");

    return { success: true, newCartCount };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update quantity.";
    return { error: message };
  }
}

/**
 * Remove an item from the cart
 */
export async function removeCartItemAction(
  cartItemId: string,
  explicitProductId?: string,
  explicitVariantId?: string | null
) {
  const supabase = await createClient();
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = await getCartUserId();
  const isGuestOrLocal =
    !isConfigured || userId.startsWith("guest_") || userId === "demo-user-id";
  const customNotes = await readCartCustomNotesCookie();
  const hasCustomNoteFor = (prodId: string, varId?: string | null) =>
    isCustomCartNote(customNotes[`${prodId}__${varId || "base"}`]);

  try {
    const parsed = parseCompositeCartItemId(cartItemId);
    const targetProductId = explicitProductId || parsed.productId;
    const targetVariantId =
      explicitVariantId !== undefined ? explicitVariantId : parsed.variantId;

    if (isGuestOrLocal) {
      const isGuest = userId.startsWith("guest_");
      const store = getDemoCartStore();
      const existingCookieItems = isGuest ? await readGuestCartCookie() : [];
      const userItems =
        existingCookieItems.length > 0
          ? existingCookieItems.map((it) => ({
              id: it.variantId
                ? `${userId}_${it.productId}__${it.variantId}`
                : `${userId}_${it.productId}`,
              user_id: userId,
              product_id: it.productId,
              variant_id: it.variantId || null,
              quantity: it.quantity,
              added_at: it.addedAt,
            }))
          : store.get(userId) || [];

      const filtered = userItems.filter(
        (it) =>
          it.id !== cartItemId &&
          !(
            it.product_id === targetProductId &&
            (it.variant_id || null) === (targetVariantId || null)
          )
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

      return { success: true, newCartCount };
    }

    let deletedRows: any[] = [];

    // 1. Try deleting by cart_items.id when a real row UUID is known (not equal to product_id)
    if (parsed.rowId && (!explicitProductId || parsed.rowId !== explicitProductId)) {
      const { data, error } = await supabase
        .from("cart_items")
        .delete()
        .eq("id", parsed.rowId)
        .eq("user_id", userId)
        .select("product_id");

      if (error && String(error.code) !== "42703") {
        console.error("[removeCartItemAction] Supabase delete by id error:", error);
        return { error: error.message };
      }
      if (!error && Array.isArray(data)) {
        deletedRows = data;
      }
    }

    // 2. Fallback: delete by (user_id, product_id, variant_id) if id was missing or matched 0 rows
    if (deletedRows.length === 0 && targetProductId) {
      let delQuery = supabase
        .from("cart_items")
        .delete()
        .eq("user_id", userId)
        .eq("product_id", targetProductId);

      if (targetVariantId) {
        delQuery = delQuery.eq("variant_id", targetVariantId);
      }

      const { data, error } = await delQuery.select("product_id");

      if (error && String(error.code) === "42703") {
        // Fallback when cart_items does not have variant_id column
        const { data: legacyData, error: legacyErr } = await supabase
          .from("cart_items")
          .delete()
          .eq("user_id", userId)
          .eq("product_id", targetProductId)
          .select("product_id");
        if (legacyErr) {
          console.error("[removeCartItemAction] Supabase legacy delete error:", legacyErr);
          return { error: legacyErr.message };
        }
        if (Array.isArray(legacyData)) deletedRows = legacyData;
      } else if (error) {
        console.error("[removeCartItemAction] Supabase delete by product error:", error);
        return { error: error.message };
      } else if (Array.isArray(data)) {
        deletedRows = data;
      }
    }

    // 3. Final fallback if variant_id in DB was NULL while targetVariantId was set
    if (deletedRows.length === 0 && targetProductId && targetVariantId) {
      const { data: fallbackData, error: fallbackErr } = await supabase
        .from("cart_items")
        .delete()
        .eq("user_id", userId)
        .eq("product_id", targetProductId)
        .is("variant_id", null)
        .select("product_id");
      if (fallbackErr && String(fallbackErr.code) !== "42703") {
        console.error("[removeCartItemAction] Supabase null-variant delete error:", fallbackErr);
        return { error: fallbackErr.message };
      }
      if (Array.isArray(fallbackData)) {
        deletedRows = fallbackData;
      }
    }

    if (deletedRows.length === 0) {
      console.error("[removeCartItemAction] 0 rows deleted from cart_items", {
        cartItemId,
        targetProductId,
        targetVariantId,
        userId,
      });
      return {
        error: "Could not remove item from cart. Please refresh and try again.",
      };
    }

    const newCartCount = await getUserCartCount(userId);

    safeRevalidate("/cart");
    safeRevalidate("/checkout");

    return { success: true, newCartCount };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to remove item.";
    console.error("[removeCartItemAction] unexpected error:", err);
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
  const customNotes = await readCartCustomNotesCookie();
  const hasCustomNoteFor = (prodId: string, varId?: string | null) =>
    isCustomCartNote(customNotes[`${prodId}__${varId || "base"}`]);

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
    await writeAppliedBundlesCookie([]);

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
    const { getDbOffersConfig } = await import("@/lib/offers/config.server");
    const couponBase = Math.max(0, cart.subtotal - (cart.bundle_discount || 0));
    const offersConfig = await getDbOffersConfig();
    const result = validateCoupon(couponCode, couponBase, offersConfig);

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

/**
 * Adds a curated bundle/combo kit (e.g. Laddu Gopal Starter Kit) into the cart,
 * applying the chosen size to the poshak slot and persisting server-verified bundle savings.
 */
export async function addBundleToCartAction(input: {
  bundleId: string;
  selectedSize: string;
}): Promise<{
  success?: boolean;
  message?: string;
  bundleName?: string;
  savings?: number;
  newCartCount?: number;
  freeDeliveryQualified?: boolean;
  error?: string;
}> {
  try {
    const bundles = await getResolvedBundles();
    const bundle = bundles.find((b) => b.id === input.bundleId);
    if (!bundle) {
      return { error: "Selected bundle offer was not found." };
    }

    const matchedSlots = bundle.slots.filter((s) => Boolean(s.matchedProduct?.id));
    if (matchedSlots.length === 0) {
      return {
        error:
          "Kit products are not yet linked in the active catalog. Add matching poshak & accessories in admin first.",
      };
    }

    const selectedSize = (input.selectedSize || bundle.defaultSize || "2").trim();
    const isConfigured =
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

    const addedProductIds: string[] = [];
    let latestCartCount: number | undefined = undefined;

    for (const slot of matchedSlots) {
      const prod = slot.matchedProduct!;
      let matchedVariantId: string | null = null;

      if (slot.appliesSelectedSize && isConfigured) {
        try {
          const supabase = await createClient();
          const { data: variants } = await supabase
            .from("product_variants")
            .select("id, variant_name, attributes, is_active, stock_quantity")
            .eq("product_id", prod.id)
            .eq("is_active", true);

          if (Array.isArray(variants) && variants.length > 0) {
            const sizeToken = selectedSize.toLowerCase();
            const matchedVar = variants.find((v: any) => {
              const attrSize =
                typeof v?.attributes?.size === "string"
                  ? v.attributes.size.toLowerCase()
                  : "";
              const varName = (v?.variant_name || "").toLowerCase();
              return (
                attrSize === sizeToken ||
                varName === sizeToken ||
                varName.includes(`size ${sizeToken}`) ||
                varName.includes(`no. ${sizeToken}`) ||
                varName.includes(`no ${sizeToken}`)
              );
            });
            if (matchedVar?.id) {
              matchedVariantId = matchedVar.id;
            }
          }
        } catch {
          // Non-fatal variant resolution
        }
      }

      const addResult = await addToCartAction({
        productId: prod.id,
        variantId: matchedVariantId,
        quantity: 1,
      });

      if (addResult?.error) {
        return {
          error: `${slot.label}: ${addResult.error}`,
        };
      }

      addedProductIds.push(prod.id);
      if (typeof addResult?.newCartCount === "number") {
        latestCartCount = addResult.newCartCount;
      }
    }

    const existingBundles = await readAppliedBundlesCookie();
    const nextBundles = existingBundles.filter((b) => b.bundleId !== bundle.id);
    nextBundles.push({
      bundleId: bundle.id,
      bundleName: `${bundle.name} (Size ${selectedSize})`,
      selectedSize,
      productIds: addedProductIds,
      savings: bundle.pricing.savings,
    });
    await writeAppliedBundlesCookie(nextBundles);

    const userId = await getCartUserId();
    const updatedCart = await getUserCart(userId);

    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/combos");
    safeRevalidate("/", "layout");

    return {
      success: true,
      bundleName: bundle.name,
      savings: bundle.pricing.savings,
      newCartCount: latestCartCount ?? updatedCart.item_count,
      freeDeliveryQualified: updatedCart.free_delivery_qualified,
      message: `${bundle.name} (Size ${selectedSize}) added to your bag! You save ₹${bundle.pricing.savings.toLocaleString("en-IN")}.`,
    };
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Failed to add bundle to cart.";
    return { error: msg };
  }
}
