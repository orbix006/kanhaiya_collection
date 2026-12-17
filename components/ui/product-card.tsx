"use client";

import React from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { SkeletonImage } from "@/components/ui/skeleton-image";
import { AddToCartButton } from "@/components/cart/add-to-cart-button";
import { useLovedProducts } from "@/components/loved/loved-context";
import { useI18n } from "@/lib/i18n/client";
import { sortVariantsByPoshakSize } from "@/lib/catalog/poshak-sizes";

interface ProductCardVariant {
  id: string;
  variant_name: string;
  price?: number | null;
  compare_at_price?: number | null;
  stock_quantity?: number;
  in_stock?: boolean;
  is_active?: boolean;
}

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
  variants?: ProductCardVariant[];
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
  const { isLoved, toggleLove, hydrated } = useLovedProducts();
  const productLoved = hydrated && isLoved(product.id);
  const activeVariants = React.useMemo(() => {
    const raw = Array.isArray(product.variants) ? product.variants : [];
    return sortVariantsByPoshakSize(raw.filter((v) => v && v.is_active !== false));
  }, [product.variants]);

  const [selectedVariantId, setSelectedVariantId] = React.useState<string | null>(() => {
    if (activeVariants.length === 0) return null;
    const firstInStock = activeVariants.find(
      (v) => v.in_stock ?? (v.stock_quantity ?? 0) > 0
    );
    return (firstInStock || activeVariants[0])?.id || null;
  });

  React.useEffect(() => {
    if (activeVariants.length === 0) {
      setSelectedVariantId(null);
      return;
    }
    if (!activeVariants.some((v) => v.id === selectedVariantId)) {
      const firstInStock = activeVariants.find(
        (v) => v.in_stock ?? (v.stock_quantity ?? 0) > 0
      );
      setSelectedVariantId((firstInStock || activeVariants[0])?.id || null);
    }
  }, [activeVariants, selectedVariantId]);

  const selectedVariant = React.useMemo(
    () => activeVariants.find((v) => v.id === selectedVariantId) || null,
    [activeVariants, selectedVariantId]
  );

  const effectiveBasePrice =
    selectedVariant && selectedVariant.price !== null && selectedVariant.price !== undefined
      ? Number(selectedVariant.price)
      : Number(product.base_price ?? (product as any).price ?? 0);
  const effectiveComparePrice =
    selectedVariant &&
    selectedVariant.compare_at_price !== undefined &&
    selectedVariant.compare_at_price !== null
      ? Number(selectedVariant.compare_at_price)
      : product.compare_at_price !== undefined && product.compare_at_price !== null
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

  const rawStock = selectedVariant
    ? selectedVariant.stock_quantity
    : (product as any).stock_quantity ?? (product as any).stock;
  const effectiveStock = rawStock !== undefined ? Number(rawStock) : undefined;
  const isOutOfStock = selectedVariant
    ? !(selectedVariant.in_stock ?? (selectedVariant.stock_quantity ?? 0) > 0)
    : (product as any).in_stock !== undefined
      ? !Boolean((product as any).in_stock)
      : effectiveStock !== undefined && effectiveStock <= 0;

  const [activeIndex, setActiveIndex] = React.useState(0);
  const [isHovering, setIsHovering] = React.useState(false);
  const intervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const preloadedRef = React.useRef<Set<string>>(new Set());

  const imageUrls = React.useMemo(() => {
    const rawList = Array.isArray((product as any).images) ? (product as any).images : [];
    const sortedList = [...rawList].sort(
      (a: any, b: any) => Number(a?.display_order ?? a?.sort_order ?? 0) - Number(b?.display_order ?? b?.sort_order ?? 0)
    );
    const primaryCandidate =
      product.image_url ||
      sortedList.find((img: any) => img?.is_primary)?.image_url ||
      sortedList.find((img: any) => img?.is_primary)?.url ||
      sortedList[0]?.image_url ||
      sortedList[0]?.url ||
      null;

    const urls: string[] = [];
    if (primaryCandidate && typeof primaryCandidate === "string") {
      urls.push(primaryCandidate);
    }
    for (const img of sortedList) {
      const candidate = img?.image_url || img?.url;
      if (candidate && typeof candidate === "string" && !urls.includes(candidate)) {
        urls.push(candidate);
      }
    }
    return urls;
  }, [product]);

  const hasSlideshow = imageUrls.length > 1;
  const safeActiveIndex = activeIndex < imageUrls.length ? activeIndex : 0;

  const preloadUrl = React.useCallback((url?: string) => {
    if (!url || typeof window === "undefined") return;
    if (preloadedRef.current.has(url)) return;
    preloadedRef.current.add(url);
    const img = new window.Image();
    img.src = url;
  }, []);

  const clearSlideshowTimer = React.useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => clearSlideshowTimer();
  }, [clearSlideshowTimer]);

  React.useEffect(() => {
    if (!isHovering || !hasSlideshow) return;
    const nextUrl = imageUrls[(safeActiveIndex + 1) % imageUrls.length];
    preloadUrl(nextUrl);
  }, [isHovering, hasSlideshow, imageUrls, safeActiveIndex, preloadUrl]);

  const handleMouseEnter = () => {
    if (!hasSlideshow || typeof window === "undefined") return;
    // Respect touch devices and reduced-motion preferences
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    clearSlideshowTimer();
    setIsHovering(true);
    preloadUrl(imageUrls[1]);

    intervalRef.current = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % imageUrls.length);
    }, 1000);
  };

  const handleMouseLeave = () => {
    clearSlideshowTimer();
    setIsHovering(false);
    setActiveIndex(0);
  };

  const handleClick = () => {
    clearSlideshowTimer();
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
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`group relative flex h-full flex-col rounded-xl bg-white border border-[#B5D2E6] transition-all duration-300 ease-out transform-gpu motion-reduce:transition-none hover:-translate-y-2 hover:scale-[1.03] hover:z-20 hover:shadow-[0_20px_40px_-12px_rgba(120,80,20,0.22)] hover:border-amber-600/50 hover:bg-[#FFF1E7] ${className}`}
    >
      {/* Dominant Edge-to-Edge Product Photography Area */}
      <Link
        href={`/shop/product/${product.slug}`}
        onClick={handleClick}
        className="relative aspect-[4/5] w-full overflow-hidden rounded-t-[11px] bg-[#B5D2E6] flex items-center justify-center"
        tabIndex={-1}
      >
        {imageUrls.length > 0 ? (
          <>
            {imageUrls.map((src, idx) => {
              const isVisible = idx === safeActiveIndex;
              // Avoid eagerly mounting off-screen 3+ slides until card is hovered/cycled
              const shouldRender = idx === 0 || isVisible || isHovering;
              if (!shouldRender) return null;

              return (
                <SkeletonImage
                  key={src}
                  src={src}
                  alt={idx === 0 ? product.name : `${product.name} view ${idx + 1}`}
                  fill
                  priority={priority && idx === 0}
                  loading={priority && idx === 0 ? undefined : "lazy"}
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  unoptimized={
                    src.startsWith("http") ||
                    src.startsWith("blob:") ||
                    src.startsWith("data:")
                  }
                  className={`object-cover object-center transition-opacity duration-300 ease-out motion-reduce:transition-none ${
                    isVisible ? "opacity-100 z-[1]" : "opacity-0 z-0 pointer-events-none"
                  }`}
                />
              );
            })}

            {/* Subtle Desktop Slideshow Frame Dots (when hovered with 2+ images) */}
            {hasSlideshow && isHovering && (
              <div
                aria-hidden="true"
                className="hidden md:flex items-center justify-center gap-1 absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 px-2 py-1 rounded-full bg-white/85 backdrop-blur-xs border border-[#B5D2E6]/80 pointer-events-none"
              >
                {imageUrls.map((_, idx) => (
                  <span
                    key={idx}
                    className={`block h-1 rounded-full transition-all duration-300 ${
                      idx === safeActiveIndex ? "w-3.5 bg-[#326080]" : "w-1 bg-[#805232]/50"
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center p-4 text-center text-[#5A4638]">
            <span className="font-serif text-sm font-medium text-[#1E2E3B]/75">
              {product.name}
            </span>
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#A47932] font-medium mt-1">
              Kanhaiya Collection
            </span>
          </div>
        )}

        {/* Instant Local-Storage Heart / Love Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleLove(product.id);
          }}
          aria-pressed={productLoved}
          aria-label={
            productLoved
              ? `Remove ${product.name} from featured items`
              : `Love ${product.name}`
          }
          title={productLoved ? "Remove from Loved" : "Save to Our Featured Items"}
          className={`absolute top-2.5 left-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border shadow-2xs backdrop-blur-xs transition-all duration-150 active:scale-90 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#805232] ${
            productLoved
              ? "bg-[#FFF1E7]/95 border-[#326080]/35 text-[#326080]"
              : "bg-white/90 border-[#B5D2E6] text-[#5A4638] hover:border-[#805232] hover:text-[#326080]"
          }`}
        >
          <Heart
            aria-hidden="true"
            className={`h-4 w-4 transition-transform duration-150 ${
              productLoved ? "fill-[#326080] text-[#326080] scale-105" : "stroke-[1.9]"
            }`}
          />
        </button>

        {/* Quiet Out-of-Stock Marker (only when unavailable) */}
        {isOutOfStock && (
          <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#1E2E3B]/80 backdrop-blur-xs px-3 py-0.5 text-[10px] font-sans font-medium uppercase tracking-[0.14em] text-[#FFFFFF] pointer-events-none">
            {t("product.soldOut")}
          </span>
        )}

        {/* Subtle Mobile Alternate-View Switch (only when 2+ images exist) */}
        {hasSlideshow && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setActiveIndex((prev) => (prev + 1) % imageUrls.length);
            }}
            aria-label={`Toggle alternate image for ${product.name}`}
            className="md:hidden absolute top-2.5 right-2.5 z-10 h-6 px-2 rounded-full bg-white/95 backdrop-blur-xs border border-[#B5D2E6] text-[9px] font-semibold tracking-wider text-[#1E2E3B] shadow-2xs cursor-pointer"
          >
            {safeActiveIndex + 1}/{imageUrls.length}
          </button>
        )}
      </Link>

      {/* Centered Editorial Information Block */}
      <div className="flex flex-1 flex-col items-center text-center px-3 pt-3.5 pb-4 sm:px-5 sm:pt-4 sm:pb-5">
        {categoryName ? (
          <span className="text-[10px] font-sans font-medium uppercase tracking-[0.16em] text-[#5A4638] mb-1 line-clamp-1">
            {categoryName}
          </span>
        ) : null}

        {/* Centered Refined Serif Product Name */}
        <h3 className="font-serif text-[14px] min-[390px]:text-[15px] sm:text-[17px] font-medium text-[#1E2E3B] transition-colors duration-300 group-hover:text-[#326080] line-clamp-2 leading-[1.35] min-h-[2.7em]">
          <Link href={`/shop/product/${product.slug}`} onClick={handleClick}>
            {product.name}
          </Link>
        </h3>

        {/* Centered Price + Poshak Size Pills + Add-to-Cart / Quantity Stepper */}
        <div className="mt-auto pt-2 flex flex-col items-center justify-center w-full gap-2.5">
          {activeVariants.length > 0 && (
            <div
              className="flex flex-wrap items-center justify-center gap-1"
              role="group"
              aria-label={`Select size for ${product.name}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              {activeVariants.map((v) => {
                const isSelected = selectedVariant?.id === v.id;
                const variantAvailable = Boolean(
                  v.in_stock ?? (v.stock_quantity ?? 0) > 0
                );
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!variantAvailable}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedVariantId(v.id);
                    }}
                    aria-pressed={isSelected}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#326080] text-[#FFF1E7] border-[#326080]"
                        : variantAvailable
                        ? "bg-[#FFF1E7] text-[#1E2E3B] border-[#B5D2E6] hover:border-[#805232]"
                        : "bg-[#B5D2E6] text-[#5A4638] border-[#B5D2E6] line-through opacity-55 cursor-not-allowed"
                    }`}
                  >
                    {v.variant_name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5 font-sans">
            <span className="text-sm sm:text-[15px] font-semibold tracking-wide text-[#805232]">
              {formattedPrice}
            </span>
            {formattedComparePrice ? (
              <span className="text-[11px] sm:text-xs text-[#5A4638] line-through">
                {formattedComparePrice}
              </span>
            ) : null}
            {discountPercent ? (
              <span className="text-[10px] sm:text-[11px] font-semibold tracking-wide text-[#B83232]">
                {t("product.discountOff", { percent: discountPercent })}
              </span>
            ) : null}
          </div>

          <div className="w-full flex items-center justify-center">
            <AddToCartButton
              productId={product.id}
              productName={product.name}
              productSlug={product.slug}
              variantId={selectedVariant?.id || null}
              stockQuantity={effectiveStock}
              isOutOfStock={isOutOfStock}
              className="w-full max-w-[172px] rounded-md"
            />
          </div>
        </div>
      </div>
    </article>
  );
}
