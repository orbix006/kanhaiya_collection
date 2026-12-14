"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SkeletonImage } from "@/components/ui/skeleton-image";
import { AddToCartButton } from "@/components/cart/add-to-cart-button";

interface ProductCardItem {
  id: string;
  slug: string;
  name: string;
  base_price: number;
  compare_at_price?: number | null;
  image_url: string | null;
  stock_quantity?: number;
  stock?: number;
  is_active?: boolean;
}

interface ProductCardProps<T extends ProductCardItem> {
  product: T;
  categoryName?: string;
  className?: string;
  onView?: (product: T) => void;
}

export function ProductCard<T extends ProductCardItem>({
  product,
  categoryName,
  className = "",
  onView,
}: ProductCardProps<T>) {
  const effectiveBasePrice = Number(product.base_price ?? (product as any).price ?? 0);
  const effectiveComparePrice =
    product.compare_at_price !== undefined && product.compare_at_price !== null
      ? Number(product.compare_at_price)
      : (product as any).compare_price !== undefined && (product as any).compare_price !== null
        ? Number((product as any).compare_price)
        : null;

  const formattedPrice = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(effectiveBasePrice);

  const formattedComparePrice = effectiveComparePrice
    ? new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(effectiveComparePrice)
    : null;

  const discountPercent =
    effectiveComparePrice && effectiveComparePrice > effectiveBasePrice
      ? Math.round(
        ((effectiveComparePrice - effectiveBasePrice) /
          effectiveComparePrice) *
        100
      )
      : null;

  const rawStock = (product as any).stock_quantity ?? (product as any).stock;
  const effectiveStock = rawStock !== undefined ? Number(rawStock) : undefined;
  const isOutOfStock = effectiveStock !== undefined && effectiveStock <= 0;

  const displayImageUrl =
    product.image_url ||
    (product as any).images?.find((img: any) => img.is_primary)?.image_url ||
    (product as any).images?.find((img: any) => img.is_primary)?.url ||
    (product as any).images?.[0]?.image_url ||
    (product as any).images?.[0]?.url ||
    null;

  const handleClick = () => {
    // Record view in recently viewed
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("kanhaiya_recently_viewed");
        const list: string[] = stored ? JSON.parse(stored) : [];
        const filtered = list.filter((id) => id !== product.id);
        filtered.unshift(product.id);
        const capped = filtered.slice(0, 10);
        localStorage.setItem("kanhaiya_recently_viewed", JSON.stringify(capped));
        window.dispatchEvent(new Event("recently_viewed_updated"));
      } catch {
        // Non-fatal
      }
    }
    if (onView) {
      onView(product);
    }
  };

  return (
    <div
      className={`group relative flex flex-col rounded-2xl bg-[#FFFDF7] border border-[#E8DCC8] overflow-hidden transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[0_14px_34px_rgba(59,36,22,0.10)] hover:border-[#C8891A]/60 hover:-translate-y-1 ${className}`}
    >
      {/* Product Image Area */}
      <Link
        href={`/shop/product/${product.slug}`}
        onClick={handleClick}
        className="relative aspect-square w-full overflow-hidden bg-[#F8F1E3] flex items-center justify-center block"
        tabIndex={-1}
      >
        {displayImageUrl ? (
          <SkeletonImage
            src={displayImageUrl}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            unoptimized={
              displayImageUrl.startsWith("http") ||
              displayImageUrl.startsWith("blob:") ||
              displayImageUrl.startsWith("data:")
            }
            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
          />
        ) : (
          <div className="flex flex-col items-center justify-center p-4 text-center text-[#806B57]">
            <span className="font-serif text-sm font-semibold text-[#3B2416] opacity-75">
              {product.name}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-[#C8891A] font-bold mt-1">
              Kanhaiya Collection
            </span>
          </div>
        )}

        {/* Subtle Discount Badge */}
        {discountPercent ? (
          <div className="absolute top-2 left-2 min-[380px]:top-3 min-[380px]:left-3 rounded-full bg-[#FFFDF7]/95 backdrop-blur-xs px-2 min-[380px]:px-2.5 py-0.5 min-[380px]:py-1 text-[9px] min-[380px]:text-[10px] font-semibold tracking-wider text-[#C8891A] border border-[#E8DCC8] shadow-2xs font-sans pointer-events-none">
            SAVE {discountPercent}%
          </div>
        ) : null}

        {/* Quick View Corner Icon */}
        <div className="absolute top-2 right-2 min-[380px]:top-3 min-[380px]:right-3 h-7 w-7 min-[380px]:h-8 min-[380px]:w-8 rounded-full bg-[#FFFDF7]/92 backdrop-blur-xs border border-[#E8DCC8] flex items-center justify-center text-[#806B57] opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-hover:text-[#C8891A] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-2xs pointer-events-none">
          <ArrowUpRight className="h-3.5 w-3.5 min-[380px]:h-4 min-[380px]:w-4" />
        </div>
      </Link>

      {/* Product Content Details */}
      <div className="flex flex-1 flex-col p-2.5 min-[380px]:p-3.5 sm:p-5">
        {/* Category Tag */}
        {categoryName ? (
          <span className="text-[10px] min-[380px]:text-[11px] font-medium uppercase tracking-widest text-[#C8891A] font-sans mb-0.5 min-[380px]:mb-1 line-clamp-1">
            {categoryName}
          </span>
        ) : null}

        {/* Product Title */}
        <h3 className="font-serif text-xs min-[380px]:text-sm sm:text-base lg:text-lg font-medium text-[#3B2416] transition-colors group-hover:text-[#C8891A] line-clamp-2 leading-snug">
          <Link href={`/shop/product/${product.slug}`} onClick={handleClick}>
            {product.name}
          </Link>
        </h3>

        {/* Price & Add to Cart Row */}
        <div className="mt-auto pt-2 min-[380px]:pt-3 flex items-center justify-between gap-1.5 min-[380px]:gap-2">
          <div className="flex flex-wrap items-baseline gap-1 min-[380px]:gap-1.5">
            <span className="font-sans text-xs min-[380px]:text-sm sm:text-base lg:text-lg font-semibold text-[#3B2416]">
              {formattedPrice}
            </span>
            {formattedComparePrice ? (
              <span className="font-sans text-[10px] min-[380px]:text-xs text-[#806B57]/70 line-through">
                {formattedComparePrice}
              </span>
            ) : null}
          </div>

          <AddToCartButton
            productId={product.id}
            productName={product.name}
            productSlug={product.slug}
            isOutOfStock={isOutOfStock}
          />
        </div>
      </div>
    </div>
  );
}
