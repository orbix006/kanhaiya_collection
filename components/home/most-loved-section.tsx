"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { Heart, Star, ArrowRight } from "lucide-react";
import type { Product } from "@/lib/store";
import { SkeletonImage } from "@/components/ui/skeleton-image";
import { RevealOnScroll } from "@/components/ui/reveal-on-scroll";
import { useI18n } from "@/lib/i18n/client";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { isSizedCategory } from "@/lib/sizing";

interface MostLovedSectionProps {
  products: Product[];
}

function formatInr(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function getPrimaryImage(product: Product): string | null {
  if (product.image_url) return product.image_url;
  const images = Array.isArray(product.images) ? product.images : [];
  return (
    images.find((img) => img.is_primary)?.image_url ||
    images[0]?.image_url ||
    null
  );
}

function resolveProductTitle(product: Product, _lang: string): string {
  return product.name;
}

function getProductDiscount(product: Product): {
  price: number;
  compareAt: number | null;
  discountPercent: number | null;
  isOutOfStock: boolean;
} {
  const hasSizing = isSizedCategory({
    categoryName: product.category?.name,
    categorySlug: product.category?.slug,
    productName: product.name,
    productSlug: product.slug,
  });

  if (!hasSizing) {
    const price = Number(product.base_price ?? 0);
    const stock = Number(product.stock_quantity ?? 0);
    const isOutOfStock = price <= 0 || stock <= 0;
    const rawCompare = product.compare_at_price;
    const compareAt =
      !isOutOfStock &&
      rawCompare !== null &&
      rawCompare !== undefined &&
      Number(rawCompare) > price
        ? Number(rawCompare)
        : null;
    const discountPercent =
      compareAt && compareAt > price
        ? Math.round(((compareAt - price) / compareAt) * 100)
        : null;
    return { price, compareAt, discountPercent, isOutOfStock };
  }

  const variants = Array.isArray(product.variants) ? product.variants : [];
  const inStockVariants = variants.filter(
    (v) =>
      v &&
      v.is_active !== false &&
      Number(v.price ?? 0) > 0 &&
      Number(v.stock_quantity ?? 0) > 0
  );
  const isOutOfStock = inStockVariants.length === 0;
  const price =
    inStockVariants.length > 0
      ? Math.min(...inStockVariants.map((v) => Number(v.price)))
      : 0;
  const rawCompare = product.compare_at_price;
  const compareAt =
    !isOutOfStock &&
    rawCompare !== null &&
    rawCompare !== undefined &&
    Number(rawCompare) > price
      ? Number(rawCompare)
      : null;
  const discountPercent =
    compareAt && compareAt > price
      ? Math.round(((compareAt - price) / compareAt) * 100)
      : null;
  return { price, compareAt, discountPercent, isOutOfStock };
}

function isProductLowStock(product: Product): boolean {
  const stock = Number(product.stock_quantity ?? 0);
  const threshold = Number(product.low_stock_threshold ?? 5);
  return stock > 0 && threshold > 0 && stock <= threshold;
}

function LovedHeartBadge({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--card)_94%,transparent)] border border-[color-mix(in_srgb,var(--primary)_45%,transparent)] ring-1 ring-rose-300/60 px-2.5 py-1 text-[11px] font-sans font-semibold text-[var(--foreground)] shadow-xs backdrop-blur-xs">
      <Heart
        aria-hidden="true"
        className="h-3 w-3 fill-[#2C1810] text-[#2C1810]"
      />
      {label ? <span>{label}</span> : <span className="sr-only">Curated Love Pick</span>}
    </span>
  );
}

function EditorialProductCard({
  product,
  lang,
  t,
  sizes,
  className = "",
}: {
  product: Product;
  lang: string;
  t: (key: string, vars?: Record<string, string | number>) => string;
  sizes: string;
  className?: string;
}) {
  const title = resolveProductTitle(product, lang);
  const imageUrl = getPrimaryImage(product);
  const { price, compareAt, discountPercent, isOutOfStock } = getProductDiscount(product);
  const showLowStock = isProductLowStock(product);
  const hasRealRating =
    Number(product.avg_rating || 0) > 0 && Number(product.review_count || 0) > 0;
  const href = `/shop/product/${product.slug}`;

  return (
    <Link
      href={href}
      className={`loved-card-trigger group block rounded-[22px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--background)] ${className}`}
    >
      <article className="flex flex-col h-full">
        {/* Double-line arch topped portrait frame */}
        <div className="loved-arch-card-outer relative">
          <div className="loved-arch-card-inner relative aspect-[3/4] w-full">
            {imageUrl ? (
              <SkeletonImage
                src={imageUrl}
                alt={title}
                fill
                loading="lazy"
                sizes={sizes}
                unoptimized={
                  imageUrl.startsWith("http") ||
                  imageUrl.startsWith("blob:") ||
                  imageUrl.startsWith("data:")
                }
                className="loved-arch-img object-cover object-center"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-4 text-center">
                <span className="font-serif text-sm text-[var(--foreground)]/75">
                  {title}
                </span>
              </div>
            )}

            {/* Top center heart badge */}
            <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-10">
              <LovedHeartBadge />
            </div>

            {/* Real discount badge (only when real compare_at_price > price exists) */}
            {discountPercent !== null && (
              <span className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 rounded-full bg-[color-mix(in_srgb,var(--card)_94%,transparent)] border border-[color-mix(in_srgb,var(--border)_90%,transparent)] px-2.5 py-0.5 text-[11px] font-sans font-semibold text-[var(--foreground)] backdrop-blur-xs">
                {t("product.savePercent", { percent: discountPercent })}
              </span>
            )}

            {/* Real low stock badge (only when stock <= threshold) */}
            {showLowStock && (
              <span className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 rounded-full bg-rose-50/95 border border-rose-200 px-2.5 py-0.5 text-[11px] font-sans font-semibold text-rose-900 backdrop-blur-xs">
                {t("home.mostLovedLowStock")}
              </span>
            )}
          </div>
        </div>

        {/* Quiet Editorial Text Area */}
        <div className="flex flex-1 flex-col items-center text-center pt-3.5 px-1.5">
          <h3 className="font-serif text-[15px] sm:text-base font-medium text-[var(--foreground)] group-hover:text-[var(--primary)] transition-colors line-clamp-2 leading-[1.45] min-h-[2.9em]">
            {title}
          </h3>

          {hasRealRating && (
            <div className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)] font-sans">
              <Star
                aria-hidden="true"
                className="h-3.5 w-3.5 fill-[#9E2A47] text-[#9E2A47]"
              />
              <span className="font-semibold text-[var(--foreground)]">
                {Number(product.avg_rating).toFixed(1)}
              </span>
              <span>({product.review_count})</span>
            </div>
          )}

          <div className="mt-1.5 flex flex-wrap items-baseline justify-center gap-x-2 font-sans">
            {isOutOfStock ? (
              <span className="text-sm sm:text-[15px] font-semibold text-[#B91C1C]">
                {t("product.outOfStock")}
              </span>
            ) : (
              <>
                <span className="text-sm sm:text-[15px] font-bold text-[var(--foreground)]">
                  {formatInr(price)}
                </span>
                {compareAt !== null && (
                  <span className="text-xs text-[var(--muted-foreground)] line-through font-normal">
                    {formatInr(compareAt)}
                  </span>
                )}
              </>
            )}
          </div>

          <span className="mt-2.5 inline-flex min-h-[44px] items-center justify-center gap-1 text-xs font-sans font-semibold text-[var(--primary)] group-hover:underline">
            <span>
              {product.has_sizes
                ? t("home.mostLovedChooseSize")
                : t("home.mostLovedView")}
            </span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </span>
        </div>
      </article>
    </Link>
  );
}

export function MostLovedSection({ products }: MostLovedSectionProps) {
  const { lang, t } = useI18n();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  if (!products || products.length < 3) {
    return null;
  }

  const featured = products[0];
  const secondary = products.slice(1);
  const featuredTitle = resolveProductTitle(featured, lang);
  const featuredImageUrl = getPrimaryImage(featured);
  const {
    price: featuredPrice,
    compareAt: featuredCompareAt,
    discountPercent: featuredDiscount,
    isOutOfStock: featuredOutOfStock,
  } = getProductDiscount(featured);
  const featuredLowStock = isProductLowStock(featured);
  const featuredHasRating =
    Number(featured.avg_rating || 0) > 0 && Number(featured.review_count || 0) > 0;
  const featuredHref = `/shop/product/${featured.slug}`;

  // Adaptive desktop grid columns so 3 or 4 total items never leave orphan holes
  const desktopGridClass =
    secondary.length === 2
      ? "grid grid-cols-2 gap-5 sm:gap-6 items-start"
      : secondary.length === 3
        ? "grid grid-cols-3 gap-5 items-start"
        : secondary.length === 4
          ? "grid grid-cols-2 gap-5 sm:gap-6 items-start"
          : "grid grid-cols-2 xl:grid-cols-3 gap-5 sm:gap-6 items-start";

  const getStaggerClass = (idx: number): string => {
    if (secondary.length === 3) {
      return idx === 1 ? "lg:translate-y-6" : "";
    }
    if (secondary.length === 2 || secondary.length === 4) {
      return idx % 2 === 1 ? "lg:translate-y-6" : "";
    }
    // 2 cols at lg, 3 cols at xl
    return `${idx % 2 === 1 ? "lg:translate-y-6" : "lg:translate-y-0"} ${
      idx % 3 === 1 ? "xl:translate-y-6" : "xl:translate-y-0"
    }`;
  };

  const handleMobileScroll = () => {
    const el = scrollContainerRef.current;
    if (!el || secondary.length <= 1) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;
    const ratio = el.scrollLeft / maxScroll;
    const nextIdx = Math.min(
      secondary.length - 1,
      Math.max(0, Math.round(ratio * (secondary.length - 1)))
    );
    setActiveSlideIndex(nextIdx);
  };

  const scrollToSlide = (index: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const child = el.children[index] as HTMLElement | undefined;
    if (child) {
      el.scrollTo({ left: child.offsetLeft, behavior: "smooth" });
    }
    setActiveSlideIndex(index);
  };

  const progressPercent =
    secondary.length <= 1
      ? 100
      : ((activeSlideIndex + 1) / secondary.length) * 100;

  return (
    <section
      aria-labelledby="our-most-loved-heading"
      className={`${
        isAmbientBgEnabled() ? "bg-transparent" : "bg-transparent"
      } relative py-12 sm:py-16 lg:py-20 overflow-x-clip`}
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Heading + Single-Line Subtitle + Calm Gold Ornament Divider */}
        <RevealOnScroll className="flex flex-col items-center text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          <h2
            id="our-most-loved-heading"
            className="font-serif text-3xl sm:text-4xl lg:text-[2.65rem] font-medium tracking-tight text-[var(--foreground)] leading-[1.2]"
          >
            {t("home.mostLovedHeading")}
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-[var(--muted-foreground)] font-sans leading-relaxed">
            {t("home.mostLovedSubtitle")}
          </p>

          {/* Subtle Devotional Gold Divider */}
          <div
            aria-hidden="true"
            className="mt-4 flex items-center justify-center gap-3 w-40"
          >
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[color-mix(in_srgb,var(--primary)_55%,transparent)]" />
            <span className="h-2 w-2 rotate-45 border border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_22%,transparent)]" />
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[color-mix(in_srgb,var(--primary)_55%,transparent)]" />
          </div>
        </RevealOnScroll>

        {/* Editorial Composition: Featured Arch Left + Secondary Gallery Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* LEFT: Featured #1 Item inside Double-Line Temple Arch */}
          <RevealOnScroll className="lg:col-span-5 relative">
            {/* Soft radial glow behind featured arch only */}
            <div
              aria-hidden="true"
              className="loved-featured-glow pointer-events-none absolute -inset-6 rounded-full"
            />

            <Link
              href={featuredHref}
              className="loved-card-trigger group relative block rounded-[26px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--background)]"
            >
              <article className="loved-arch-outer relative">
                <div className="loved-arch-inner relative aspect-[3/4] w-full">
                  {featuredImageUrl ? (
                    <SkeletonImage
                      src={featuredImageUrl}
                      alt={featuredTitle}
                      fill
                      priority
                      sizes="(max-width: 1023px) 92vw, 38vw"
                      unoptimized={
                        featuredImageUrl.startsWith("http") ||
                        featuredImageUrl.startsWith("blob:") ||
                        featuredImageUrl.startsWith("data:")
                      }
                      className="loved-arch-img object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center p-6 text-center">
                      <span className="font-serif text-lg text-[var(--foreground)]/80">
                        {featuredTitle}
                      </span>
                    </div>
                  )}

                  {/* Top crown Heart badge */}
                  <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10">
                    <LovedHeartBadge label={t("home.mostLovedFeaturedLabel")} />
                  </div>

                  {/* Floating Glass Panel at Bottom */}
                  <div className="loved-glass-panel absolute inset-x-3.5 bottom-3.5 sm:inset-x-4 sm:bottom-4 z-10 rounded-2xl p-4 sm:p-5 shadow-md">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                      {featuredDiscount !== null && (
                        <span className="rounded-full bg-[var(--secondary)] border border-[color-mix(in_srgb,var(--primary)_35%,transparent)] px-2.5 py-0.5 text-[11px] font-sans font-semibold text-[var(--foreground)]">
                          {t("product.savePercent", { percent: featuredDiscount })}
                        </span>
                      )}
                      {featuredLowStock && (
                        <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-sans font-semibold text-rose-900">
                          {t("home.mostLovedLowStock")}
                        </span>
                      )}
                    </div>

                    <h3 className="font-serif text-lg sm:text-xl font-medium text-[var(--foreground)] group-hover:text-[var(--primary)] transition-colors line-clamp-2 leading-[1.42]">
                      {featuredTitle}
                    </h3>

                    {featuredHasRating && (
                      <div className="mt-1 inline-flex items-center gap-1 text-xs font-sans text-[var(--muted-foreground)]">
                        <Star
                          aria-hidden="true"
                          className="h-3.5 w-3.5 fill-[#9E2A47] text-[#9E2A47]"
                        />
                        <span className="font-semibold text-[var(--foreground)]">
                          {Number(featured.avg_rating).toFixed(1)}
                        </span>
                        <span>({featured.review_count})</span>
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex flex-wrap items-baseline gap-2 font-sans">
                        {featuredOutOfStock ? (
                          <span className="text-base sm:text-lg font-semibold text-[#B91C1C]">
                            {t("product.outOfStock")}
                          </span>
                        ) : (
                          <>
                            <span className="text-base sm:text-lg font-bold text-[var(--foreground)]">
                              {formatInr(featuredPrice)}
                            </span>
                            {featuredCompareAt !== null && (
                              <span className="text-xs sm:text-sm text-[var(--muted-foreground)] line-through font-normal">
                                {formatInr(featuredCompareAt)}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <span className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--foreground)] px-4 py-2 text-xs sm:text-sm font-sans font-semibold text-[var(--background)] group-hover:bg-[var(--primary)] group-hover:text-[var(--primary-foreground)] transition-colors shrink-0">
                        <span>
                          {featured.has_sizes
                            ? t("home.mostLovedChooseSize")
                            : t("home.mostLovedView")}
                        </span>
                        <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            </Link>
          </RevealOnScroll>

          {/* RIGHT (Desktop >= lg): Staggered Gallery Grid */}
          <RevealOnScroll
            delayMs={80}
            className="hidden lg:block lg:col-span-7 lg:pb-8"
          >
            <div className={desktopGridClass}>
              {secondary.map((product, idx) => (
                <div key={product.id} className={getStaggerClass(idx)}>
                  <EditorialProductCard
                    product={product}
                    lang={lang}
                    t={t}
                    sizes="(max-width: 1279px) 26vw, 18vw"
                  />
                </div>
              ))}
            </div>
          </RevealOnScroll>

          {/* BELOW FEATURED (Mobile & Tablet < lg): Native Scroll-Snap Peeking Row */}
          <div className="lg:hidden -mx-4 px-4">
            <div
              ref={scrollContainerRef}
              onScroll={handleMobileScroll}
              tabIndex={0}
              role="region"
              aria-label={t("home.mostLovedHeading")}
              className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 scrollbar-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-2xl"
            >
              {secondary.map((product) => (
                <div
                  key={product.id}
                  className="w-[78%] sm:w-[46%] shrink-0 snap-start"
                >
                  <EditorialProductCard
                    product={product}
                    lang={lang}
                    t={t}
                    sizes="(max-width: 639px) 78vw, 46vw"
                  />
                </div>
              ))}
            </div>

            {/* Thin Progress Line + Accessible Dot Controls */}
            {secondary.length > 1 && (
              <div className="mt-3 flex flex-col items-center gap-2">
                <div
                  aria-hidden="true"
                  className="h-[2px] w-36 rounded-full bg-[color-mix(in_srgb,var(--primary)_20%,transparent)] overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-center gap-1">
                  {secondary.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToSlide(idx)}
                      aria-label={`View item ${idx + 2}`}
                      aria-current={activeSlideIndex === idx ? "true" : undefined}
                      className="flex min-h-[44px] min-w-[28px] items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-full"
                    >
                      <span
                        className={`block rounded-full transition-all ${
                          activeSlideIndex === idx
                            ? "h-1.5 w-5 bg-[var(--primary)]"
                            : "h-1.5 w-1.5 bg-[color-mix(in_srgb,var(--primary)_35%,transparent)]"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
