"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Gift, Loader2, ShoppingBag, X } from "lucide-react";
import { MorpankhPlumeSvg } from "@/components/ui/morpankh-button";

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

const ADDED_DISMISS_MS = 3800;
const REMOVED_DISMISS_MS = 4500;

function LotusDivider() {
  return (
    <div aria-hidden="true" className="flex items-center gap-2.5 w-full px-4">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D49B38]/65 to-[#D49B38]/75" />
      <svg
        viewBox="0 0 36 22"
        className="w-6 h-3.5 shrink-0 text-[#B88428]"
        fill="none"
      >
        <path
          d="M18 2C15.5 6.5 15.5 11.5 18 15C20.5 11.5 20.5 6.5 18 2Z"
          fill="#D49B38"
          fillOpacity="0.3"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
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
        <path
          d="M11 18.2C14.2 17 21.8 17 25 18.2"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D49B38]/65 to-[#D49B38]/75" />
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
  const mode: SevaBasketModalMode = data?.mode === "removed" ? "removed" : "added";
  const dismissDurationMs = mode === "removed" ? REMOVED_DISMISS_MS : ADDED_DISMISS_MS;
  const remainingMsRef = useRef(dismissDurationMs);
  const startedAtRef = useRef<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!data) return;
    remainingMsRef.current = dismissDurationMs;
    setIsPaused(false);
    setIsUndoing(false);
  }, [data, dismissDurationMs]);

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

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [data, onClose]);

  if (!data) return null;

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
      aria-label={
        mode === "removed" ? "Removed from Seva Basket" : "Added to Seva Basket"
      }
      className="fixed bottom-5 left-4 right-4 mx-auto sm:mx-0 sm:right-auto sm:bottom-5 sm:left-5 z-[110] w-[calc(100vw-2rem)] sm:w-[310px] max-w-[310px] pointer-events-none"
    >
      <div
        ref={cardRef}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="pointer-events-auto relative w-full rounded-2xl overflow-hidden bg-gradient-to-b from-[#FAF4E8] to-[#F4E8D4] border-[1.5px] border-[#D49B38] shadow-[0_18px_45px_rgba(44,24,16,0.22)] text-[#2C1810] animate-in fade-in slide-in-from-left-4 duration-200"
      >
        {/* Inset Hairline Antique-Gold Inner Frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3px] rounded-[13px] border border-[#D49B38]/40 z-10"
        />

        {/* Top-Left Realistic Morpankh Feather */}
        <MorpankhPlumeSvg className="pointer-events-none absolute -top-2 -left-2 w-16 h-16 opacity-90 select-none" />

        {/* Top-Right Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="absolute top-2.5 right-2.5 z-20 w-6 h-6 rounded-full border border-[#2C1810]/25 bg-[#FAF4E8]/85 text-[#2C1810] hover:bg-[#2C1810]/10 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>

        <div className="relative z-10 p-3.5 space-y-2.5">
          {/* Compact Top Lotus Divider */}
          <LotusDivider />

          {/* Single-Line Serif Title */}
          <h2 className="font-serif text-sm font-semibold text-[#2C1810] text-center truncate px-4">
            {mode === "removed" ? "Removed from Seva Basket" : "Added to Seva Basket"}
          </h2>

          {/* Compact Product Row */}
          <div className="flex items-center gap-3">
            {data.productImage ? (
              <img
                src={data.productImage}
                alt={data.productName}
                className="w-12 h-12 rounded-lg object-cover border border-[#D49B38]/60 bg-[#F4E8D4] shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg border border-[#D49B38]/60 bg-[#F4E8D4] flex items-center justify-center shrink-0 text-[#2C1810]/50">
                <ShoppingBag className="h-5 w-5" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="font-serif text-sm font-medium text-[#2C1810] truncate">
                {data.productName}
              </p>
              {displaySize ? (
                <p className="font-sans text-xs text-[#2C1810]/65 truncate mt-0.5">
                  Size: {displaySize}
                </p>
              ) : null}
            </div>
          </div>

          {/* Slim One-Line Free Delivery Note (Added mode only) */}
          {showFreeDelivery ? (
            <div className="text-[11px] px-2.5 py-1.5 rounded-md bg-[#F4E6C8]/80 border border-[#D49B38]/40 text-[#2C1810] flex items-center gap-1.5 font-sans">
              <Gift className="h-3.5 w-3.5 text-[#B88428] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {remainingAmount > 0
                  ? `Add ₹${remainingAmount.toLocaleString("en-IN")} more for free delivery`
                  : "You've unlocked complimentary delivery!"}
              </span>
            </div>
          ) : null}

          {/* Action Row */}
          {mode === "removed" ? (
            onUndoRemoval && data.productId ? (
              <button
                type="button"
                onClick={handleUndoClick}
                disabled={isUndoing}
                className="w-full py-2 text-xs font-semibold rounded-lg bg-[#2C1810] hover:bg-[#3E2216] text-[#FAF4E8] border border-[#D49B38]/50 transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
              >
                {isUndoing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Restoring...</span>
                  </>
                ) : (
                  <span>Undo Removal</span>
                )}
              </button>
            ) : null
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onViewCart}
                className="flex-1 py-2 text-xs font-medium rounded-lg border border-[#D49B38] text-[#2C1810] hover:bg-[#F3E5CC] transition-colors cursor-pointer text-center"
              >
                View Cart ({totalItems})
              </button>

              <Link
                href="/checkout"
                onClick={onClose}
                className="flex-1 py-2 text-xs font-semibold rounded-lg bg-[#2C1810] text-[#FAF4E8] border border-[#D49B38]/60 hover:bg-[#9E2A47] transition-colors text-center"
              >
                Checkout →
              </Link>
            </div>
          )}
        </div>

        {/* Bottom 2px Marigold Amber Auto-Dismiss Progress Line */}
        {mode === "added" ? (
          <span
            aria-hidden="true"
            style={{
              animationDuration: `${ADDED_DISMISS_MS}ms`,
              animationPlayState: isPaused ? "paused" : "running",
            }}
            className="luxury-toast-progress absolute bottom-0 left-0 right-0 h-[2px] bg-[#D49B38] z-20"
          />
        ) : null}
      </div>
    </div>
  );
}
