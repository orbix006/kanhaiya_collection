"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { X, ShoppingBag, Plus, Minus, Trash2, ArrowRight, Loader2, Tag } from "lucide-react";
import { useCart } from "@/components/cart/cart-context";
import { useI18n } from "@/lib/i18n/client";

export function CartDrawer() {
  const { t } = useI18n();
  const [mounted, setMounted] = useState(false);
  const {
    isDrawerOpen,
    closeDrawer,
    cartDetails,
    cartCount,
    isDrawerLoading,
    incrementItem,
    decrementItem,
    removeItem,
    isBusy,
    removeCoupon,
  } = useCart();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isDrawerOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeDrawer();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDrawerOpen, closeDrawer]);

  const items = cartDetails?.items || [];
  const totalAmount = Number(cartDetails?.total ?? cartDetails?.subtotal ?? 0);
  const threshold = Number(cartDetails?.free_shipping_threshold ?? 0);
  const isFreeDeliveryEnabled = Boolean(
    cartDetails?.free_delivery_enabled && threshold > 0
  );
  const amountForFree = isFreeDeliveryEnabled
    ? Number(
        cartDetails?.amount_for_free_shipping ??
          Math.max(0, threshold - Number(cartDetails?.subtotal ?? 0))
      )
    : 0;
  const progressPercent = isFreeDeliveryEnabled
    ? Number(
        cartDetails?.free_delivery_progress ??
          Math.min(100, Math.round((Number(cartDetails?.subtotal ?? 0) / threshold) * 100))
      )
    : 0;

  if (!mounted) return null;

  return createPortal(
    <div
      aria-hidden={!isDrawerOpen}
      className={`fixed inset-0 z-[110] transition-visibility duration-300 ${
        isDrawerOpen ? "visible pointer-events-auto" : "invisible pointer-events-none"
      }`}
    >
      {/* Backdrop Overlay */}
      <div
        onClick={closeDrawer}
        className={`absolute inset-0 bg-[#1C120C]/45 backdrop-blur-[2px] transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isDrawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Slide-in Drawer Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t("cart.shoppingBag")}
        className={`absolute top-0 right-0 h-full w-full max-w-md bg-[#FFFFFF] border-l border-[#E6D8C0] shadow-[0_24px_60px_rgba(59,36,22,0.25)] flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isDrawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E6D8C0] flex items-center justify-between bg-[#FFFFFF]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-[#E6D8C0] border border-[#E6D8C0] flex items-center justify-center text-[#9E2A47]">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#2C1810]">
                {t("cart.shoppingBag")}
              </h2>
              <p className="text-[11px] text-[#261A14] font-sans">
                {cartCount === 1
                  ? t("cart.itemsSelectedOne", { count: cartCount })
                  : t("cart.itemsSelectedMany", { count: cartCount })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeDrawer}
            aria-label={t("cart.closeBag")}
            className="h-9 w-9 rounded-full border border-[#E6D8C0] bg-white hover:bg-[#E6D8C0] text-[#2C1810] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Free Delivery Progress Bar in Mini-Cart (only when enabled with DB threshold > 0) */}
        {items.length > 0 && isFreeDeliveryEnabled && (
          <div className="px-5 py-3 border-b border-[#E6D8C0] bg-[#FAF4E8]/80 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#2C1810]">
              <span>
                {amountForFree === 0
                  ? t("cart.qualifiedFreeDelivery")
                  : t("cart.addMoreFreeDelivery", {
                      amount: amountForFree.toLocaleString("en-IN"),
                    })}
              </span>
              <span className="text-[11px] font-bold text-[#9E2A47] shrink-0">
                {progressPercent}%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#E6D8C0] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  amountForFree === 0 ? "bg-emerald-600" : "bg-[#9E2A47]"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
              />
            </div>
          </div>
        )}

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {isDrawerLoading && items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-[#261A14] gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-[#9E2A47]" />
              <span className="text-xs font-medium">{t("cart.loadingBag")}</span>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4 space-y-3">
              <div className="h-14 w-14 rounded-full bg-[#E6D8C0] border border-[#E6D8C0] flex items-center justify-center text-[#9E2A47]/70">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="font-serif text-lg font-medium text-[#2C1810]">
                {t("cart.emptyTitle")}
              </p>
              <p className="text-xs text-[#261A14] max-w-xs leading-relaxed">
                {t("cart.emptyDescription")}
              </p>
              <Link
                href="/shop"
                onClick={closeDrawer}
                className="mt-2 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#2C1810] text-white text-xs font-semibold hover:bg-[#3E2216] transition-colors"
              >
                <span>{t("cart.browseOfferings")}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            items.map((item, idx) => {
              const name = item.product?.name || "Sacred Item";
              const slug = item.product?.slug || "";
              const image = item.product?.primary_image || null;
              const busy = isBusy(item.product_id);

              return (
                <div
                  key={item.id || item.product_id}
                  style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
                  className="flex gap-3 p-3 rounded-2xl bg-white border border-[#E6D8C0] shadow-2xs transition-all hover:border-[#9E2A47]/40 luxury-stagger-item"
                >
                  <Link
                    href={slug ? `/shop/product/${slug}` : "/shop"}
                    onClick={closeDrawer}
                    className="h-18 w-18 rounded-xl bg-[#E6D8C0] border border-[#E6D8C0]/70 overflow-hidden shrink-0 flex items-center justify-center"
                  >
                    {image ? (
                      <img
                        src={image}
                        alt={name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ShoppingBag className="h-5 w-5 text-[#9E2A47]/50" />
                    )}
                  </Link>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={slug ? `/shop/product/${slug}` : "/shop"}
                          onClick={closeDrawer}
                          className="text-xs sm:text-sm font-serif font-semibold text-[#2C1810] hover:text-[#2C1810] transition-colors line-clamp-2 leading-snug"
                        >
                          {name}
                        </Link>
                        {item.variant?.variant_name ? (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#E6D8C0] border border-[#E6D8C0] text-[10px] font-medium text-[#261A14]">
                            Size: {item.variant.variant_name}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void removeItem(item.product_id, name, item.variant_id)
                        }
                        aria-label={`Remove ${name}`}
                        className="p-1 text-[#261A14] hover:text-red-600 transition-colors shrink-0 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2">
                      <div className="inline-flex items-center rounded-lg border border-[#E6D8C0] bg-[#FFFFFF] overflow-hidden">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void decrementItem(item.product_id, name, item.variant_id)
                          }
                          aria-label={`Decrease quantity of ${name}`}
                          className="h-7 w-7 flex items-center justify-center text-[#2C1810] hover:bg-[#E6D8C0] transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span
                          key={item.quantity}
                          className="min-w-[24px] text-center text-xs font-bold text-[#2C1810] luxury-qty-pop"
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void incrementItem(
                              item.product_id,
                              name,
                              undefined,
                              item.variant_id
                            )
                          }
                          aria-label={`Increase quantity of ${name}`}
                          className="h-7 w-7 flex items-center justify-center text-[#2C1810] hover:bg-[#E6D8C0] transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <span className="text-xs sm:text-sm font-bold text-[#2C1810] font-sans">
                        ₹{Number(item.subtotal || item.unit_price * item.quantity).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Totals & Actions */}
        {items.length > 0 && (
          <div className="p-5 border-t border-[#E6D8C0] bg-[#FAF4E8] space-y-3">
            {cartDetails?.applied_coupon && Number(cartDetails?.discount ?? 0) > 0 && (
              <div className="flex items-center justify-between text-xs text-emerald-700">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Tag className="h-3.5 w-3.5" />
                  <span>Coupon</span>
                  <span className="inline-flex items-center text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-sm bg-emerald-500/10 border border-emerald-500/20">
                    <span>{cartDetails.applied_coupon.code}</span>
                    <button
                      type="button"
                      onClick={() => void removeCoupon()}
                      aria-label="Remove coupon"
                      title="Remove coupon"
                      className="ml-1.5 inline-flex items-center justify-center rounded-full p-0.5 text-emerald-700 hover:bg-[#9E2A47]/15 hover:text-[#9E2A47] transition-colors cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                </span>
                <span className="font-semibold">
                  -₹{Number(cartDetails.discount).toLocaleString("en-IN")}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-sm">
              <span className="text-[#261A14] font-medium">{t("cart.estimatedSubtotal")}</span>
              <span
                key={totalAmount}
                className="text-base font-bold text-[#2C1810] font-sans luxury-qty-pop"
              >
                ₹{totalAmount.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="h-11 rounded-xl border border-[#E6D8C0] bg-white hover:bg-[#FFFFFF] hover:border-[#9E2A47] text-[#2C1810] text-xs font-semibold flex items-center justify-center transition-colors"
              >
                {t("cart.viewFullCart")}
              </Link>
              <Link
                href="/checkout"
                onClick={closeDrawer}
                className="h-11 rounded-xl bg-[#2C1810] hover:bg-[#3E2216] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-[0.98]"
              >
                <span>{t("cart.checkout")}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}
