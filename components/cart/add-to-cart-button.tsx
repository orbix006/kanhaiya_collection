"use client";

import React from "react";
import { ShoppingCart, Plus, Minus, Loader2 } from "lucide-react";
import { useCart } from "@/components/cart/cart-context";
import { useI18n } from "@/lib/i18n/client";

export interface AddToCartButtonProps {
  productId: string;
  productName: string;
  productSlug?: string;
  variantId?: string | null;
  stockQuantity?: number;
  isOutOfStock?: boolean;
  onSelectSizeClick?: () => void;
  className?: string;
}

export function AddToCartButton({
  productId,
  productName,
  variantId = null,
  stockQuantity,
  isOutOfStock,
  onSelectSizeClick,
  className = "",
}: AddToCartButtonProps) {
  const { t } = useI18n();
  const { getItemQuantity, incrementItem, decrementItem, isBusy } = useCart();

  const quantity = getItemQuantity(productId, variantId);
  const busy = isBusy(productId, variantId);

  const outOfStock = Boolean(
    isOutOfStock || (stockQuantity !== undefined && stockQuantity <= 0)
  );

  const handleIncrement = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (outOfStock || busy) return;
    if (quantity === 0 && onSelectSizeClick) {
      onSelectSizeClick();
      return;
    }
    await incrementItem(productId, productName, stockQuantity, variantId);
  };

  const handleDecrement = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (busy || quantity <= 0) return;
    await decrementItem(productId, productName, variantId);
  };

  // If item is completely out of stock and not in user's cart
  if (outOfStock && quantity === 0) {
    return (
      <button
        type="button"
        disabled
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        aria-label={t("product.outOfStockAria", { name: productName })}
        className={`inline-flex items-center justify-center px-2 py-1 min-[380px]:px-2.5 min-[380px]:py-1.5 rounded-lg text-[10px] min-[380px]:text-xs font-medium bg-[#E6D8C0] text-[#261A14] border border-[#E6D8C0] cursor-not-allowed select-none shrink-0 ${className}`}
        title={t("product.outOfStock")}
      >
        <span>{t("product.outOfStock")}</span>
      </button>
    );
  }

  // If item is in cart: show persistent centered quantity selector pill (- qty +)
  if (quantity > 0) {
    const isAtMaxStock =
      stockQuantity !== undefined && quantity >= stockQuantity;

    return (
      <div
        className="inline-flex items-center justify-between gap-4 px-4 py-1.5 rounded-full border border-[#9E2A47] bg-[#FAF4E8] shadow-xs overflow-hidden shrink-0 select-none transition-all duration-200 hover:shadow-sm"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {/* Decrement Button */}
        <button
          type="button"
          disabled={busy}
          onClick={handleDecrement}
          aria-label={t("product.decreaseQty", { name: productName })}
          className="w-7 h-7 flex items-center justify-center rounded-full text-[#2C1810] hover:bg-[#2C1810] hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          title={quantity === 1 ? t("product.removeFromCart") : t("product.decreaseQty", { name: productName })}
        >
          <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
        </button>

        {/* Quantity Display */}
        <div className="w-7 h-7 flex items-center justify-center font-bold text-xs min-[380px]:text-sm text-[#2C1810] tabular-nums shrink-0">
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2C1810]" />
          ) : (
            <span key={quantity} className="inline-block tabular-nums luxury-qty-pop">
              {quantity}
            </span>
          )}
        </div>

        {/* Increment Button */}
        <button
          type="button"
          disabled={busy || isAtMaxStock}
          onClick={handleIncrement}
          aria-label={t("product.increaseQty", { name: productName })}
          className="w-7 h-7 flex items-center justify-center rounded-full text-[#2C1810] hover:bg-[#2C1810] hover:text-white transition-colors disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#2C1810] disabled:cursor-not-allowed cursor-pointer shrink-0"
          title={isAtMaxStock ? t("product.maxStockReached") : t("product.increaseQty", { name: productName })}
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
        </button>
      </div>
    );
  }

  // Item is not in cart: render primary "Add to Cart" button
  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleIncrement}
      aria-label={t("product.addedToCartAria", { name: productName })}
      className={`group/btn relative inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 py-1 min-[380px]:px-2.5 min-[380px]:py-1.5 sm:px-3 sm:py-2 rounded-lg text-[11px] min-[380px]:text-xs font-semibold tracking-wide transition-all duration-200 cursor-pointer shadow-xs active:scale-95 disabled:cursor-not-allowed disabled:opacity-75 bg-[#2C1810] text-white hover:bg-[#3E2216] hover:shadow-md hover:shadow-[#2C1810]/18 shrink-0 ${className}`}
    >
      {busy ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          <span className="hidden min-[420px]:inline">{t("product.adding")}</span>
          <span className="min-[420px]:hidden">...</span>
        </>
      ) : (
        <>
          <ShoppingCart className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover/btn:scale-110" />
          <span className="hidden min-[420px]:inline">{t("product.addToCart")}</span>
          <span className="min-[420px]:hidden">{t("product.addShort")}</span>
        </>
      )}
    </button>
  );
}
