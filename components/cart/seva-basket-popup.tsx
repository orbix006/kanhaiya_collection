"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Gift, ShoppingBag, X } from "lucide-react";

export interface SevaBasketPopupData {
  productId?: string;
  variantId?: string | null;
  productName: string;
  productImage?: string | null;
  sizeLabel?: string | null;
}

interface SevaBasketPopupProps {
  data: SevaBasketPopupData | null;
  totalItems: number;
  freeDeliveryEnabled: boolean;
  freeShippingThreshold: number;
  amountForFreeShipping: number;
  onClose: () => void;
  onViewCart: () => void;
}

const AUTO_DISMISS_MS = 7000;

export function SevaBasketPopup({
  data,
  totalItems,
  freeDeliveryEnabled,
  freeShippingThreshold,
  amountForFreeShipping,
  onClose,
  onViewCart,
}: SevaBasketPopupProps) {
  const pathname = usePathname();
  const cardRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  const remainingMsRef = useRef(AUTO_DISMISS_MS);
  const startedAtRef = useRef<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isPdpRoute =
    pathname?.startsWith("/shop/product/") ||
    pathname?.startsWith("/product/") ||
    pathname?.startsWith("/products/");

  // Reset timer whenever new item data arrives
  useEffect(() => {
    if (!data) return;
    remainingMsRef.current = AUTO_DISMISS_MS;
    setIsPaused(false);
  }, [data]);

  // Auto-dismiss timer with pause-on-hover
  useEffect(() => {
    if (!data) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (!isPaused) {
      startedAtRef.current = Date.now();
      timerRef.current = setTimeout(() => {
        onClose();
      }, Math.max(0, remainingMsRef.current));
    } else {
      const elapsed = Date.now() - startedAtRef.current;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [data, isPaused, onClose]);

  // Esc key and click-outside dismissal
  useEffect(() => {
    if (!data) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    const handlePointerDown = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [data, onClose]);

  if (!data) return null;

  const showFreeDelivery = freeDeliveryEnabled && freeShippingThreshold > 0;
  const remainingAmount = Math.max(0, Math.round(amountForFreeShipping));
  const displaySize = data.sizeLabel?.trim();

  return (
    <div
      role="dialog"
      aria-label="Added to Kanha Ji's Seva Basket"
      className={`fixed z-[95] left-4 right-4 sm:left-auto sm:right-6 sm:top-20 sm:bottom-auto sm:w-[380px] mx-auto sm:mx-0 max-w-md sm:max-w-none animate-in fade-in slide-in-from-bottom-3 sm:slide-in-from-top-3 duration-200 ${
        isPdpRoute ? "bottom-24" : "bottom-20"
      }`}
    >
      <div
        ref={cardRef}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="overflow-hidden rounded-2xl bg-[#FFFDF9] border border-[#2C1810]/16 shadow-[0_18px_45px_rgba(44,24,16,0.16)] text-[#2C1810]"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 bg-[#F3E9D8] border-b border-[#2C1810]/10 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Check
              className="h-4 w-4 shrink-0 text-[#B8862D] stroke-[2.25]"
              aria-hidden="true"
            />
            <h2 className="font-serif text-[14px] sm:text-[15px] font-semibold text-[#2C1810] tracking-wide truncate">
              Added to Kanha Ji&apos;s Seva Basket
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close popup"
            className="w-8 h-8 rounded-full border border-[#2C1810]/20 flex items-center justify-center text-[#2C1810]/70 hover:text-[#2C1810] hover:bg-[#2C1810]/5 transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 font-sans bg-[#FAF4E8]/55">
          {/* Product Summary Row */}
          <div className="flex items-center gap-3.5">
            {data.productImage ? (
              <img
                src={data.productImage}
                alt={data.productName}
                className="w-16 h-16 rounded-xl object-cover border border-[#2C1810]/10 bg-[#F3E9D8] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl border border-[#2C1810]/10 bg-[#F3E9D8] flex items-center justify-center shrink-0 text-[#2C1810]/50">
                <ShoppingBag className="h-6 w-6" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#2C1810] leading-snug line-clamp-2">
                {data.productName}
              </p>
              {displaySize ? (
                <p className="text-xs text-[#2C1810]/65 mt-1 truncate">
                  Size: {displaySize}
                </p>
              ) : null}
            </div>
          </div>

          {/* Dynamic Free Delivery Callout Box */}
          {showFreeDelivery ? (
            <div className="flex items-center gap-3 rounded-xl bg-[#FBF3E2] border border-[#D49B38]/30 p-3.5">
              <div className="w-9 h-9 rounded-full bg-[#DFB968]/70 flex items-center justify-center shrink-0 text-[#2C1810]">
                <Gift className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="text-xs sm:text-[13px] text-[#2C1810] leading-snug font-medium">
                {remainingAmount > 0 ? (
                  <>
                    Add{" "}
                    <span className="font-bold">
                      ₹{remainingAmount.toLocaleString("en-IN")}
                    </span>{" "}
                    more to unlock complimentary delivery.
                  </>
                ) : (
                  "You've unlocked complimentary delivery!"
                )}
              </p>
            </div>
          ) : null}

          {/* Action Buttons Stack */}
          <div className="space-y-2.5 pt-0.5">
            <button
              type="button"
              onClick={onViewCart}
              className="w-full rounded-xl border border-[#2C1810] text-[#2C1810] py-3 text-sm font-medium hover:bg-[#2C1810]/5 transition-colors cursor-pointer"
            >
              View cart ({totalItems})
            </button>

            <Link
              href="/checkout"
              onClick={onClose}
              className="block w-full rounded-xl bg-[#2C1810] text-[#FAF4E8] py-3 text-sm font-semibold text-center hover:bg-[#3B2116] transition-colors"
            >
              Checkout
            </Link>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={onClose}
                className="text-sm text-[#2C1810]/70 underline underline-offset-4 hover:text-[#2C1810] transition-colors cursor-pointer"
              >
                Continue shopping
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
