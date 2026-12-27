"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import type { Category, Product } from "@/lib/store";
import { AddToCartButton } from "@/components/cart/add-to-cart-button";
import { useCart } from "@/components/cart/cart-context";
import { isSizedCategory } from "@/lib/sizing";
import { useLovedProducts } from "@/components/loved/loved-context";

interface ExploreProductsSectionProps {
  products: Product[];
  categories: Category[];
  bestsellerIds?: string[];
}

interface FilterTab {
  key: string;
  label: string;
  href: string;
  categoryId?: string;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function CarouselProductCard({
  product,
  badgeText,
  categoryName,
}: {
  product: Product;
  badgeText: "BESTSELLER" | "NEW" | null;
  categoryName?: string;
}) {
  const { isLoved, toggleLove, hydrated } = useLovedProducts();
  const { openQuickAdd } = useCart();
  const loved = hydrated && isLoved(product.id);

  const hasSizing = useMemo(
    () =>
      isSizedCategory({
        categoryName: categoryName || product.category?.name,
        categorySlug: product.category?.slug,
        productName: product.name,
        productSlug: product.slug,
      }),
    [categoryName, product.category?.name, product.category?.slug, product.name, product.slug]
  );

  const activeVariants = useMemo(
    () =>
      hasSizing
        ? (Array.isArray(product.variants) ? product.variants : []).filter((v) => {
            if (!v || v.is_active === false) return false;
            if (v.variant_name.trim().toLowerCase() === "custom size") {
              return Number(v.price ?? 0) > 0 && Number(v.stock_quantity ?? 0) > 0;
            }
            return true;
          })
        : [],
    [hasSizing, product.variants]
  );

  const inStockVariants = useMemo(
    () =>
      activeVariants.filter(
        (v) =>
          v.is_active !== false &&
          Number(v.price ?? 0) > 0 &&
          Number(v.stock_quantity ?? 0) > 0
      ),
    [activeVariants]
  );

  const firstInStock = inStockVariants[0] || null;
  const minInStockPrice =
    inStockVariants.length > 0
      ? Math.min(...inStockVariants.map((v) => Number(v.price)))
      : 0;
  const maxInStockPrice =
    inStockVariants.length > 0
      ? Math.max(...inStockVariants.map((v) => Number(v.price)))
      : 0;
  const hasMultipleDistinctPrices =
    hasSizing && inStockVariants.length > 1 && minInStockPrice < maxInStockPrice;

  const displayPrice = hasSizing ? minInStockPrice : Number(product.base_price ?? 0);
  const comparePrice = hasSizing
    ? firstInStock?.compare_at_price ?? product.compare_at_price ?? null
    : product.compare_at_price ?? null;
  const effectiveStock = hasSizing
    ? firstInStock
      ? Number(firstInStock.stock_quantity ?? 0)
      : 0
    : Number(product.stock_quantity ?? 0);
  const isOutOfStock = hasSizing
    ? inStockVariants.length === 0
    : displayPrice <= 0 || effectiveStock <= 0;

  const primaryImg =
    product.image_url ||
    product.images?.find((img) => img.is_primary)?.image_url ||
    product.images?.[0]?.image_url ||
    null;

  return (
    <article className="group shrink-0 w-[72%] sm:w-[45%] md:w-[30%] lg:w-[24%] snap-start flex flex-col rounded-sm border border-[#E6D8C0] bg-white overflow-hidden transition-all duration-300 hover:border-[#D49B38] hover:shadow-md">
      {/* Portrait 3:4 Image Frame */}
      <Link
        href={`/shop/product/${product.slug}`}
        className="relative aspect-[3/4] w-full overflow-hidden bg-[#FAF4E8] block"
      >
        {primaryImg ? (
          <Image
            src={primaryImg}
            alt={product.name}
            fill
            loading="lazy"
            sizes="(max-width: 640px) 72vw, (max-width: 1024px) 32vw, 24vw"
            unoptimized={
              primaryImg.startsWith("http") ||
              primaryImg.startsWith("blob:") ||
              primaryImg.startsWith("data:")
            }
            className="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-4 text-center text-xs font-serif text-[#261A14]">
            {product.name}
          </div>
        )}

        {/* Top-Left Badge */}
        {badgeText && (
          <span className="absolute top-3 left-3 z-10 rounded-sm bg-[#FAF4E8]/95 border border-[#D49B38]/40 px-2.5 py-0.5 text-[10px] font-sans font-semibold uppercase tracking-wider text-[#9E2A47]">
            {badgeText}
          </span>
        )}

        {/* Top-Right Wishlist Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleLove(product.id);
          }}
          aria-pressed={loved}
          aria-label={loved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className={`absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-xs transition-all cursor-pointer ${
            loved
              ? "bg-[#FAF4E8] border-[#2C1810]/40 text-[#2C1810]"
              : "bg-white/90 border-[#E6D8C0] text-[#261A14] hover:text-[#2C1810]"
          }`}
        >
          <Heart
            className={`h-4 w-4 ${loved ? "fill-[#2C1810] text-[#2C1810]" : ""}`}
          />
        </button>
      </Link>

      {/* Product Details */}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4 space-y-2.5 bg-white">
        {categoryName ? (
          <span className="text-[10px] font-sans font-semibold uppercase tracking-[0.16em] text-[#261A14] truncate">
            {categoryName}
          </span>
        ) : null}

        <h3 className="font-sans text-[14px] sm:text-[15px] font-medium text-[#2C1810] group-hover:text-[#9E2A47] transition-colors line-clamp-2 leading-snug min-h-[2.6em]">
          <Link href={`/shop/product/${product.slug}`}>{product.name}</Link>
        </h3>

        <div className="mt-auto pt-1 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            {isOutOfStock ? (
              <span className="text-sm sm:text-[15px] font-semibold text-[#B91C1C]">
                Out of Stock
              </span>
            ) : (
              <>
                <span className="text-sm sm:text-[15px] font-bold text-[#9E2A47] tabular-nums">
                  {hasMultipleDistinctPrices
                    ? `From ${formatInr(displayPrice)}`
                    : formatInr(displayPrice)}
                </span>
                {comparePrice && comparePrice > displayPrice ? (
                  <span className="text-[11px] text-[#261A14] line-through tabular-nums">
                    {formatInr(comparePrice)}
                  </span>
                ) : null}
              </>
            )}
          </div>
        </div>

        <div className="pt-1 flex justify-center">
          <AddToCartButton
            productId={product.id}
            productName={product.name}
            productSlug={product.slug}
            variantId={firstInStock?.id || null}
            stockQuantity={effectiveStock}
            isOutOfStock={isOutOfStock}
            onSelectSizeClick={
              !isOutOfStock &&
              (activeVariants.length > 1 ||
                activeVariants.some(
                  (v) => v.variant_name.trim().toLowerCase() === "custom size"
                ))
                ? () =>
                    openQuickAdd({
                      id: product.id,
                      name: product.name,
                      image_url: primaryImg,
                      variants: activeVariants,
                    })
                : undefined
            }
            className="w-full rounded-lg"
          />
        </div>
      </div>
    </article>
  );
}

export function ExploreProductsSection({
  products,
  categories,
  bestsellerIds = [],
}: ExploreProductsSectionProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [activeTabKey, setActiveTabKey] = useState<string>("new-arrivals");

  const activeProducts = useMemo(
    () => (Array.isArray(products) ? products.filter((p) => p && p.is_active !== false) : []),
    [products]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const bestsellerSet = useMemo(() => new Set(bestsellerIds), [bestsellerIds]);

  const tabs: FilterTab[] = useMemo(() => {
    const roots = (Array.isArray(categories) ? categories : [])
      .filter((c) => c && !c.parent_id && c.is_active !== false)
      .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

    return [
      { key: "new-arrivals", label: "NEW ARRIVALS", href: "/shop?sort=newest" },
      { key: "bestsellers", label: "BESTSELLERS", href: "/shop?sort=bestsellers" },
      ...roots.map((r) => ({
        key: `cat-${r.id}`,
        label: r.name.toUpperCase(),
        href: `/shop?category=${encodeURIComponent(r.slug)}`,
        categoryId: r.id,
      })),
    ];
  }, [categories]);

  const activeTab = tabs.find((t) => t.key === activeTabKey) || tabs[0];

  const filteredProducts = useMemo(() => {
    if (!activeTab) return [];

    if (activeTab.key === "new-arrivals") {
      return [...activeProducts]
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
        .slice(0, 12);
    }

    if (activeTab.key === "bestsellers") {
      const flagged = activeProducts.filter(
        (p) => bestsellerSet.has(p.id) || p.is_featured_top_seller
      );
      return (flagged.length > 0 ? flagged : activeProducts).slice(0, 12);
    }

    if (activeTab.categoryId) {
      const catIds = new Set<string>([activeTab.categoryId]);
      for (const c of categories) {
        if (c.parent_id === activeTab.categoryId) catIds.add(c.id);
      }
      for (const c of categories) {
        if (c.parent_id && catIds.has(c.parent_id)) catIds.add(c.id);
      }

      const matched = activeProducts.filter(
        (p) =>
          (p.category_id && catIds.has(p.category_id)) ||
          (p.subcategory_id && catIds.has(p.subcategory_id)) ||
          (p.sub_subcategory_id && catIds.has(p.sub_subcategory_id))
      );
      return matched.slice(0, 12);
    }

    return activeProducts.slice(0, 12);
  }, [activeTab, activeProducts, bestsellerSet, categories]);

  if (activeProducts.length === 0) return null;

  const scrollRail = (direction: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <section
      aria-label="Top Picks for Your Thakur Ji"
      className="w-full bg-transparent border-b border-[#E6D8C0]/60 py-14 sm:py-20"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* 1. Horizontal Header Row: Left Title + Right VIEW ALL */}
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#2C1810] leading-[1.18]">
            Top Picks <span className="italic font-normal">for Your Thakur Ji</span>
          </h2>

          <Link
            href={activeTab?.href || "/shop"}
            className="text-xs sm:text-sm font-sans font-semibold uppercase tracking-[0.16em] text-[#2C1810] hover:text-[#9E2A47] underline underline-offset-4 transition-colors shrink-0"
          >
            VIEW ALL
          </Link>
        </div>

        {/* 2. Single-Line Category Tabs */}
        <div
          role="tablist"
          aria-label="Filter Top Picks"
          style={{ touchAction: "pan-x pan-y" }}
          className="flex items-center gap-6 overflow-x-auto overscroll-x-contain no-scrollbar whitespace-nowrap border-b border-[#E6D8C0]/40 mb-7"
        >
          {tabs.map((tab) => {
            const isActive = tab.key === activeTab?.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveTabKey(tab.key);
                  if (railRef.current) railRef.current.scrollLeft = 0;
                }}
                className={`pb-3 text-xs sm:text-sm tracking-wider font-medium uppercase transition-colors border-b-2 cursor-pointer shrink-0 ${
                  isActive
                    ? "text-[#2C1810] border-[#2C1810]"
                    : "text-[#261A14] border-transparent hover:text-[#2C1810]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 3. Single-Line Horizontal Product Carousel */}
        <div className="relative group/rail">
          {filteredProducts.length > 0 ? (
            <>
              <div
                ref={railRef}
                style={{ touchAction: "pan-x pan-y" }}
                className="flex gap-4 sm:gap-5 overflow-x-auto overscroll-x-contain snap-x snap-mandatory scroll-smooth no-scrollbar pb-2"
              >
                {filteredProducts.map((product) => {
                  const badgeText: "BESTSELLER" | "NEW" | null =
                    bestsellerSet.has(product.id) || product.is_featured_top_seller
                      ? "BESTSELLER"
                      : activeTab?.key === "new-arrivals"
                        ? "NEW"
                        : null;

                  return (
                    <CarouselProductCard
                      key={product.id}
                      product={product}
                      badgeText={badgeText}
                      categoryName={
                        product.category_id
                          ? categoryMap.get(product.category_id)
                          : undefined
                      }
                    />
                  );
                })}
              </div>

              {/* Desktop Carousel Arrows */}
              {filteredProducts.length > 3 && (
                <>
                  <button
                    type="button"
                    onClick={() => scrollRail(-1)}
                    aria-label="Scroll products left"
                    className="hidden md:flex absolute -left-3 top-[40%] -translate-y-1/2 z-20 h-10 w-10 items-center justify-center rounded-full bg-[#2C1810] text-[#FAF4E8] shadow-md opacity-0 group-hover/rail:opacity-100 hover:bg-[#3E2216] transition-all cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollRail(1)}
                    aria-label="Scroll products right"
                    className="hidden md:flex absolute -right-3 top-[40%] -translate-y-1/2 z-20 h-10 w-10 items-center justify-center rounded-full bg-[#2C1810] text-[#FAF4E8] shadow-md opacity-0 group-hover/rail:opacity-100 hover:bg-[#3E2216] transition-all cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-[#E6D8C0]/60 bg-white/70 p-8 text-center text-sm text-[#261A14]">
              No products found in this category yet.{" "}
              <Link
                href={activeTab?.href || "/shop"}
                className="font-semibold text-[#2C1810] underline"
              >
                Explore full catalog
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
