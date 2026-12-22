"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { FestiveOffer, Product, Category } from "@/lib/store";
import type { FestiveCampaign } from "@/lib/data/cms";
import { HorizontalProductRow } from "@/components/ui/horizontal-product-row";
import { ArrowRight, Flame, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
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
        id="festive-campaign"
        aria-label="Festive Offers"
        className={`relative py-10 sm:py-20 ${
          isAmbientBgEnabled()
            ? "bg-transparent" : "bg-transparent"
        } border-b border-[#E6D8C0]/60 transition-colors`}
      >
        <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-[#E6D8C0] bg-[#FFFFFF]/95 p-4 sm:p-8 lg:p-10 shadow-[0_8px_30px_rgba(41,32,29,0.05)]">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 sm:mb-10 gap-4 pb-5 border-b border-[#E6D8C0]">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-transparent border border-[#E6D8C0] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#9E2A47] mb-2.5 font-sans">
                  <Flame className="h-3.5 w-3.5 text-[#9E2A47]" />
                  <span>Festive Campaign</span>
                </div>
                <h2 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-medium tracking-tight text-[#2C1810]">
                  {offer.title || "Festive Offerings"}
                </h2>
                {offer.subtitle && (
                  <p className="mt-1.5 text-xs sm:text-sm text-[#261A14] font-sans font-normal max-w-xl">
                    {offer.subtitle}
                  </p>
                )}
              </div>

              <Link
                href="/shop"
                className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2C1810] hover:bg-[#3E2216] text-xs sm:text-sm font-semibold text-[#FAF4E8] transition-all font-sans shrink-0 shadow-xs"
              >
                <span>Explore Festive Catalog</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 text-[#D49B38]" />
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
      id="festive-campaign"
      aria-label="Festive Campaign"
      style={{ overflowAnchor: "none" }}
      className={`relative py-10 sm:py-16 lg:py-20 ${
        isAmbientBgEnabled()
          ? "bg-transparent" : "bg-transparent"
      } border-b border-[#E6D8C0]/80 transition-colors select-none`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="container mx-auto max-w-7xl px-2.5 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
        {/* Ivory White × Temple Gold × Tilak Maroon Editorial Campaign Showcase */}
        <div className="rounded-3xl border border-[#E6D8C0] bg-[#FFFFFF]/95 p-2.5 sm:p-8 lg:p-10 shadow-[0_8px_30px_rgba(41,32,29,0.05)] space-y-5 sm:space-y-8 transition-all duration-300">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6D8C0]">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-transparent border border-[#E6D8C0] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#9E2A47] font-sans">
                <Flame className="h-3.5 w-3.5 text-[#9E2A47]" />
                <span>Festive Campaign</span>
                {currentCampaign.discount_tag && (
                  <span className="ml-1 pl-2 border-l border-[#9E2A47]/40 text-[#2C1810] font-semibold">
                    {currentCampaign.discount_tag}
                  </span>
                )}
              </div>
              {currentCampaign.coupon_code && (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#2C1810]/8 border border-[#2C1810]/25 text-[#2C1810] text-xs font-mono font-bold tracking-wider">
                  Code: {currentCampaign.coupon_code}
                </span>
              )}
              {currentCampaign.ends_at && (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FAF4E8] border border-[#E6D8C0] text-[#261A14] text-[11px] font-medium">
                  Valid till{" "}
                  {new Date(currentCampaign.ends_at).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>
              <h2 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-medium tracking-tight text-[#2C1810]">
                {currentCampaign.name}
              </h2>
              {currentCampaign.description && (
                <p className="mt-2 text-xs sm:text-sm text-[#261A14] font-sans font-normal max-w-2xl leading-relaxed">
                  {currentCampaign.description}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {/* Slideshow Controls (rendered if multiple campaigns) */}
              {activeCampaigns.length > 1 && (
                <div className="flex items-center gap-3 bg-[#FAF4E8] px-3 py-1.5 rounded-xl border border-[#E6D8C0]">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous campaign"
                    className="p-1.5 rounded-lg text-[#2C1810] hover:bg-white hover:text-[#2C1810] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next campaign"
                    className="p-1.5 rounded-lg text-[#2C1810] hover:bg-white hover:text-[#2C1810] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              <Link
                href="/shop"
                className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2C1810] hover:bg-[#3E2216] text-xs sm:text-sm font-semibold text-[#FAF4E8] transition-all font-sans shrink-0 shadow-xs"
              >
                <span>Explore All</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 text-[#D49B38]" />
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
                <div className="space-y-2.5 sm:space-y-0">
                  <div className="group/banner relative w-full aspect-[16/9] sm:aspect-[21/9] lg:h-[420px] rounded-2xl overflow-hidden border border-[#9E2A47]/35 shadow-sm bg-[#FAF4E8]">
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
                      className="w-full h-full object-contain sm:object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:group-hover/banner:scale-[1.02]"
                    />
                    <div className="hidden sm:block absolute inset-0 bg-gradient-to-t from-[#2C1810]/85 via-[#2C1810]/30 to-transparent pointer-events-none" />
                    <div className="hidden sm:flex absolute bottom-6 left-6 right-6 text-white flex-row items-end justify-between gap-2">
                      <div>
                        {discountValue > 0 && (
                          <span className="inline-block px-3 py-1.5 rounded-full bg-[#2C1810]/90 border border-[#9E2A47]/50 text-[#FAF4E8] font-sans text-xs font-bold uppercase tracking-wider mb-1.5 shadow-sm">
                            Special -{discountValue}% Off Selected Items
                          </span>
                        )}
                        <h3 className="font-serif text-2xl lg:text-3xl leading-tight font-medium tracking-tight text-[#FAF4E8]">
                          {currentCampaign.name}
                        </h3>
                      </div>
                    </div>
                  </div>

                  {/* Mobile Below-Image Badge & Title (zero artwork collision) */}
                  <div className="sm:hidden px-1 space-y-1">
                    {discountValue > 0 && (
                      <span className="inline-block px-2.5 py-1 rounded-full bg-[#2C1810] border border-[#9E2A47]/50 text-[#FAF4E8] font-sans text-[9px] font-bold uppercase tracking-wider">
                        Special -{discountValue}% Off Selected Items
                      </span>
                    )}
                    <h3 className="font-serif text-base leading-snug font-semibold text-[#2C1810]">
                      {currentCampaign.name}
                    </h3>
                  </div>
                </div>
              );
            }

            return (
              /* Clean Devotional Bannerless Card: Never displays broken media tags */
              <div className="relative w-full rounded-2xl overflow-hidden border border-[#9E2A47]/40 bg-gradient-to-r from-[#3E2216] via-[#2C1810] to-[#3E2216] p-6 sm:p-8 text-[#FFFFFF] shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#D49B38] text-xs font-bold uppercase tracking-wider border border-[#D49B38]/35 font-sans">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Sacred Temple Special</span>
                      {discountValue > 0 && (
                        <span className="ml-1 text-white font-black">
                          · Flat {discountValue}% Discount Applied
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-xl sm:text-2xl lg:text-3xl font-medium text-[#FAF4E8]">
                      {currentCampaign.name}
                    </h3>
                    {currentCampaign.description && (
                      <p className="text-xs sm:text-sm text-[#E6D8C0]/90 font-sans leading-relaxed">
                        {currentCampaign.description}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FAF4E8] text-[#2C1810] border border-[#D49B38]/50 text-xs font-bold font-sans shadow-sm">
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
            <div className="p-8 text-center rounded-2xl border border-dashed border-[#E6D8C0] bg-[#FAF4E8]/60 text-xs text-[#261A14]">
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
                      ? "w-7 bg-[#2C1810]"
                      : "w-2 bg-[#E6D8C0] hover:bg-[#9E2A47]"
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
