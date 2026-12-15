"use client";

import React from "react";
import Link from "next/link";
import { SkeletonImage } from "@/components/ui/skeleton-image";
import { AddToCartButton } from "@/components/cart/add-to-cart-button";
import { useI18n } from "@/lib/i18n/client";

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
  in_stock?: boolean;
}

interface ProductCardProps<T extends ProductCardItem> {
  product: T;
  categoryName?: string;
  className?: string;
  priority?: boolean;
  onView?: (product: T) => void;
}

export function ProductCard<T extends ProductCardItem>({
  product,
  categoryName,
  className = "",
  priority = false,
  onView,
}: ProductCardProps<T>) {
  const { t } = useI18n();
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
  const isOutOfStock =
    (product as any).in_stock !== undefined
      ? !Boolean((product as any).in_stock)
      : effectiveStock !== undefined && effectiveStock <= 0;

  const [showSecondaryTouch, setShowSecondaryTouch] = React.useState(false);

  const imageList = Array.isArray((product as any).images) ? (product as any).images : [];
  const displayImageUrl =
    product.image_url ||
    imageList.find((img: any) => img.is_primary)?.image_url ||
    imageList.find((img: any) => img.is_primary)?.url ||
    imageList[0]?.image_url ||
    imageList[0]?.url ||
    null;

  const secondaryImageObj = imageList.find((img: any) => {
    const candidate = img?.image_url || img?.url;
    return candidate && candidate !== displayImageUrl;
  });
  const secondaryImageUrl: string | null =
    secondaryImageObj?.image_url || secondaryImageObj?.url || null;

  const handleClick = () => {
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
    <article
      className={`group relative flex h-full flex-col rounded-lg bg-white border border-[#ECE4D6] overflow-hidden transition-[transform,box-shadow,border-color,background-color] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none md:hover:-translate-y-1 md:hover:bg-[#FFFEFB] md:hover:border-[#C8891A]/45 md:hover:shadow-[0_14px_34px_rgba(59,36,22,0.08)] active:scale-[0.99] md:active:scale-100 ${className}`}
    >
      {/* Dominant Edge-to-Edge Product Photography Area */}
      <Link
        href={`/shop/product/${product.slug}`}
        onClick={handleClick}
        className="relative aspect-[4/5] w-full overflow-hidden bg-[#F7F3EB] flex items-center justify-center"
        tabIndex={-1}
      >
        {displayImageUrl ? (
          <>
            <SkeletonImage
              src={displayImageUrl}
              alt={product.name}
              fill
              priority={priority}
              loading={priority ? undefined : "lazy"}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              unoptimized={
                displayImageUrl.startsWith("http") ||
                displayImageUrl.startsWith("blob:") ||
                displayImageUrl.startsWith("data:")
              }
              className={`object-cover object-center transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none ${
                secondaryImageUrl
                  ? showSecondaryTouch
                    ? "opacity-0 scale-[1.03]"
                    : "md:group-hover:opacity-0 md:group-hover:scale-[1.04]"
                  : "md:group-hover:scale-[1.04]"
              }`}
            />
            {secondaryImageUrl && (
              <SkeletonImage
                src={secondaryImageUrl}
                alt={`${product.name} alternate view`}
                fill
                loading="lazy"
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                unoptimized={
                  secondaryImageUrl.startsWith("http") ||
                  secondaryImageUrl.startsWith("blob:") ||
                  secondaryImageUrl.startsWith("data:")
                }
                className={`object-cover object-center transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none ${
                  showSecondaryTouch
                    ? "opacity-100 scale-100"
                    : "opacity-0 scale-[1.02] md:group-hover:opacity-100 md:group-hover:scale-100"
                }`}
              />
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center p-4 text-center text-[#806B57]">
            <span className="font-serif text-sm font-medium text-[#3B2416]/75">
              {product.name}
            </span>
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#A47932] font-medium mt-1">
              Kanhaiya Collection
            </span>
          </div>
        )}

        {/* Quiet Out-of-Stock Marker (only when unavailable) */}
        {isOutOfStock && (
          <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-[#2C1D13]/80 backdrop-blur-xs px-3 py-0.5 text-[10px] font-sans font-medium uppercase tracking-[0.14em] text-[#FFFDF7] pointer-events-none">
            {t("product.soldOut")}
          </span>
        )}

        {/* Subtle Mobile Alternate-View Switch (only when 2+ images exist) */}
        {secondaryImageUrl && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setShowSecondaryTouch((prev) => !prev);
            }}
            aria-label={`Toggle alternate image for ${product.name}`}
            className="md:hidden absolute top-2.5 right-2.5 z-10 h-6 px-2 rounded-full bg-white/90 backdrop-blur-xs border border-[#E8DCC8] text-[9px] font-semibold tracking-wider text-[#3B2416] shadow-2xs cursor-pointer"
          >
            {showSecondaryTouch ? "2/2" : "1/2"}
          </button>
        )}
      </Link>

      {/* Centered Editorial Information Block */}
      <div className="flex flex-1 flex-col items-center text-center px-3 pt-3.5 pb-4 sm:px-5 sm:pt-4 sm:pb-5">
        {categoryName ? (
          <span className="text-[10px] font-sans font-medium uppercase tracking-[0.16em] text-[#8D7A67] mb-1 line-clamp-1">
            {categoryName}
          </span>
        ) : null}

        {/* Centered Refined Serif Product Name */}
        <h3 className="font-serif text-[14px] min-[390px]:text-[15px] sm:text-[17px] font-medium text-[#2C1D13] transition-colors duration-300 group-hover:text-[#9A6612] line-clamp-2 leading-[1.35] min-h-[2.7em]">
          <Link href={`/shop/product/${product.slug}`} onClick={handleClick}>
            {product.name}
          </Link>
        </h3>

        {/* Centered Understated Pricing */}
        <div className="mt-1.5 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5 font-sans">
          <span className="text-sm sm:text-[15px] font-semibold tracking-wide text-[#2C1D13]">
            {formattedPrice}
          </span>
          {formattedComparePrice ? (
            <span className="text-[11px] sm:text-xs text-[#8D7C6B] line-through">
              {formattedComparePrice}
            </span>
          ) : null}
          {discountPercent ? (
            <span className="text-[10px] sm:text-[11px] font-medium tracking-wide text-[#9A5E25]">
              {t("product.discountOff", { percent: discountPercent })}
            </span>
          ) : null}
        </div>

        {/* Preserved Add-to-Cart / Stock Action aligned cleanly at bottom */}
        <div className="mt-auto pt-3 w-full flex justify-center">
          <AddToCartButton
            productId={product.id}
            productName={product.name}
            productSlug={product.slug}
            isOutOfStock={isOutOfStock}
            className="w-full max-w-[172px] rounded-md"
          />
        </div>
      </div>
    </article>
  );
}
