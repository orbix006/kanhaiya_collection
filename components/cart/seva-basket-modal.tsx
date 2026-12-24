"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Gift, Loader2, ShoppingBag, X } from "lucide-react";

export type SevaBasketModalMode = "added" | "removed";

export interface SevaBasketModalData {
  mode?: SevaBasketModalMode;
  productId?: string;
  variantId?: string | null;
  productName: string;
  productImage?: string | null;
  sizeLabel?: string | null;
  removedQty?: number;
}

interface SevaBasketModalProps {
  data: SevaBasketModalData | null;
  totalItems: number;
  freeDeliveryEnabled: boolean;
  freeShippingThreshold: number;
  amountForFreeShipping: number;
  onClose: () => void;
  onViewCart: () => void;
  onUndoRemoval?: (data: SevaBasketModalData) => Promise<void> | void;
}

const AUTO_DISMISS_MS = 7500;

function PeacockFeatherMotif() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      className="pointer-events-none absolute -top-2 -left-2 w-24 h-24 opacity-85 select-none"
      fill="none"
    >
      <defs>
        <radialGradient id="kc-feather-glow" cx="42%" cy="42%" r="55%">
          <stop offset="0%" stopColor="#1B6B63" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#2A7A6E" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#C6933A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="kc-feather-stem" x1="12" y1="10" x2="98" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#B88428" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#C6933A" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      {/* Soft watercolor halo */}
      <circle cx="46" cy="44" r="34" fill="url(#kc-feather-glow)" />
      {/* Delicate barbs */}
      <path
        d="M16 14C34 26 56 46 88 86"
        stroke="url(#kc-feather-stem)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M22 28C32 22 44 20 55 24M28 36C40 30 52 29 64 34M34 45C46 39 58 39 70 46M42 54C54 49 65 50 76 58M22 26C16 36 16 48 22 58M30 35C24 46 25 58 32 67M39 45C33 56 35 67 43 75"
        stroke="#2E6F64"
        strokeOpacity="0.35"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {/* Eye of the feather */}
      <ellipse cx="44" cy="42" rx="13" ry="16" transform="rotate(-35 44 42)" fill="#D9A94E" fillOpacity="0.45" />
      <ellipse cx="43" cy="41" rx="8.5" ry="11" transform="rotate(-35 43 41)" fill="#1C5D5B" fillOpacity="0.72" />
      <ellipse cx="42" cy="40" rx="4.5" ry="6" transform="rotate(-35 42 40)" fill="#0E2744" fillOpacity="0.88" />
      <circle cx="40.5" cy="38" r="1.4" fill="#FCF7EE" fillOpacity="0.9" />
    </svg>
  );
}

function LotusDivider() {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 w-full px-6">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#C6933A]/65 to-[#C6933A]/75" />
      <svg
        viewBox="0 0 36 22"
        className="w-7 h-4 shrink-0 text-[#B88428]"
        fill="none"
      >
        {/* Center petal */}
        <path
          d="M18 2C15.5 6.5 15.5 11.5 18 15C20.5 11.5 20.5 6.5 18 2Z"
          fill="#C6933A"
          fillOpacity="0.3"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Inner side petals */}
        <path
          d="M18 15C13.8 13.5 11.5 9.2 12 5.2C14.8 6.5 16.8 10.2 18 15Z"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <path
          d="M18 15C22.2 13.5 24.5 9.2 24 5.2C21.2 6.5 19.2 10.2 18 15Z"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Outer side petals */}
        <path
          d="M17.5 15.5C12.2 15.5 8.5 13 6.8 9.5C10.2 9.5 13.8 11.8 17.5 15.5Z"
          stroke="currentColor"
          strokeWidth="1.05"
          strokeLinejoin="round"
        />
        <path
          d="M18.5 15.5C23.8 15.5 27.5 13 29.2 9.5C25.8 9.5 22.2 11.8 18.5 15.5Z"
          stroke="currentColor"
          strokeWidth="1.05"
          strokeLinejoin="round"
        />
        {/* Base arc */}
        <path
          d="M11 18.2C14.2 17 21.8 17 25 18.2"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#C6933A]/65 to-[#C6933A]/75" />
    </div>
  );
}

export function SevaBasketModal({
  data,
  totalItems,
  freeDeliveryEnabled,
  freeShippingThreshold,
  amountForFreeShipping,
  onClose,
  onViewCart,
  onUndoRemoval,
}: SevaBasketModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const remainingMsRef = useRef(AUTO_DISMISS_MS);
  const startedAtRef = useRef<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!data) return;
    remainingMsRef.current = AUTO_DISMISS_MS;
    setIsPaused(false);
    setIsUndoing(false);
  }, [data]);

  useEffect(() => {
    if (!data) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (!isPaused && !isUndoing) {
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
  }, [data, isPaused, isUndoing, onClose]);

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

  const mode: SevaBasketModalMode = data.mode === "removed" ? "removed" : "added";
  const showFreeDelivery =
    mode === "added" && freeDeliveryEnabled && freeShippingThreshold > 0;
  const remainingAmount = Math.max(0, Math.round(amountForFreeShipping));
  const displaySize = data.sizeLabel?.trim();

  const handleUndoClick = async () => {
    if (!onUndoRemoval || isUndoing) return;
    setIsUndoing(true);
    try {
      await onUndoRemoval(data);
    } finally {
      setIsUndoing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === "removed"
          ? "Removed from Kanha Ji's Seva Basket"
          : "Added to Kanha Ji's Seva Basket"
      }
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 backdrop-blur-sm bg-[#1A0F0A]/45 animate-in fade-in duration-200"
    >
      <div
        ref={cardRef}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative max-w-[440px] w-[92vw] rounded-2xl overflow-hidden bg-gradient-to-b from-[#FCF7EE] via-[#FAF1E2] to-[#F3E5CC] border-[1.5px] border-[#C6933A] shadow-[0_24px_60px_rgba(28,16,10,0.28)] text-[#2C1810] animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Inset Hairline Antique-Gold Inner Frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[4px] rounded-[13px] border border-[#C6933A]/45 z-10"
        />

        {/* Delicate Top-Left Peacock Feather SVG Motif */}
        <PeacockFeatherMotif />

        {/* Top-Right Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full border border-[#2C1810]/30 bg-[#FAF4E8]/80 text-[#2C1810] hover:bg-[#2C1810]/10 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>

        <div className="relative z-10 pt-5 pb-4 px-5 sm:px-6 space-y-4">
          {/* Top Lotus Ornament Divider */}
          <LotusDivider />

          {/* Centered Heritage Serif Header */}
          <h2 className="font-serif text-xl font-medium text-[#2C1810] text-center leading-snug px-2">
            {mode === "removed"
              ? "Removed from Kanha Ji’s Seva Basket"
              : "Added to Kanha Ji’s Seva Basket"}
          </h2>

          {/* Product Summary Row */}
          <div className="flex items-center gap-4 px-1">
            {data.productImage ? (
              <img
                src={data.productImage}
                alt={data.productName}
                className="w-20 h-20 rounded-xl object-cover border border-[#C6933A]/70 shadow-sm bg-[#F3E5CC] shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-xl border border-[#C6933A]/70 shadow-sm bg-[#F3E5CC] flex items-center justify-center shrink-0 text-[#2C1810]/50">
                <ShoppingBag className="h-7 w-7" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="font-serif text-base font-medium text-[#2C1810] leading-snug line-clamp-2">
                {data.productName}
              </p>
              {displaySize ? (
                <p className="font-sans text-xs text-[#2C1810]/70 mt-1 truncate">
                  Size: {displaySize}
                </p>
              ) : null}
              {mode === "removed" ? (
                <p className="font-sans text-xs text-[#9E2A47] mt-1">
                  Item removed from your basket
                </p>
              ) : null}
            </div>
          </div>

          {/* Complimentary Delivery Pill (Added mode only) */}
          {showFreeDelivery ? (
            <div className="rounded-xl bg-[#F4E6C8]/80 border border-[#C6933A]/45 px-4 py-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#DFB664]/75 text-[#2C1810] flex items-center justify-center shrink-0">
                <Gift className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="font-sans text-xs sm:text-[13px] font-medium text-[#2C1810] leading-snug">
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

          {/* Action Stack */}
          {mode === "added" ? (
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={onViewCart}
                className="w-full rounded-xl border border-[#C6933A] bg-[#FCF7EE]/80 text-[#2C1810] py-3 text-sm font-serif font-medium hover:bg-[#F3E5CC] transition-colors cursor-pointer"
              >
                View cart ({totalItems})
              </button>

              <Link
                href="/checkout"
                onClick={onClose}
                className="block w-full rounded-xl bg-[#0B1B34] border border-[#C6933A]/70 text-[#FAF4E8] py-3 text-sm font-serif font-semibold text-center hover:bg-[#13294B] transition-colors"
              >
                Checkout →
              </Link>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={onClose}
                  className="font-sans text-sm text-[#2C1810]/80 underline underline-offset-4 hover:text-[#2C1810] transition-colors cursor-pointer"
                >
                  Continue shopping
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              {onUndoRemoval && data.productId ? (
                <button
                  type="button"
                  onClick={handleUndoClick}
                  disabled={isUndoing}
                  className="w-full rounded-xl bg-[#0B1B34] border border-[#C6933A]/70 text-[#FAF4E8] py-3 text-sm font-serif font-semibold hover:bg-[#13294B] transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  {isUndoing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Restoring...</span>
                    </>
                  ) : (
                    <span>Undo Removal</span>
                  )}
                </button>
              ) : null}

              {totalItems > 0 ? (
                <button
                  type="button"
                  onClick={onViewCart}
                  className="w-full rounded-xl border border-[#C6933A] bg-[#FCF7EE]/80 text-[#2C1810] py-3 text-sm font-serif font-medium hover:bg-[#F3E5CC] transition-colors cursor-pointer"
                >
                  View cart ({totalItems})
                </button>
              ) : (
                <Link
                  href="/shop"
                  onClick={onClose}
                  className="block w-full rounded-xl border border-[#C6933A] bg-[#FCF7EE]/80 text-[#2C1810] py-3 text-sm font-serif font-medium text-center hover:bg-[#F3E5CC] transition-colors"
                >
                  Browse Offerings
                </Link>
              )}

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={onClose}
                  className="font-sans text-sm text-[#2C1810]/80 underline underline-offset-4 hover:text-[#2C1810] transition-colors cursor-pointer"
                >
                  Continue shopping
                </button>
              </div>
            </div>
          )}

          {/* Bottom Lotus Ornament Divider */}
          <LotusDivider />
        </div>
      </div>
    </div>
  );
}
