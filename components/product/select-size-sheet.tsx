"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, MessageCircle, ShoppingBag, X } from "lucide-react";
import type { ProductVariant } from "@/lib/data/products";
import { useCart } from "@/components/cart/cart-context";
import { addToCartAction } from "@/app/(public)/cart/actions";
import { CONTACT_CONFIG } from "@/lib/constants";

export interface SelectSizeSheetVariant {
  id: string;
  variant_name: string;
  price?: number | null;
  compare_at_price?: number | null;
  stock_quantity?: number;
  in_stock?: boolean;
  is_active?: boolean;
}

interface SelectSizeSheetProps {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  productName: string;
  productImage?: string | null;
  variants: SelectSizeSheetVariant[];
}

export function SelectSizeSheet({
  isOpen,
  onClose,
  productId,
  productName,
  productImage,
  variants,
}: SelectSizeSheetProps) {
  const { incrementItem, refreshCart, openSevaBasketPopup } = useCart();
  const [mounted, setMounted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [customMeasurement, setCustomMeasurement] = useState("");
  const [isCustomSelected, setIsCustomSelected] = useState(false);

  const isCustomLabel = (label: string) =>
    label.trim().toLowerCase() === "custom size";

  const customVariant = useMemo(
    () => variants.find((v) => isCustomLabel(v.variant_name)) || null,
    [variants]
  );

  const standardVariants = useMemo(
    () => variants.filter((v) => !isCustomLabel(v.variant_name)),
    [variants]
  );

  const isVariantAvailable = (v: SelectSizeSheetVariant | null | undefined): boolean =>
    Boolean(
      v &&
        (v.in_stock ?? (v.stock_quantity ?? 0) > 0) &&
        Number(v.price ?? 0) > 0
    );

  const customAvailable = isVariantAvailable(customVariant);

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(() => {
    const firstStandard = standardVariants.find(isVariantAvailable);
    if (firstStandard) return firstStandard.id;
    if (customAvailable && customVariant) return customVariant.id;
    return null;
  });

  // Reset selection & lock body scroll when opened
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const firstStandard = standardVariants.find(isVariantAvailable);
    if (firstStandard) {
      setSelectedVariantId(firstStandard.id);
      setIsCustomSelected(false);
    } else if (customAvailable && customVariant) {
      setSelectedVariantId(customVariant.id);
      setIsCustomSelected(true);
    } else {
      setSelectedVariantId(null);
      setIsCustomSelected(false);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, standardVariants, customAvailable, customVariant, onClose]);

  const selectedVariant = useMemo(
    () => variants.find((v) => v.id === selectedVariantId) || null,
    [variants, selectedVariantId]
  );

  const canAddToCart =
    isVariantAvailable(selectedVariant) &&
    (!isCustomSelected || customAvailable);

  const selectedPrice =
    selectedVariant && Number(selectedVariant.price ?? 0) > 0
      ? Number(selectedVariant.price)
      : null;

  const handleConfirmAdd = async () => {
    if (!selectedVariant || !canAddToCart || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      if (isCustomSelected && customMeasurement.trim()) {
        const res = await addToCartAction({
          productId,
          variantId: selectedVariant.id,
          quantity: 1,
          customSizeNote: `Custom Size: ${customMeasurement.trim()}`,
        });
        if (res.error) {
          setErrorMsg(res.error);
          setIsSubmitting(false);
          return;
        }
        await refreshCart();
        openSevaBasketPopup({
          productId,
          variantId: selectedVariant.id,
          productName,
          productImage: productImage || null,
          sizeLabel: selectedVariant.variant_name || null,
        });
      } else {
        const added = await incrementItem(
          productId,
          productName,
          selectedVariant.stock_quantity,
          selectedVariant.id
        );
        if (added) {
          openSevaBasketPopup({
            productId,
            variantId: selectedVariant.id,
            productName,
            productImage: productImage || null,
            sizeLabel: selectedVariant.variant_name || null,
          });
        }
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not add item to cart.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!mounted || !isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Select size for ${productName}`}
    >
      <div
        className="w-full sm:max-w-lg sm:mx-auto rounded-t-2xl bg-[#FAF4E8] border-t border-x border-[#D49B38]/45 shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 font-sans animate-in slide-in-from-bottom duration-200 max-h-[85dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#D49B38]/25">
          <div className="flex items-center gap-3 min-w-0">
            {productImage ? (
              <div className="h-16 w-12 rounded-lg overflow-hidden bg-white border border-[#E6D8C0] shrink-0">
                <img
                  src={productImage}
                  alt={productName}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : null}
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9E2A47]">
                Select Size
              </p>
              <h3 className="font-serif text-base sm:text-lg font-semibold text-[#2C1810] line-clamp-1">
                {productName}
              </h3>
              <p className="text-sm font-bold text-[#2C1810] tabular-nums mt-0.5">
                {selectedPrice !== null
                  ? `₹${selectedPrice.toLocaleString("en-IN")}`
                  : "Out of Stock"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close size selector"
            className="p-1.5 rounded-full text-[#2C1810]/70 hover:bg-[#E6D8C0]/60 hover:text-[#2C1810] transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Size Pills Grid */}
        <div className="flex flex-wrap gap-2">
          {standardVariants.map((v) => {
            const available = isVariantAvailable(v);
            const isSelected = !isCustomSelected && selectedVariantId === v.id;
            const vPrice = Number(v.price ?? 0);
            return (
              <button
                key={v.id}
                type="button"
                disabled={!available}
                onClick={() => {
                  setIsCustomSelected(false);
                  setSelectedVariantId(v.id);
                  setErrorMsg(null);
                }}
                aria-pressed={isSelected}
                className={`rounded-full px-3.5 py-2 text-xs font-medium border transition-all inline-flex items-center gap-1.5 ${
                  isSelected
                    ? "bg-[#2C1810] text-[#FAF4E8] border-[#D49B38] ring-1 ring-[#D49B38] shadow-xs cursor-pointer"
                    : available
                    ? "bg-white text-[#2C1810] border-[#D49B38]/40 hover:border-[#2C1810] cursor-pointer"
                    : "bg-[#E6D8C0]/60 text-[#261A14] border-[#E6D8C0] opacity-55 cursor-not-allowed"
                }`}
              >
                <span className={!available ? "line-through" : undefined}>
                  {v.variant_name}
                </span>
                {available && vPrice > 0 ? (
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      isSelected ? "text-[#F6C463]" : "text-[#261A14]"
                    }`}
                  >
                    · ₹{vPrice.toLocaleString("en-IN")}
                  </span>
                ) : (
                  <span className="text-[10px] font-medium text-[#9E2A47]">
                    · Out of Stock
                  </span>
                )}
              </button>
            );
          })}

          {customVariant && (
            <button
              type="button"
              onClick={() => {
                setIsCustomSelected(true);
                setSelectedVariantId(customAvailable ? customVariant.id : null);
                setErrorMsg(null);
              }}
              aria-pressed={isCustomSelected}
              className={`rounded-full px-3.5 py-2 text-xs font-medium border transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                isCustomSelected
                  ? "bg-[#2C1810] text-[#FAF4E8] border-[#D49B38] ring-1 ring-[#D49B38] shadow-xs"
                  : customAvailable
                  ? "bg-white text-[#2C1810] border-[#D49B38]/40 hover:border-[#2C1810]"
                  : "bg-[#E6D8C0]/60 text-[#261A14] border-[#E6D8C0] opacity-75 hover:opacity-100"
              }`}
            >
              <span className={!customAvailable ? "line-through" : undefined}>
                Custom Size
              </span>
              {customAvailable && Number(customVariant.price ?? 0) > 0 ? (
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    isCustomSelected ? "text-[#F6C463]" : "text-[#261A14]"
                  }`}
                >
                  · ₹{Number(customVariant.price).toLocaleString("en-IN")}
                </span>
              ) : (
                <span
                  className={`text-[10px] font-medium ${
                    isCustomSelected ? "text-[#F6C463]" : "text-[#9E2A47]"
                  }`}
                >
                  · Out of Stock
                </span>
              )}
            </button>
          )}
        </div>

        {/* Custom Size Input / WhatsApp Inquiry */}
        {isCustomSelected && (
          <div className="rounded-xl border border-[#D49B38]/50 bg-white p-3 space-y-2">
            {customAvailable ? (
              <>
                <label className="block text-[11px] font-semibold text-[#2C1810]">
                  Custom Measurements (Optional)
                </label>
                <input
                  type="text"
                  value={customMeasurement}
                  onChange={(e) => setCustomMeasurement(e.target.value)}
                  placeholder="Enter deity height / frame dimensions in inches"
                  className="w-full h-9 px-3 rounded-lg border border-[#D49B38]/40 bg-[#FAF4E8]/50 text-xs text-[#2C1810] focus:border-[#2C1810] focus:outline-hidden"
                />
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-[#2C1810]/80">
                  Custom sizing is available on request via WhatsApp.
                </p>
                <a
                  href={`${CONTACT_CONFIG.whatsappUrl}?text=${encodeURIComponent(
                    `Namaste Kanhaiya Collection, I would like to inquire about a custom size for "${productName}".`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C1810] px-3 py-1.5 text-[11px] font-semibold text-[#FAF4E8] shrink-0"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-[#F6C463]" />
                  <span>WhatsApp</span>
                </a>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <p className="text-xs font-medium text-[#9E2A47]">{errorMsg}</p>
        )}

        {/* Footer CTA */}
        <button
          type="button"
          disabled={!canAddToCart || isSubmitting}
          onClick={handleConfirmAdd}
          className="w-full h-11 rounded-xl bg-[#2C1810] text-[#FAF4E8] text-xs sm:text-sm font-semibold tracking-wide hover:bg-[#3E2216] disabled:opacity-45 disabled:pointer-events-none transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Adding to Cart...</span>
            </>
          ) : canAddToCart && selectedPrice !== null ? (
            <>
              <ShoppingBag className="h-4 w-4 text-[#F6C463]" />
              <span>
                Add to Cart — ₹{selectedPrice.toLocaleString("en-IN")}
              </span>
            </>
          ) : (
            <span>Out of Stock</span>
          )}
        </button>
      </div>
    </div>,
    document.body
  );
}
