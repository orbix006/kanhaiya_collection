"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  getUserCart,
  getDemoCartStore,
  writeAppliedBundlesCookie,
  clearGuestCartCookies,
} from "@/lib/data/cart";
import { getDemoOrdersStore, type AddressSnapshot, type OrderDetails } from "@/lib/data/orders";
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  getPublicRazorpayKeyId,
  validateRazorpayEnvironment,
} from "@/lib/razorpay";
import { resolveCountryIso, validateAndNormalizePhone } from "@/lib/utils/phone";

function safeRevalidate(path: string, type?: "layout" | "page") {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch {
    // Standalone script context fallback
  }
}

export interface PlaceOrderInput {
  shippingAddress: AddressSnapshot;
  billingAddress?: AddressSnapshot | null;
  useSameBilling?: boolean;
  idempotencyKey?: string;
}

export interface VerifyPaymentInput {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface RecordFailedPaymentInput {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  errorCode?: string;
  errorDescription?: string;
}

function generateOrderNumber(): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = Math.floor(10000 + Math.random() * 90000);
  return `ORD-${dateStr}-${randomSuffix}`;
}

function sanitizeAddressSnapshot(address: AddressSnapshot): AddressSnapshot {
  return {
    full_name: (address.full_name || "").trim(),
    phone: (address.phone || "").trim(),
    address_line1: (address.address_line1 || "").trim(),
    address_line2: address.address_line2 ? address.address_line2.trim() || null : null,
    city: (address.city || "").trim(),
    state: (address.state || "").trim(),
    postal_code: (address.postal_code || "").trim(),
    country: (address.country || "India").trim() || "India",
  };
}

function validateCheckoutAddresses(input: PlaceOrderInput):
  | {
      ok: true;
      shippingAddress: AddressSnapshot;
      billingAddress: AddressSnapshot;
    }
  | { ok: false; error: string } {
  if (!input.shippingAddress) {
    return { ok: false, error: "Please provide a complete shipping address." };
  }

  const shipping = sanitizeAddressSnapshot(input.shippingAddress);
  if (
    !shipping.full_name ||
    !shipping.phone ||
    !shipping.address_line1 ||
    !shipping.city ||
    !shipping.state ||
    !shipping.postal_code
  ) {
    return { ok: false, error: "Please provide a complete shipping address." };
  }

  const shippingPhoneCheck = validateAndNormalizePhone(
    shipping.phone,
    resolveCountryIso(shipping.country)
  );
  if (!shippingPhoneCheck.valid || !shippingPhoneCheck.e164) {
    return {
      ok: false,
      error:
        shippingPhoneCheck.error ||
        "Please enter a valid complete delivery phone number.",
    };
  }
  shipping.phone = shippingPhoneCheck.e164;

  const useSameBilling = input.useSameBilling !== false;
  let resolvedBilling: AddressSnapshot = shipping;

  if (!useSameBilling) {
    if (!input.billingAddress) {
      return { ok: false, error: "Please provide a complete billing address." };
    }
    const billing = sanitizeAddressSnapshot(input.billingAddress);
    if (
      !billing.full_name ||
      !billing.phone ||
      !billing.address_line1 ||
      !billing.city ||
      !billing.state ||
      !billing.postal_code
    ) {
      return { ok: false, error: "Please provide a complete billing address." };
    }
    const billingPhoneCheck = validateAndNormalizePhone(
      billing.phone,
      resolveCountryIso(billing.country)
    );
    if (!billingPhoneCheck.valid || !billingPhoneCheck.e164) {
      return {
        ok: false,
        error:
          billingPhoneCheck.error ||
          "Please enter a valid complete billing phone number.",
      };
    }
    billing.phone = billingPhoneCheck.e164;
    resolvedBilling = billing;
  }

  return {
    ok: true,
    shippingAddress: shipping,
    billingAddress: resolvedBilling,
  };
}

/**
 * Place a Cash on Delivery (COD) order
 */
export async function placeCodOrderAction(input: PlaceOrderInput) {
  const { useSameBilling = true } = input;
  const validated = validateCheckoutAddresses(input);
  if (!validated.ok) {
    return { error: validated.error };
  }
  const { shippingAddress, billingAddress } = validated;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = user?.id || (!isConfigured ? "demo-user-id" : null);

  if (!userId) {
    return { error: "Authentication required to place an order.", requiresAuth: true };
  }

  // 1. Fetch live cart items with current database pricing & stock (evaluated for COD)
  const cart = await getUserCart(userId, undefined, "cod");

  if (cart.items.length === 0) {
    return { error: "Your shopping bag is empty. Please add products to continue." };
  }

  // 2. Validate current live stock for every cart item
  for (const item of cart.items) {
    if (item.is_out_of_stock || item.exceeds_stock) {
      return {
        error: item.is_out_of_stock
          ? `"${item.product.name}" is currently out of stock. Please remove it before placing your order.`
          : `Requested quantity for "${item.product.name}" is currently unavailable. Please reduce the quantity.`,
      };
    }
  }

  // Format shipping address according to schema.txt expectations:
  // {"full_name","phone","line1","line2","city","state","postal_code","country"}
  const shippingJson = {
    full_name: shippingAddress.full_name,
    phone: shippingAddress.phone,
    line1: shippingAddress.address_line1,
    line2: shippingAddress.address_line2 || null,
    city: shippingAddress.city,
    state: shippingAddress.state,
    postal_code: shippingAddress.postal_code,
    country: shippingAddress.country || "IN",
  };

  const pItems = cart.items.map((it) => ({
    product_id: it.product_id,
    quantity: it.quantity,
  }));

  try {
    if (!isConfigured) {
      // Offline / demo store fallback
      const orderNumber = generateOrderNumber();
      const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const { subtotal, shipping_fee, tax, coupon_discount, bundle_discount, cod_fee, total } = cart;
      const discount = coupon_discount + bundle_discount;

      const demoOrder: OrderDetails = {
        id: orderId,
        user_id: userId,
        order_number: orderNumber,
        status: "pending",
        payment_status: "pending",
        payment_method: "cod",
        razorpay_order_id: null,
        razorpay_payment_id: null,
        razorpay_signature: null,
        subtotal,
        discount,
        shipping_fee: shipping_fee + cod_fee,
        tax,
        total,
        shipping_address: shippingAddress,
        billing_address: useSameBilling ? shippingAddress : billingAddress || shippingAddress,
        placed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        items: cart.items.map((it) => ({
          id: `oi-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          order_id: orderId,
          product_id: it.product_id,
          variant_id: null,
          product_name: it.product.name,
          variant_name: null,
          unit_price: it.unit_price,
          quantity: it.quantity,
          subtotal: it.subtotal,
          image_url: it.product.primary_image,
        })),
        can_cancel: true,
      };

      const ordersStore = getDemoOrdersStore();
      const userOrders = ordersStore.get(userId) || [];
      userOrders.unshift(demoOrder);
      ordersStore.set(userId, userOrders);

      // Clear user cart & offer cookies only after successful order placement
      const cartStore = getDemoCartStore();
      cartStore.delete(userId);
      await clearGuestCartCookies();
      try {
        const cookieStore = await cookies();
        cookieStore.delete("applied_coupon_code");
      } catch {}
      await clearGuestCartCookies();
      try {
        const cookieStore = await cookies();
        cookieStore.delete("applied_coupon_code");
      } catch {}

      safeRevalidate("/cart");
      safeRevalidate("/checkout");
      safeRevalidate("/account/orders");
      safeRevalidate("/my-account/orders");
      safeRevalidate("/", "layout");

      return {
        success: true,
        orderId: demoOrder.id,
        orderNumber: demoOrder.order_number,
      };
    }

    const codNotes = [
      cart.cod_fee > 0 ? `COD Handling Fee: INR ${cart.cod_fee}` : null,
      cart.bundle_discount > 0
        ? `Bundle Savings: INR ${cart.bundle_discount} (${cart.applied_bundles.map((b) => b.bundleName).join(", ")})`
        : null,
    ]
      .filter(Boolean)
      .join(" | ") || null;

    // Call authoritative PostgreSQL place_order() RPC
    const { data: orderData, error: rpcErr } = await (supabase.rpc as any)("place_order", {
      p_items: pItems,
      p_shipping: shippingJson,
      p_payment_method: "cod",
      p_coupon_code: cart.applied_coupon?.code || null,
      p_notes: codNotes,
      p_idempotency_key: input.idempotencyKey || null,
    });

    if (rpcErr || !orderData) {
      console.error("[placeCodOrderAction] place_order RPC error:", rpcErr?.message);
      return { error: rpcErr?.message || "Failed to place order." };
    }

    // Apply server offer adjustments (COD fee, bundle discount, free delivery threshold) cleanly
    if (isSupabaseServiceConfigured() && (cart.cod_fee > 0 || cart.bundle_discount > 0)) {
      try {
        const svc = createServiceClient();
        await svc
          .from("orders")
          .update({
            discount_total: cart.coupon_discount + cart.bundle_discount,
            shipping_fee: cart.shipping_fee,
            total: cart.total,
            cod_fee: cart.cod_fee,
            bundle_discount: cart.bundle_discount,
          } as any)
          .eq("id", orderData.id);
      } catch {
        // Non-fatal if additive columns are not migrated yet
      }
    }

    // Cart is automatically cleared in database:
    await supabase.from("cart_items").delete().eq("user_id", userId);
    await writeAppliedBundlesCookie([]);
    try {
      const cookieStore = await cookies();
      cookieStore.delete("applied_coupon_code");
    } catch {}

    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/account/orders");
    safeRevalidate("/", "layout");

    return {
      success: true,
      orderId: orderData.id,
      orderNumber: orderData.order_number,
    };
  } catch (err: any) {
    return { error: err.message || "An unexpected error occurred while placing your order." };
  }
}

/**
 * Initialize Razorpay order server-side and return safe client payload
 */
export async function createRazorpayOrderAction(input: PlaceOrderInput) {
  const { useSameBilling = true } = input;
  const validated = validateCheckoutAddresses(input);
  if (!validated.ok) {
    return { error: validated.error };
  }
  const { shippingAddress, billingAddress } = validated;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = user?.id || (!isConfigured ? "demo-user-id" : null);

  if (!userId) {
    return { error: "Authentication required to checkout.", requiresAuth: true };
  }

  const cart = await getUserCart(userId, undefined, "razorpay");
  if (cart.items.length === 0) {
    return { error: "Your shopping bag is empty." };
  }

  for (const item of cart.items) {
    if (item.is_out_of_stock || item.exceeds_stock) {
      return {
        error: item.is_out_of_stock
          ? `"${item.product.name}" is currently out of stock. Please remove it before placing your order.`
          : `Requested quantity for "${item.product.name}" is currently unavailable. Please reduce the quantity.`,
      };
    }
  }

  const shippingJson = {
    full_name: shippingAddress.full_name,
    phone: shippingAddress.phone,
    line1: shippingAddress.address_line1,
    line2: shippingAddress.address_line2 || null,
    city: shippingAddress.city,
    state: shippingAddress.state,
    postal_code: shippingAddress.postal_code,
    country: shippingAddress.country || "IN",
  };

  const pItems = cart.items.map((it) => ({
    product_id: it.product_id,
    quantity: it.quantity,
  }));

  try {
    if (!isConfigured) {
      const orderNumber = generateOrderNumber();
      const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const { subtotal, shipping_fee, tax, coupon_discount, bundle_discount, prepaid_discount, total } = cart;
      const discount = coupon_discount + bundle_discount + prepaid_discount;

      const rzpOrder = await createRazorpayOrder({
        amount: Math.round(total * 100),
        currency: "INR",
        receipt: orderNumber,
        notes: {
          order_id: orderId,
          user_id: userId,
        },
      });

      const demoOrder: OrderDetails = {
        id: orderId,
        user_id: userId,
        order_number: orderNumber,
        status: "pending",
        payment_status: "pending",
        payment_method: "online",
        razorpay_order_id: rzpOrder.id,
        razorpay_payment_id: null,
        razorpay_signature: null,
        subtotal,
        discount,
        shipping_fee,
        tax,
        total,
        shipping_address: shippingAddress,
        billing_address: useSameBilling ? shippingAddress : billingAddress || shippingAddress,
        placed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        items: cart.items.map((it) => ({
          id: `oi-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          order_id: orderId,
          product_id: it.product_id,
          variant_id: null,
          product_name: it.product.name,
          variant_name: null,
          unit_price: it.unit_price,
          quantity: it.quantity,
          subtotal: it.subtotal,
          image_url: it.product.primary_image,
        })),
        can_cancel: true,
      };

      const ordersStore = getDemoOrdersStore();
      const userOrders = ordersStore.get(userId) || [];
      userOrders.unshift(demoOrder);
      ordersStore.set(userId, userOrders);

      return {
        success: true,
        orderId: demoOrder.id,
        orderNumber: demoOrder.order_number,
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || getPublicRazorpayKeyId(),
        isTestMode: Boolean(rzpOrder.isTestMode),
        prefill: {
          name: shippingAddress.full_name,
          contact: shippingAddress.phone,
          email: user?.email || "customer@example.com",
        },
      };
    }

    // Validate Razorpay key configuration before placing an order in Supabase
    const rzpEnvCheck = validateRazorpayEnvironment();
    if (!rzpEnvCheck.valid) {
      return {
        error:
          rzpEnvCheck.error ||
          "Razorpay online payment is not properly configured on the server.",
      };
    }

    const prepaidNotes = [
      cart.free_gift_name ? `Prepaid Free Gift: ${cart.free_gift_name}` : null,
      cart.prepaid_discount > 0 ? `Prepaid Extra Savings: INR ${cart.prepaid_discount}` : null,
      cart.bundle_discount > 0
        ? `Bundle Savings: INR ${cart.bundle_discount} (${cart.applied_bundles.map((b) => b.bundleName).join(", ")})`
        : null,
    ]
      .filter(Boolean)
      .join(" | ") || null;

    // 1. Atomically place (or idempotently reuse) pending order with payment_method: 'online'
    const { data: orderData, error: rpcErr } = await (supabase.rpc as any)("place_order", {
      p_items: pItems,
      p_shipping: shippingJson,
      p_payment_method: "online",
      p_coupon_code: cart.applied_coupon?.code || null,
      p_notes: prepaidNotes,
      p_idempotency_key: input.idempotencyKey || null,
    });

    if (rpcErr || !orderData) {
      return { error: rpcErr?.message || "Failed to initialize online order." };
    }

    // Sync server offer engine discounts (prepaid 2% + bundle savings + free gift) onto pending order
    let authoritativeTotal = Number(orderData.total);
    if (
      isSupabaseServiceConfigured() &&
      (cart.prepaid_discount > 0 || cart.bundle_discount > 0 || cart.free_gift_name)
    ) {
      try {
        const svc = createServiceClient();
        await svc
          .from("orders")
          .update({
            discount_total: cart.coupon_discount + cart.bundle_discount + cart.prepaid_discount,
            shipping_fee: cart.shipping_fee,
            total: cart.total,
            prepaid_discount: cart.prepaid_discount,
            bundle_discount: cart.bundle_discount,
            free_gift_name: cart.free_gift_name,
          } as any)
          .eq("id", orderData.id);
        authoritativeTotal = cart.total;
      } catch {
        // If additive columns aren't migrated yet, keep RPC total consistent
      }
    }

    // 2. Call begin_online_payment RPC
    const { data: paySession, error: payErr } = await (supabase.rpc as any)("begin_online_payment", {
      p_order_id: orderData.id,
    });

    if (payErr || paySession?.ok === false) {
      return {
        error:
          payErr?.message ||
          paySession?.error ||
          "Failed to begin online payment session.",
      };
    }

    let rzpOrderId = paySession?.razorpay_order_id;
    let isMockOrder = false;
    const amountMinor = Math.round(authoritativeTotal * 100);

    if (amountMinor < 100) {
      return { error: "Minimum payable amount for online Razorpay checkout is ₹1.00 (100 paise)." };
    }

    if (!rzpOrderId) {
      let rzpOrder;
      try {
        rzpOrder = await createRazorpayOrder({
          amount: amountMinor,
          currency: "INR",
          receipt: orderData.order_number,
          notes: {
            order_id: orderData.id,
            user_id: userId,
          },
          requireConfigured: true,
        });
      } catch (rzpErr: any) {
        // Clean up newly created unattached pending order so failed Razorpay order init does not lock inventory
        try {
          await (supabase.rpc as any)("cancel_my_order", {
            p_order_id: orderData.id,
            p_reason: "Razorpay order initialization failed",
          });
        } catch {
          // Best-effort cleanup
        }
        return {
          error:
            rzpErr?.message ||
            "Failed to create Razorpay payment order. Please verify Razorpay API keys.",
        };
      }

      rzpOrderId = rzpOrder.id;
      isMockOrder = Boolean(rzpOrder.isTestMode);

      // Attach razorpay order in database payments table (requires service_role in strict schema)
      const rpcClient = isSupabaseServiceConfigured()
        ? createServiceClient()
        : supabase;

      const { error: attachErr } = await (rpcClient.rpc as any)(
        "attach_razorpay_order",
        {
          p_order_id: orderData.id,
          p_rzp_order_id: rzpOrderId,
          p_amount_minor: amountMinor,
        }
      );

      if (attachErr) {
        console.error(
          "[createRazorpayOrderAction] attach_razorpay_order error:",
          attachErr.message
        );
        return {
          error:
            "Unable to link Razorpay payment order in the database. Ensure SUPABASE_SERVICE_ROLE_KEY is configured in server environment variables.",
        };
      }
    }

    return {
      success: true,
      orderId: orderData.id,
      orderNumber: orderData.order_number,
      razorpayOrderId: rzpOrderId,
      amount: amountMinor,
      currency: "INR",
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || getPublicRazorpayKeyId(),
      mode: rzpEnvCheck.mode,
      isTestMode: isMockOrder,
      prefill: {
        name: shippingAddress.full_name,
        contact: shippingAddress.phone,
        email: user?.email || "customer@example.com",
      },
    };
  } catch (err: any) {
    return { error: err.message || "Failed to create online payment session." };
  }
}

/**
 * Verifies Razorpay payment signature server-side and confirms the order
 */
export async function verifyRazorpayPaymentAction(input: VerifyPaymentInput) {
  const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = input;

  if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return { error: "Missing required payment verification details." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = user?.id || (!isConfigured ? "demo-user-id" : null);

  if (!userId) {
    return { error: "Authentication required." };
  }

  try {
    if (!isConfigured) {
      const ordersStore = getDemoOrdersStore();
      const userOrders = ordersStore.get(userId) || [];
      const order = userOrders.find((o) => o.id === orderId);

      if (!order) {
        return { error: "Order not found." };
      }

      const isValid = verifyRazorpaySignature({
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      });

      if (!isValid) {
        order.payment_status = "failed";
        return { error: "Payment signature verification failed. Tampered payment data rejected." };
      }

      order.payment_status = "paid";
      order.status = "in_progress" as any;
      order.razorpay_payment_id = razorpayPaymentId;
      order.razorpay_signature = razorpaySignature;
      order.can_cancel = false;

      const cartStore = getDemoCartStore();
      cartStore.delete(userId);
      await clearGuestCartCookies();
      try {
        const cookieStore = await cookies();
        cookieStore.delete("applied_coupon_code");
      } catch {}

      safeRevalidate("/cart");
      safeRevalidate("/checkout");
      safeRevalidate("/account/orders");
      safeRevalidate(`/account/orders/${orderId}`);
      safeRevalidate("/my-account/orders");
      safeRevalidate(`/my-account/orders/${orderId}`);
      safeRevalidate("/", "layout");

      return {
        success: true,
        orderId: order.id,
        orderNumber: order.order_number,
      };
    }

    // 1. Fetch order from database
    const { data: order, error: fetchErr } = await supabase
      .from("orders")
      .select("id, order_number, user_id, status, payment_status, total")
      .eq("id", orderId)
      .eq("user_id", userId)
      .single();

    if (fetchErr || !order) {
      return { error: "Order not found or unauthorized." };
    }

    // 2. Cryptographic signature check
    const isValidSignature = verifyRazorpaySignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!isValidSignature) {
      return {
        error: "Payment verification failed: Invalid cryptographic signature. Transaction rejected.",
      };
    }

    // Idempotency: if webhook already confirmed this order as paid, clear cart and return success cleanly
    if (order.payment_status === "paid") {
      await supabase.from("cart_items").delete().eq("user_id", userId);
      safeRevalidate("/cart");
      safeRevalidate("/checkout");
      safeRevalidate("/account/orders");
      safeRevalidate(`/account/orders/${orderId}`);
      safeRevalidate("/my-account/orders");
      safeRevalidate(`/my-account/orders/${orderId}`);
      safeRevalidate("/", "layout");
      return {
        success: true,
        orderId: order.id,
        orderNumber: order.order_number,
      };
    }

    // 3. Record capture event in ledger via apply_payment_event RPC (service_role preferred)
    const amountMinor = Math.round(Number(order.total) * 100);
    const rpcClient = isSupabaseServiceConfigured()
      ? createServiceClient()
      : supabase;

    const { data: eventRes, error: eventErr } = await (rpcClient.rpc as any)(
      "apply_payment_event",
      {
        p_provider: "razorpay",
        p_event_id: `client:${razorpayPaymentId}`,
        p_event_type: "payment.captured",
        p_provider_order_id: razorpayOrderId,
        p_provider_payment_id: razorpayPaymentId,
        p_amount_minor: amountMinor,
        p_currency: "INR",
        p_raw: { client_verified: true, razorpay_signature: razorpaySignature },
        p_method: "online",
        p_error_code: null,
        p_error_description: null,
        p_parent_payment_id: null,
        p_order_id: order.id,
      }
    );

    if (eventErr) {
      console.error("[verifyRazorpayPaymentAction] apply_payment_event error:", eventErr.message);
      return {
        error:
          "Payment signature verified, but updating the database order failed. Ensure SUPABASE_SERVICE_ROLE_KEY is configured and check server logs.",
      };
    }

    if (eventRes?.needs_refund) {
      return {
        error:
          "Payment was received after the order payment window expired or was cancelled. Please contact support for a refund.",
      };
    }

    // Clear cart strictly after verified payment & confirmed DB order
    await supabase.from("cart_items").delete().eq("user_id", userId);
    await writeAppliedBundlesCookie([]);
    try {
      const cookieStore = await cookies();
      cookieStore.delete("applied_coupon_code");
    } catch {}

    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/account/orders");
    safeRevalidate(`/account/orders/${orderId}`);
    safeRevalidate("/", "layout");

    return {
      success: true,
      orderId: order.id,
      orderNumber: order.order_number,
    };
  } catch (err: any) {
    return { error: err.message || "Payment verification encountered an unexpected error." };
  }
}

/**
 * Records a failed Razorpay payment attempt without marking order paid or clearing the cart
 */
export async function recordFailedRazorpayPaymentAction(input: RecordFailedPaymentInput) {
  const { orderId, razorpayOrderId, razorpayPaymentId, errorCode, errorDescription } = input;
  if (!orderId || !razorpayOrderId) return { ok: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  const userId = user?.id || (!isConfigured ? "demo-user-id" : null);
  if (!userId) return { ok: false };

  if (!isConfigured) {
    const ordersStore = getDemoOrdersStore();
    const userOrders = ordersStore.get(userId) || [];
    const order = userOrders.find((o) => o.id === orderId);
    if (order && order.payment_status !== "paid") {
      order.payment_status = "failed";
    }
    return { ok: true };
  }

  try {
    const { data: order } = await supabase
      .from("orders")
      .select("id, user_id, total, payment_status")
      .eq("id", orderId)
      .eq("user_id", userId)
      .single();

    if (!order || order.payment_status === "paid") {
      return { ok: false };
    }

    const rpcClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
    const attemptId = razorpayPaymentId || `failed_${Date.now()}`;

    await (rpcClient.rpc as any)("apply_payment_event", {
      p_provider: "razorpay",
      p_event_id: `client_fail:${attemptId}`,
      p_event_type: "payment.failed",
      p_provider_order_id: razorpayOrderId,
      p_provider_payment_id: attemptId,
      p_amount_minor: Math.round(Number(order.total) * 100),
      p_currency: "INR",
      p_raw: {
        client_reported_failure: true,
        error_code: errorCode || null,
        error_description: errorDescription || null,
      },
      p_method: "online",
      p_error_code: errorCode || "PAYMENT_FAILED",
      p_error_description: errorDescription || "Payment failed at Razorpay gateway",
      p_parent_payment_id: null,
      p_order_id: order.id,
    });
  } catch {
    // Non-fatal telemetry; cart and pending order stay intact for retry
  }

  return { ok: true };
}
