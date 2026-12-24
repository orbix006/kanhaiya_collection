"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  Truck,
  AlertCircle,
  Sparkles,
  Loader2,
  CheckCircle2,
  Tag,
} from "lucide-react";
import type { CartSummary, CartItemWithDetails } from "@/lib/data/cart";
import {
  updateCartQuantityAction,
  removeCartItemAction,
  clearCartAction,
  applyCouponAction,
  removeCouponAction,
} from "@/app/(public)/cart/actions";
import { useI18n } from "@/lib/i18n/client";
import { trackOfferEvent } from "@/lib/analytics/events";
import rawOffersConfig from "@/config/offers.json";
import { computeOrderTotals, type OffersConfig } from "@/lib/offers/engine";

interface CartViewProps {
  initialCart: CartSummary;
}

export function CartView({ initialCart }: CartViewProps) {
  const router = useRouter();
  const { t } = useI18n();
  const [cart, setCart] = useState<CartSummary>(initialCart);
  const cartRef = useRef<CartSummary>(initialCart);
  const confirmedCartRef = useRef<CartSummary>(initialCart);
  const qtyTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const qtySeqRef = useRef<Record<string, number>>({});

  useEffect(() => {
    setCart(initialCart);
    cartRef.current = initialCart;
    confirmedCartRef.current = initialCart;
  }, [initialCart]);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    return () => {
      Object.values(qtyTimersRef.current).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    if (
      cart.free_delivery_enabled &&
      (cart.free_shipping_threshold ?? 0) > 0 &&
      cart.items.length > 0 &&
      cart.amount_for_free_shipping === 0
    ) {
      trackOfferEvent(
        "free_delivery_reached",
        {
          threshold: cart.free_shipping_threshold ?? undefined,
          subtotal: cart.subtotal,
          source: "cart_view",
        },
        { oncePerKey: String(cart.free_shipping_threshold) }
      );
    }
  }, [cart.free_delivery_enabled, cart.items.length, cart.amount_for_free_shipping, cart.free_shipping_threshold, cart.subtotal]);
  const [isPending, startTransition] = useTransition();
  const [syncingIds, setSyncingIds] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  const dispatchCartEvent = useCallback(
    (newCount: number, itemsMapPatch?: Record<string, number>) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("cart:updated", {
            detail: { count: newCount, skipRefresh: true, itemsMapPatch },
          })
        );
      }
    },
    []
  );

  const recalculateCartSnapshot = useCallback(
    (prev: CartSummary, updatedItems: CartItemWithDetails[]): CartSummary => {
      const subtotal = updatedItems.reduce((acc, it) => acc + it.subtotal, 0);
      const pricing = computeOrderTotals({
        subtotal,
        couponCode: prev.applied_coupon?.code || null,
        bundleDiscount: prev.bundle_discount || 0,
        hasItems: updatedItems.length > 0,
        config: {
          ...(rawOffersConfig as OffersConfig),
          freeDeliveryEnabled: prev.free_delivery_enabled,
          freeDeliveryThreshold: prev.free_shipping_threshold,
        },
      });
      const total = Math.max(
        0,
        subtotal - pricing.bundleDiscount - pricing.couponDiscount + pricing.shippingFee
      );

      return {
        ...prev,
        items: updatedItems,
        item_count: updatedItems.reduce((acc, it) => acc + it.quantity, 0),
        distinct_count: updatedItems.length,
        subtotal,
        discount: pricing.couponDiscount,
        coupon_discount: pricing.couponDiscount,
        bundle_discount: pricing.bundleDiscount,
        shipping_fee: pricing.shippingFee,
        total,
        eligible_coupons: pricing.eligibleCoupons,
        free_delivery_enabled: pricing.freeDelivery.enabled,
        free_shipping_threshold: pricing.freeDelivery.threshold,
        amount_for_free_shipping: pricing.freeDelivery.amountRemaining,
        free_delivery_progress: pricing.freeDelivery.progressPercent,
        free_delivery_qualified: pricing.freeDelivery.qualified,
        has_out_of_stock: updatedItems.some((it) => it.is_out_of_stock),
        has_stock_exceeded: updatedItems.some((it) => it.exceeds_stock),
      };
    },
    []
  );

  const handleUpdateQuantity = (item: CartItemWithDetails, newQty: number) => {
    if (newQty < 1 || newQty > 20 || item.is_out_of_stock) return;
    setErrorMessage(null);

    const prevConfirmed = confirmedCartRef.current;

    // 1. Immediate synchronous UI & totals update (<5ms)
    const nextCart = recalculateCartSnapshot(
      cartRef.current,
      cartRef.current.items.map((it) =>
        it.id === item.id
          ? {
              ...it,
              quantity: newQty,
              subtotal: it.unit_price * newQty,
              exceeds_stock: false,
            }
          : it
      )
    );
    cartRef.current = nextCart;
    setCart(nextCart);
    dispatchCartEvent(nextCart.item_count, { [item.product_id]: newQty });

    // 2. Coalesce rapid +/- clicks into one background Supabase sync
    if (qtyTimersRef.current[item.id]) {
      clearTimeout(qtyTimersRef.current[item.id]);
    }
    const seq = (qtySeqRef.current[item.id] || 0) + 1;
    qtySeqRef.current[item.id] = seq;

    qtyTimersRef.current[item.id] = setTimeout(async () => {
      delete qtyTimersRef.current[item.id];
      setSyncingIds((prev) => ({ ...prev, [item.id]: true }));
      try {
        const res = await updateCartQuantityAction({
          cartItemId: item.id,
          quantity: newQty,
        });

        if (qtySeqRef.current[item.id] !== seq) return;

        if (res?.error) {
          cartRef.current = prevConfirmed;
          setCart(prevConfirmed);
          dispatchCartEvent(prevConfirmed.item_count, {
            [item.product_id]:
              prevConfirmed.items.find((it) => it.id === item.id)?.quantity || 0,
          });
          setErrorMessage(res.error);
        } else if (res?.success) {
          confirmedCartRef.current = cartRef.current;
          if (typeof res.newCartCount === "number") {
            dispatchCartEvent(res.newCartCount);
          }
        }
      } catch {
        if (qtySeqRef.current[item.id] !== seq) return;
        cartRef.current = prevConfirmed;
        setCart(prevConfirmed);
        dispatchCartEvent(prevConfirmed.item_count, {
          [item.product_id]:
            prevConfirmed.items.find((it) => it.id === item.id)?.quantity || 0,
        });
        setErrorMessage("Failed to sync quantity update. Previous quantity restored.");
      } finally {
        if (qtySeqRef.current[item.id] === seq) {
          setSyncingIds((prev) => {
            const copy = { ...prev };
            delete copy[item.id];
            return copy;
          });
        }
      }
    }, 220);
  };

  const handleRemoveItem = (itemId: string) => {
    setErrorMessage(null);
    if (qtyTimersRef.current[itemId]) {
      clearTimeout(qtyTimersRef.current[itemId]);
      delete qtyTimersRef.current[itemId];
    }
    const seq = (qtySeqRef.current[itemId] || 0) + 1;
    qtySeqRef.current[itemId] = seq;

    const prevConfirmed = confirmedCartRef.current;
    const removedItem = cartRef.current.items.find((it) => it.id === itemId);

    // Immediate optimistic removal
    const nextCart = recalculateCartSnapshot(
      cartRef.current,
      cartRef.current.items.filter((it) => it.id !== itemId)
    );
    cartRef.current = nextCart;
    setCart(nextCart);
    if (removedItem) {
      dispatchCartEvent(nextCart.item_count, { [removedItem.product_id]: 0 });
    }

    setSyncingIds((prev) => ({ ...prev, [itemId]: true }));
    void (async () => {
      try {
        const res = await removeCartItemAction(
          itemId,
          removedItem?.product_id,
          (removedItem as any)?.variant_id ?? null
        );
        if (res?.error) {
          cartRef.current = prevConfirmed;
          setCart(prevConfirmed);
          if (removedItem) {
            dispatchCartEvent(prevConfirmed.item_count, {
              [removedItem.product_id]: removedItem.quantity,
            });
          }
          setErrorMessage(res.error);
        } else if (res?.success) {
          confirmedCartRef.current = cartRef.current;
          if (typeof res.newCartCount === "number") {
            dispatchCartEvent(res.newCartCount);
          }
          if (removedItem && typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("cart:seva-basket", {
                detail: {
                  mode: "removed",
                  productId: removedItem.product_id,
                  variantId: (removedItem as any)?.variant_id ?? null,
                  productName: removedItem.product.name,
                  productImage: removedItem.product.primary_image || null,
                  sizeLabel: removedItem.variant?.variant_name || null,
                  removedQty: removedItem.quantity,
                },
              })
            );
          }
        }
      } catch {
        cartRef.current = prevConfirmed;
        setCart(prevConfirmed);
        if (removedItem) {
          dispatchCartEvent(prevConfirmed.item_count, {
            [removedItem.product_id]: removedItem.quantity,
          });
        }
        setErrorMessage("Failed to remove item. Please try again.");
      } finally {
        setSyncingIds((prev) => {
          const copy = { ...prev };
          delete copy[itemId];
          return copy;
        });
      }
    })();
  };

  const handleClearCart = () => {
    if (!confirm("Are you sure you want to empty your shopping cart?")) return;
    setErrorMessage(null);

    startTransition(async () => {
      const res = await clearCartAction();
      if (res?.error) {
        setErrorMessage(res.error);
      } else {
        dispatchCartEvent(0);
        setCart((prev) => ({
          ...prev,
          items: [],
          item_count: 0,
          distinct_count: 0,
          subtotal: 0,
          shipping_fee: 0,
          discount: 0,
          coupon_discount: 0,
          bundle_discount: 0,
          applied_bundles: [],
          prepaid_discount: 0,
          cod_fee: 0,
          tax: 0,
          total: 0,
          has_out_of_stock: false,
          has_stock_exceeded: false,
          free_delivery_enabled: prev.free_delivery_enabled,
          free_shipping_threshold: prev.free_shipping_threshold,
          amount_for_free_shipping: prev.free_delivery_enabled
            ? Number(prev.free_shipping_threshold || 0)
            : 0,
          free_delivery_progress: 0,
          free_delivery_qualified: false,
        }));
        router.refresh();
      }
    });
  };

  const applyCodeDirect = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setIsApplyingCoupon(true);
    setCouponError(null);
    setCouponSuccess(null);

    const res = await applyCouponAction(clean);
    setIsApplyingCoupon(false);

    if (res.error) {
      setCouponError(res.error);
    } else if (res.success) {
      setCouponSuccess(res.message || "Coupon applied!");
      setCouponCodeInput("");
      trackOfferEvent("coupon_applied", {
        code: clean,
        discount: res.discount || 0,
        subtotal: cart.subtotal,
        source: "cart_view",
      });
      router.refresh();
    }
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await applyCodeDirect(couponCodeInput);
  };

  const handleRemoveCoupon = async () => {
    setIsApplyingCoupon(true);
    setCouponError(null);
    setCouponSuccess(null);

    const res = await removeCouponAction();
    setIsApplyingCoupon(false);
    if (res.success) {
      setCouponSuccess("Coupon removed.");
      router.refresh();
    }
  };

  if (cart.items.length === 0) {
    return (
      <div className="container mx-auto max-w-4xl px-4 py-16 sm:py-24 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-6 shadow-xs">
          <ShoppingBag className="h-10 w-10" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
          Your Shopping Bag is Empty
        </h1>
        <p className="mt-3 text-base text-muted-foreground max-w-md mx-auto">
          Explore our handcrafted textiles, bespoke menswear, and royal sarees to find something extraordinary.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            href="/shop"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3.5 text-sm font-semibold text-primary-foreground shadow-md hover:bg-primary/90 transition-all hover:scale-[1.02]"
          >
            <span>Explore Collections</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/shop?sort=featured"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-3.5 text-sm font-semibold text-foreground hover:bg-muted transition-colors"
          >
            <span>View Top Sellers</span>
          </Link>
        </div>
      </div>
    );
  }

  const hasFreeDeliveryMeter =
    Boolean(cart.free_delivery_enabled) &&
    typeof cart.free_shipping_threshold === "number" &&
    cart.free_shipping_threshold > 0;
  const freeShippingProgress = hasFreeDeliveryMeter
    ? cart.free_delivery_progress ??
      Math.min(
        100,
        Math.round((cart.subtotal / Number(cart.free_shipping_threshold || 1)) * 100)
      )
    : 0;

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8 sm:py-12 sm:px-6 lg:px-8">
      {/* Title & Micro Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-3">
            <span>{t("cart.shoppingBag")}</span>
            <span className="text-sm font-medium px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
              {cart.item_count === 1
                ? t("cart.itemsSelectedOne", { count: cart.item_count })
                : t("cart.itemsSelectedMany", { count: cart.item_count })}
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            {t("cart.bagSubtitle")}
          </p>
        </div>

        <button
          type="button"
          onClick={handleClearCart}
          disabled={isPending}
          className="self-start sm:self-auto text-xs font-semibold text-muted-foreground hover:text-destructive flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border/80 hover:border-destructive/30 hover:bg-destructive/5 transition-colors disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{t("cart.emptyBagBtn")}</span>
        </button>
      </div>

      {/* Free Shipping Progress Meter (only shown when enabled in DB store_settings) */}
      {hasFreeDeliveryMeter && (
      <div className="mt-6 p-4 rounded-2xl bg-card border border-border/80 shadow-xs">
        <div className="flex items-center justify-between text-xs sm:text-sm font-medium mb-2">
          <span className="flex items-center gap-2 text-foreground">
            <Truck className="h-4 w-4 text-primary" />
            {cart.amount_for_free_shipping === 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                {t("cart.qualifiedFreeDelivery")}
              </span>
            ) : (
              <span>
                {t("cart.addMoreFreeDelivery", {
                  amount: cart.amount_for_free_shipping.toLocaleString("en-IN"),
                })}
              </span>
            )}
          </span>
          <span className="text-xs text-muted-foreground font-semibold">
            {freeShippingProgress}%
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full transition-all duration-500 rounded-full ${
              cart.amount_for_free_shipping === 0
                ? "bg-emerald-500"
                : "bg-primary"
            }`}
            style={{ width: `${freeShippingProgress}%` }}
          />
        </div>
      </div>
      )}

      {/* Error alert if any */}
      {errorMessage && (
        <div className="mt-6 p-4 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Unable to update cart</p>
            <p className="text-xs mt-0.5 opacity-90">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Stock warning banner */}
      {(cart.has_out_of_stock || cart.has_stock_exceeded) && (
        <div className="mt-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-sm flex items-start gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Inventory Alert</p>
            <p className="text-xs mt-0.5">
              Some items in your cart have exceeded available inventory. Please adjust quantities before proceeding to checkout.
            </p>
          </div>
        </div>
      )}

      {/* Main Cart Grid */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Cart Items List */}
        <div className="lg:col-span-8 space-y-4">
          {cart.items.map((item) => {
            const isSyncing = Boolean(syncingIds[item.id]);
            const isAtMaxLimit = item.is_out_of_stock || item.quantity >= 20;

            return (
              <div
                key={item.id}
                className={`p-4 sm:p-5 rounded-2xl bg-card border transition-all ${
                  item.exceeds_stock || item.is_out_of_stock
                    ? "border-destructive/40 bg-destructive/5"
                    : "border-border hover:border-border/80 shadow-xs"
                }`}
              >
                <div className="flex gap-4 sm:gap-6">
                  {/* Thumbnail */}
                  <Link
                    href={`/shop/product/${item.product.slug}`}
                    className="relative h-24 w-20 sm:h-32 sm:w-28 shrink-0 rounded-xl overflow-hidden bg-muted border border-border/50 group"
                  >
                    {item.product.primary_image ? (
                      <Image
                        src={item.product.primary_image}
                        alt={item.product.name}
                        fill
                        className="object-cover object-center group-hover:scale-105 transition-transform"
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground text-xs">
                        No image
                      </div>
                    )}
                  </Link>

                  {/* Details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/shop/product/${item.product.slug}`}
                          className="font-bold text-sm sm:text-base text-foreground hover:text-primary transition-colors line-clamp-2"
                        >
                          {item.product.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          disabled={isSyncing}
                          className="text-muted-foreground hover:text-destructive p-1 rounded-lg hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Variant details */}
                      {item.variant && (
                        <p className="mt-1 text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
                          <span>{item.variant.variant_name}</span>
                        </p>
                      )}

                      {/* Stock availability badge (strictly In Stock / Out of Stock) */}
                      <div className="mt-2 flex items-center gap-2">
                        {item.is_out_of_stock ? (
                          <span className="text-[11px] font-bold text-destructive px-2 py-0.5 rounded-full bg-destructive/10">
                            Out of Stock
                          </span>
                        ) : item.exceeds_stock ? (
                          <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full bg-amber-500/10">
                            Selected quantity exceeds available stock
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            In Stock
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Pricing and Quantity Bar */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/50">
                      {/* Quantity Stepper */}
                      <div className="flex items-center gap-2">
                        <div className="flex items-center rounded-xl border border-border bg-background shadow-2xs">
                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item, item.quantity - 1)}
                            disabled={item.quantity <= 1}
                            className="h-8 w-8 flex items-center justify-center text-foreground hover:bg-muted transition-colors disabled:opacity-30 rounded-l-xl cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-10 text-center text-xs font-bold text-foreground tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item, item.quantity + 1)}
                            disabled={isAtMaxLimit}
                            className="h-8 w-8 flex items-center justify-center text-foreground hover:bg-muted transition-colors disabled:opacity-30 rounded-r-xl cursor-pointer"
                            title={isAtMaxLimit ? "Maximum quantity reached" : "Increase quantity"}
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {isSyncing && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary/70" />}
                      </div>

                      {/* Item Total */}
                      <div className="text-right">
                        <div className="text-base font-extrabold text-foreground">
                          ₹{item.subtotal.toLocaleString("en-IN")}
                        </div>
                        {item.quantity > 1 && (
                          <div className="text-[11px] text-muted-foreground">
                            ₹{item.unit_price.toLocaleString("en-IN")} each
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Order Summary Sidebar */}
        <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
          <div className="p-6 rounded-3xl bg-card border border-border shadow-md space-y-5">
            <h2 className="text-lg font-bold tracking-tight text-foreground border-b border-border pb-3">
              {t("cart.orderSummary")}
            </h2>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>{t("cart.subtotalItems", { count: cart.item_count })}</span>
                <span className="font-semibold text-foreground">
                  ₹{cart.subtotal.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span>{t("cart.shippingFee")}</span>
                  {cart.shipping_fee === 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-emerald-500/10 text-emerald-600">
                      {t("cart.freeShipping")}
                    </span>
                  )}
                </span>
                <span className="font-semibold text-foreground">
                  {cart.shipping_fee === 0 ? "₹0" : `₹${cart.shipping_fee}`}
                </span>
              </div>

              {cart.bundle_discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                  <span className="flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Bundle Kit Savings</span>
                  </span>
                  <span className="font-semibold">
                    -₹{cart.bundle_discount.toLocaleString("en-IN")}
                  </span>
                </div>
              )}

              {cart.discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                  <span className="flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" />
                    <span>{t("cart.couponDiscount")} {cart.applied_coupon ? `(${cart.applied_coupon.code})` : ""}</span>
                  </span>
                  <span className="font-semibold">-₹{cart.discount.toLocaleString("en-IN")}</span>
                </div>
              )}

              {cart.free_gift_name && (
                <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 px-3 py-2 text-[11px] text-[#5C3A1B] space-y-0.5">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#9E2A47]" />
                    <span>{cart.free_gift_headline}</span>
                  </p>
                  <p className="text-[11px] text-[#261A14]">
                    {cart.free_gift_name}
                    {cart.prepaid_extra_percent > 0 ? ` + Extra ${cart.prepaid_extra_percent}% off` : ""} at checkout.
                  </p>
                </div>
              )}

              <div className="flex justify-between text-muted-foreground">
                <span>{t("cart.taxesGst")}</span>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {t("cart.inclusiveGst")}
                </span>
              </div>

              {/* Coupon Application Box */}
              <div className="pt-2 pb-1 border-t border-border/60">
                {cart.applied_coupon ? (
                  <div className="p-3 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Tag className="h-4 w-4 text-primary shrink-0" />
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-xs text-primary block truncate">
                          {cart.applied_coupon.code}
                        </span>
                        <span className="text-[10px] text-muted-foreground block truncate">
                          {cart.applied_coupon.description || `₹${cart.discount.toLocaleString("en-IN")} savings unlocked`}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      disabled={isApplyingCoupon}
                      className="text-[11px] font-bold text-destructive hover:underline shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="space-y-1.5">
                    <label htmlFor="cart-coupon-input" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-primary" />
                      <span>{t("cart.haveCoupon")}</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="cart-coupon-input"
                        type="text"
                        placeholder="e.g. KANHA5 / KANHA10"
                        value={couponCodeInput}
                        onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                        className="flex-1 h-9 px-3 rounded-xl border border-input bg-background text-xs uppercase font-mono tracking-wider focus:outline-hidden focus:border-primary"
                      />
                      <button
                        type="submit"
                        disabled={isApplyingCoupon || !couponCodeInput.trim()}
                        className="h-9 px-3.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 disabled:opacity-50 transition-colors shadow-2xs cursor-pointer flex items-center justify-center gap-1"
                      >
                        {isApplyingCoupon ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("cart.apply")}
                      </button>
                    </div>

                    {/* Eligible Tappable Coupon Ladder Chips */}
                    {Array.isArray(cart.eligible_coupons) && cart.eligible_coupons.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          {cart.eligible_coupons.map((chip) =>
                            chip.eligible ? (
                              <button
                                key={chip.code}
                                type="button"
                                disabled={isApplyingCoupon}
                                onClick={() => void applyCodeDirect(chip.code)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#FAF4E8] hover:bg-[#F5E7C6] border border-[#9E2A47]/40 px-2.5 py-1 text-[11px] font-semibold text-[#2C1810] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Tag className="h-3 w-3 text-[#9E2A47]" />
                                <span>Apply {chip.code}</span>
                                <span className="text-[10px] text-[#9E2A47]">({chip.percent}% off)</span>
                              </button>
                            ) : (
                              <button
                                key={chip.code}
                                type="button"
                                disabled={isApplyingCoupon}
                                onClick={() => void applyCodeDirect(chip.code)}
                                title={chip.description}
                                className="inline-flex items-center gap-1 rounded-full bg-muted/60 hover:bg-muted border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                              >
                                <span>{chip.code}</span>
                                <span className="text-[10px]">
                                  (+₹{chip.amountNeeded.toLocaleString("en-IN")} for {chip.percent}%)
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    )}

                    {couponError && (
                      <p className="text-[11px] font-medium text-destructive mt-1">{couponError}</p>
                    )}
                    {couponSuccess && (
                      <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mt-1">{couponSuccess}</p>
                    )}
                  </form>
                )}
              </div>

              <div className="pt-3 border-t border-border flex justify-between items-baseline">
                <span className="text-base font-bold text-foreground">{t("cart.totalAmount")}</span>
                <span className="text-2xl font-black text-primary tracking-tight">
                  ₹{cart.total.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {/* Checkout CTA */}
            <Link
              href={cart.has_out_of_stock || cart.has_stock_exceeded ? "#" : "/checkout"}
              aria-disabled={cart.has_out_of_stock || cart.has_stock_exceeded}
              className={`w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold shadow-md transition-all ${
                cart.has_out_of_stock || cart.has_stock_exceeded
                  ? "bg-muted text-muted-foreground cursor-not-allowed opacity-60"
                  : "bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-[1.01]"
              }`}
            >
              <span>{t("cart.proceedToCheckout")}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
