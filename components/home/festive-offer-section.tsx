"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { FestiveOffer, Product, Category } from "@/lib/store";
import type { FestiveCampaign } from "@/lib/data/cms";
import { HorizontalProductRow } from "@/components/ui/horizontal-product-row";
import { ArrowRight, Flame, ChevronLeft, ChevronRight, Pause, Play, Sparkles } from "lucide-react";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

interface FestiveOfferSectionProps {
  offer?: FestiveOffer;
  campaigns?: FestiveCampaign[];
  products: Product[];
  categories: Category[];
}

export function FestiveOfferSection({
  offer,
  campaigns: initialCampaigns,
  products: initialProducts,
  categories,
}: FestiveOfferSectionProps) {
  const [campaigns, setCampaigns] = useState<FestiveCampaign[]>(() => {
    return initialCampaigns && initialCampaigns.length > 0 ? initialCampaigns : [];
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (initialCampaigns) {
      setCampaigns(initialCampaigns);
    }
  }, [initialCampaigns]);

  // Filter only active, date-eligible campaigns in display order
  const activeCampaigns = useMemo(() => {
    const nowMs = Date.now();
    return campaigns
      .filter((c) => {
        if (c.is_active === false) return false;
        if (c.starts_at) {
          const startMs = new Date(c.starts_at).getTime();
          if (Number.isFinite(startMs) && startMs > nowMs) return false;
        }
        if (c.ends_at) {
          const endMs = new Date(c.ends_at).getTime();
          if (Number.isFinite(endMs) && endMs < nowMs) return false;
        }
        return true;
      })
      .sort((a, b) => Number(a.display_order ?? 0) - Number(b.display_order ?? 0));
  }, [campaigns]);

  // Adjust index if out of bounds
  useEffect(() => {
    if (currentIndex >= activeCampaigns.length && activeCampaigns.length > 0) {
      setCurrentIndex(0);
    }
  }, [activeCampaigns.length, currentIndex]);

  // Automatic slideshow rotation for multiple active campaigns
  useEffect(() => {
    if (activeCampaigns.length <= 1 || isPaused) return;

    timerRef.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeCampaigns.length);
    }, 6000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [activeCampaigns.length, isPaused]);

  // Fallback for legacy single festive offer if no multi-campaigns are configured
  if (activeCampaigns.length === 0) {
    if (!offer || !offer.enabled || !initialProducts || initialProducts.length === 0) {
      return null; // Completely disappear from storefront if disabled
    }

    const legacyProducts = initialProducts.filter((p) =>
      offer.product_ids?.includes(p.id)
    );
    if (legacyProducts.length === 0) return null;

    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

    return (
      <section
        aria-label="Festive Offers"
        className={`relative py-10 sm:py-20 ${
          isAmbientBgEnabled()
            ? "ambient-band-ivory"
            : "bg-gradient-to-b from-[#FFFFFF] via-[#FFFCF5] to-[#FFFFFF]"
        } border-b border-[#EAE2D5]/60 transition-colors`}
      >
        <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-[#EAE2D5] bg-[#FFFFFF]/95 p-4 sm:p-8 lg:p-10 shadow-[0_8px_30px_rgba(41,32,29,0.05)]">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 sm:mb-10 gap-4 pb-5 border-b border-[#EAE2D5]">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFCF5] border border-[#EAE2D5] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#AE8128] mb-2.5 font-sans">
                  <Flame className="h-3.5 w-3.5 text-[#C99A32]" />
                  <span>Festive Campaign</span>
                </div>
                <h2 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-medium tracking-tight text-[#29201D]">
                  {offer.title || "Festive Offerings"}
                </h2>
                {offer.subtitle && (
                  <p className="mt-1.5 text-xs sm:text-sm text-[#776D64] font-sans font-normal max-w-xl">
                    {offer.subtitle}
                  </p>
                )}
              </div>

              <Link
                href="/shop"
                className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#800020] hover:bg-[#5B1025] text-xs sm:text-sm font-semibold text-[#FFFCF5] transition-all font-sans shrink-0 shadow-xs"
              >
                <span>Explore Festive Catalog</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 text-[#E5C77F]" />
              </Link>
            </div>

            <HorizontalProductRow
              products={legacyProducts}
              categoryMap={categoryMap}
            />
          </div>
        </div>
      </section>
    );
  }

  // Active Multi-Campaign Slideshow
  const currentCampaign = activeCampaigns[currentIndex] || activeCampaigns[0];
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  // Selected products for this active campaign
  const campaignProductSet = new Set(currentCampaign.product_ids || []);
  const rawCampaignProducts = initialProducts.filter((p) =>
    campaignProductSet.has(p.id)
  );

  // Apply explicit numerical discount ONLY if defined & > 0
  const campaignProducts = rawCampaignProducts.map((p) => {
    if (
      currentCampaign.discount_percent !== null &&
      currentCampaign.discount_percent !== undefined &&
      currentCampaign.discount_percent > 0
    ) {
      const discountedPrice = Math.round(
        p.base_price * (1 - currentCampaign.discount_percent / 100)
      );
      return {
        ...p,
        compare_at_price: p.base_price,
        base_price: discountedPrice,
      };
    }
    return p;
  });

  const handlePrev = (e: React.MouseEvent) => {
    e.preventDefault();
    setCurrentIndex((prev) => (prev - 1 + activeCampaigns.length) % activeCampaigns.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.preventDefault();
    setCurrentIndex((prev) => (prev + 1) % activeCampaigns.length);
  };

  return (
    <section
      aria-label="Festive Campaign"
      className={`relative py-10 sm:py-16 lg:py-20 ${
        isAmbientBgEnabled()
          ? "ambient-band-ivory"
          : "bg-[#FFFFFF]"
      } border-b border-[#EAE2D5]/80 transition-colors select-none`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
        {/* Ivory White × Temple Gold × Tilak Maroon Editorial Campaign Showcase */}
        <div className="rounded-3xl border border-[#EAE2D5] bg-[#FFFFFF]/95 p-4 sm:p-8 lg:p-10 shadow-[0_8px_30px_rgba(41,32,29,0.05)] space-y-6 sm:space-y-8 transition-all duration-300">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#EAE2D5]">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFCF5] border border-[#EAE2D5] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#AE8128] font-sans">
                <Flame className="h-3.5 w-3.5 text-[#C99A32]" />
                <span>Festive Campaign</span>
                {currentCampaign.discount_tag && (
                  <span className="ml-1 pl-2 border-l border-[#C99A32]/40 text-[#800020] font-semibold">
                    {currentCampaign.discount_tag}
                  </span>
                )}
              </div>
              {currentCampaign.coupon_code && (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#800020]/8 border border-[#800020]/25 text-[#800020] text-xs font-mono font-bold tracking-wider">
                  Code: {currentCampaign.coupon_code}
                </span>
              )}
              {currentCampaign.ends_at && (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFFCF5] border border-[#EAE2D5] text-[#776D64] text-[11px] font-medium">
                  Valid till{" "}
                  {new Date(currentCampaign.ends_at).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>
              <h2 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-medium tracking-tight text-[#29201D]">
                {currentCampaign.name}
              </h2>
              {currentCampaign.description && (
                <p className="mt-2 text-xs sm:text-sm text-[#776D64] font-sans font-normal max-w-2xl leading-relaxed">
                  {currentCampaign.description}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {/* Slideshow Controls (rendered if multiple campaigns) */}
              {activeCampaigns.length > 1 && (
                <div className="flex items-center gap-1 bg-[#FFFCF5] p-1 rounded-xl border border-[#EAE2D5]">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous campaign"
                    className="p-1.5 rounded-lg text-[#29201D] hover:bg-white hover:text-[#800020] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPaused(!isPaused)}
                    aria-label={isPaused ? "Resume slideshow" : "Pause slideshow"}
                    className="p-1.5 rounded-lg text-[#29201D] hover:bg-white hover:text-[#800020] transition-colors cursor-pointer"
                    title={isPaused ? "Resume rotation" : "Pause rotation"}
                  >
                    {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next campaign"
                    className="p-1.5 rounded-lg text-[#29201D] hover:bg-white hover:text-[#800020] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              <Link
                href="/shop"
                className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#800020] hover:bg-[#5B1025] text-xs sm:text-sm font-semibold text-[#FFFCF5] transition-all font-sans shrink-0 shadow-xs"
              >
                <span>Explore All</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 text-[#E5C77F]" />
              </Link>
            </div>
          </div>

          {/* Optional Banner Showcase Image (maps image_url and banner_image_url consistently) */}
          {(() => {
            const bannerImageUrl =
              currentCampaign.image_url || currentCampaign.banner_image_url || null;
            const discountValue = Number(currentCampaign.discount_percent ?? 0);

            if (bannerImageUrl) {
              return (
                <div className="group/banner relative w-full aspect-[16/9] sm:aspect-[21/9] lg:aspect-[24/9] min-h-[180px] max-h-[340px] rounded-2xl overflow-hidden border border-[#C99A32]/35 shadow-sm bg-[#29201D]">
                  <Image
                    src={bannerImageUrl}
                    alt={currentCampaign.name}
                    fill
                    sizes="(max-width: 1024px) 100vw, 1200px"
                    loading="lazy"
                    unoptimized={
                      bannerImageUrl.startsWith("http") ||
                      bannerImageUrl.startsWith("data:")
                    }
                    className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/banner:scale-[1.02]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#29201D]/85 via-[#29201D]/30 to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-4 right-4 sm:bottom-5 sm:left-6 sm:right-6 text-white flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div>
                      {discountValue > 0 && (
                        <span className="inline-block px-3 py-1 rounded-full bg-[#800020] border border-[#C99A32]/50 text-[#FFFCF5] font-sans text-[10px] sm:text-xs font-bold uppercase tracking-wider mb-1.5 shadow-sm">
                          Special -{discountValue}% Off Selected Items
                        </span>
                      )}
                      <h3 className="font-serif text-base sm:text-2xl font-medium tracking-tight text-[#FFFCF5]">
                        {currentCampaign.name}
                      </h3>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              /* Clean Devotional Bannerless Card: Never displays broken media tags */
              <div className="relative w-full rounded-2xl overflow-hidden border border-[#C99A32]/40 bg-gradient-to-r from-[#5B1025] via-[#800020] to-[#5B1025] p-6 sm:p-8 text-[#FFFFFF] shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#E5C77F] text-xs font-bold uppercase tracking-wider border border-[#E5C77F]/35 font-sans">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Sacred Temple Special</span>
                      {discountValue > 0 && (
                        <span className="ml-1 text-white font-black">
                          · Flat {discountValue}% Discount Applied
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-xl sm:text-2xl lg:text-3xl font-medium text-[#FFFCF5]">
                      {currentCampaign.name}
                    </h3>
                    {currentCampaign.description && (
                      <p className="text-xs sm:text-sm text-[#F8F3E9]/90 font-sans leading-relaxed">
                        {currentCampaign.description}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFFCF5] text-[#800020] border border-[#E5C77F]/50 text-xs font-bold font-sans shadow-sm">
                      <span>{campaignProducts.length} Sacred Items Featured</span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Horizontally Scrollable Campaign Products */}
          {campaignProducts.length > 0 ? (
            <div className="space-y-2">
              <HorizontalProductRow
                products={campaignProducts}
                categoryMap={categoryMap}
              />
            </div>
          ) : (
            <div className="p-8 text-center rounded-2xl border border-dashed border-[#EAE2D5] bg-[#FFFCF5]/60 text-xs text-[#776D64]">
              No products currently assigned to this festive campaign.
            </div>
          )}

          {/* Slide Indicator Dots */}
          {activeCampaigns.length > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              {activeCampaigns.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === currentIndex
                      ? "w-7 bg-[#800020]"
                      : "w-2 bg-[#EAE2D5] hover:bg-[#C99A32]"
                  }`}
                  aria-label={`Jump to campaign slide ${idx + 1}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
