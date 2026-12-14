"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

export interface MathuraFeaturedProduct {
  id: string;
  name: string;
  slug: string;
  base_price: number;
  image_url: string | null;
}

interface MathuraBrandBannerProps {
  poshakHref?: string;
  featuredProducts?: MathuraFeaturedProduct[];
}

export function MathuraBrandBanner({
  poshakHref = "/shop?category=poshak",
  featuredProducts = [],
}: MathuraBrandBannerProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    if (
      typeof window !== "undefined" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        typeof IntersectionObserver === "undefined")
    ) {
      const id = window.requestAnimationFrame(() => setIsVisible(true));
      return () => window.cancelAnimationFrame(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.2, rootMargin: "0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const revealBase =
    "transition-[opacity,transform] duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none motion-reduce:opacity-100";
  const revealState = isVisible
    ? "opacity-100 translate-y-0"
    : "opacity-0 translate-y-[35px] will-change-[opacity,transform]";
  const imageRevealClass = isVisible
    ? "opacity-100 translate-y-0 scale-100"
    : "opacity-0 translate-y-[18px] scale-[1.03] will-change-[opacity,transform]";

  const previewItems = featuredProducts
    .filter((p) => Boolean(p.image_url) && Boolean(p.slug))
    .slice(0, 3);

  return (
    <section
      ref={sectionRef}
      aria-label="Mathura Inspired Krishna Poshak Campaign"
      className="relative w-full overflow-hidden border-y border-[#C8891A]/25 bg-[#0E2833] text-[#FFFDF7]"
    >
      {/* Subtle antique gold top hair-accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-gradient-to-r from-transparent via-[#D99B26]/80 to-transparent"
      />

      {/* =====================================================================
          DESKTOP & TABLET EDITORIAL LAYOUT (md and above)
          Full-width widescreen artwork with peacock-blue editorial copy left
          & handcrafted poshak + bansuri + mor-pankh spotlight right.
      ====================================================================== */}
      <div className="relative hidden md:block w-full min-h-[470px] lg:min-h-[540px] xl:min-h-[580px]">
        {/* Full-bleed background campaign photography with smooth fade-in & subtle upward depth */}
        <div
          className={`absolute inset-0 transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none motion-reduce:opacity-100 ${imageRevealClass}`}
        >
          <Image
            src="/images/mathura-poshak-campaign.jpg"
            alt="Handcrafted embroidered Krishna poshak with brass bansuri, peacock feather, and mogra flowers beside Mathura ghats"
            fill
            sizes="100vw"
            quality={85}
            className="object-cover object-[70%_52%] lg:object-center"
          />
        </div>

        {/* Directional atmospheric lighting & legibility gradients (peacock blue + antique warmth) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#091D26]/95 via-[#0E2833]/78 via-45% to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#091D26]/80 via-transparent to-[#091D26]/25"
        />

        {/* Editorial Content Container */}
        <div className="relative z-10 container mx-auto max-w-7xl px-6 lg:px-10 h-full min-h-[470px] lg:min-h-[540px] xl:min-h-[580px] flex flex-col justify-center py-12 lg:py-16">
          <div className="max-w-xl lg:max-w-2xl space-y-5 lg:space-y-6">
            {/* Editorial Eyebrow */}
            <div
              className={`inline-flex items-center gap-2.5 text-[11px] lg:text-xs font-sans font-semibold uppercase tracking-[0.22em] text-[#E5B85B] ${revealBase} ${revealState}`}
            >
              <span className="h-px w-7 bg-[#E5B85B]/70" />
              <span>Braj &amp; Mathura Shringar Atelier</span>
            </div>

            {/* Staggered Main Hindi + English Headline (120ms stagger) */}
            <h2
              style={{
                transitionDelay: isVisible ? "120ms" : "0ms",
                fontFamily:
                  '"Cormorant Garamond", "Noto Serif Devanagari", "Noto Sans Devanagari", Georgia, serif',
              }}
              className={`text-3xl lg:text-5xl xl:text-[54px] font-semibold tracking-tight leading-[1.18] text-[#FFFDF7] drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)] ${revealBase} ${revealState}`}
            >
              हर श्रृंगार में बसे{" "}
              <span className="text-[#F0C165] italic font-medium">Mathura</span>{" "}
              के रंग
            </h2>

            {/* Staggered Supporting Editorial Copy (240ms stagger) */}
            <p
              style={{ transitionDelay: isVisible ? "240ms" : "0ms" }}
              className={`max-w-lg text-sm lg:text-base font-sans font-normal leading-relaxed text-[#F5EAD6]/92 ${revealBase} ${revealState}`}
            >
              Bringing the divine charm of Braj to your Kanha&apos;s beautiful
              shringar. Discover thoughtfully curated poshaks and accessories.
            </p>

            {/* Staggered CTA & Palette Accent (360ms stagger) */}
            <div
              style={{ transitionDelay: isVisible ? "360ms" : "0ms" }}
              className={`pt-1 flex flex-wrap items-center gap-4 ${revealBase} ${revealState}`}
            >
              <Link
                href={poshakHref}
                className="group inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#D68924] via-[#C8891A] to-[#B67614] px-7 py-3.5 text-sm font-semibold text-[#FFFDF7] shadow-[0_10px_28px_rgba(200,137,26,0.35)] ring-1 ring-[#F4D078]/40 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(214,137,36,0.48)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0C165]"
              >
                <span>Explore Krishna Poshaks</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>

              {/* Subtle color-story swatch dot trio: Saffron, Peacock, Traditional Green */}
              <div
                aria-hidden="true"
                className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFFDF7]/8 border border-[#FFFDF7]/15 backdrop-blur-xs"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#D9822B]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#1C5D70]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#2E6B4E]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#D4A243]" />
              </div>
            </div>

            {/* Real Catalog Poshak Preview Links (480ms stagger, shown only when matching live DB products exist) */}
            {previewItems.length > 0 && (
              <div
                style={{ transitionDelay: isVisible ? "480ms" : "0ms" }}
                className={`pt-3 flex items-center gap-3 ${revealBase} ${revealState}`}
              >
                <span className="text-[11px] font-sans uppercase tracking-widest text-[#E5B85B]/85 shrink-0">
                  Featured Pieces:
                </span>
                <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                  {previewItems.map((item) => (
                    <Link
                      key={item.id}
                      href={`/shop/product/${encodeURIComponent(item.slug)}`}
                      className="group/chip flex items-center gap-2 rounded-full border border-[#F0C165]/25 bg-[#091D26]/75 hover:bg-[#133542] hover:border-[#F0C165]/60 pr-3 pl-1 py-1 transition-all backdrop-blur-xs shrink-0"
                    >
                      <div className="relative h-7 w-7 rounded-full overflow-hidden border border-[#F0C165]/40 shrink-0 bg-[#1B3A46]">
                        {item.image_url && (
                          <Image
                            src={item.image_url}
                            alt={item.name}
                            fill
                            sizes="28px"
                            className="object-cover"
                          />
                        )}
                      </div>
                      <span className="text-xs font-medium text-[#FFFDF7] max-w-[140px] truncate group-hover/chip:text-[#F0C165] transition-colors">
                        {item.name}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================================
          SEPARATELY OPTIMIZED MOBILE LAYOUT (below md: < 768px)
          Showcases the handcrafted poshak & bansuri craft cleanly in the top
          frame without text overlap, paired with an editorial dark-peacock block.
      ====================================================================== */}
      <div className="md:hidden flex flex-col">
        {/* Top Visual Showcase focused tightly on Poshak, Mor-Pankh & Bansuri */}
        <div className="relative w-full aspect-[4/3] min-[420px]:aspect-[16/11] overflow-hidden bg-[#102B36]">
          <div
            className={`absolute inset-0 transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none motion-reduce:opacity-100 ${imageRevealClass}`}
          >
            <Image
              src="/images/mathura-poshak-campaign.jpg"
              alt="Handcrafted embroidered Krishna poshak with brass bansuri and peacock feather"
              fill
              sizes="100vw"
              quality={85}
              className="object-cover object-[76%_56%]"
            />
          </div>
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0E2833] via-[#0E2833]/65 to-transparent"
          />
          <div
            className={`absolute top-3.5 left-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-[#091D26]/80 border border-[#E5B85B]/35 px-3 py-1 backdrop-blur-xs text-[10px] font-sans font-semibold uppercase tracking-[0.18em] text-[#F0C165] ${revealBase} ${revealState}`}
          >
            <span>Mathura Shringar</span>
          </div>
        </div>

        {/* Bottom Dedicated Mobile Editorial Copy Panel */}
        <div className="relative px-5 pt-2 pb-8 bg-gradient-to-b from-[#0E2833] to-[#0A1F28] text-left space-y-4">
          <h2
            style={{
              transitionDelay: isVisible ? "120ms" : "0ms",
              fontFamily:
                '"Cormorant Garamond", "Noto Serif Devanagari", "Noto Sans Devanagari", Georgia, serif',
            }}
            className={`text-[28px] min-[390px]:text-[32px] font-semibold leading-[1.2] tracking-tight text-[#FFFDF7] ${revealBase} ${revealState}`}
          >
            हर श्रृंगार में बसे{" "}
            <span className="text-[#F0C165] italic font-medium">Mathura</span>{" "}
            के रंग
          </h2>

          <p
            style={{ transitionDelay: isVisible ? "240ms" : "0ms" }}
            className={`text-[13px] min-[390px]:text-sm font-sans leading-relaxed text-[#F5EAD6]/90 ${revealBase} ${revealState}`}
          >
            Bringing the divine charm of Braj to your Kanha&apos;s beautiful
            shringar. Discover thoughtfully curated poshaks and accessories.
          </p>

          <div
            style={{ transitionDelay: isVisible ? "360ms" : "0ms" }}
            className={`pt-1 ${revealBase} ${revealState}`}
          >
            <Link
              href={poshakHref}
              className="group w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D68924] via-[#C8891A] to-[#B67614] px-6 py-3 text-sm font-semibold text-[#FFFDF7] shadow-[0_8px_22px_rgba(200,137,26,0.32)] ring-1 ring-[#F4D078]/35 transition-all active:scale-[0.98]"
            >
              <span>Explore Krishna Poshaks</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          {previewItems.length > 0 && (
            <div className="pt-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
              {previewItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/shop/product/${encodeURIComponent(item.slug)}`}
                  className="flex items-center gap-2 rounded-full border border-[#F0C165]/25 bg-[#091D26]/70 pr-3 pl-1 py-1 shrink-0"
                >
                  <div className="relative h-6 w-6 rounded-full overflow-hidden border border-[#F0C165]/40 shrink-0">
                    {item.image_url && (
                      <Image
                        src={item.image_url}
                        alt={item.name}
                        fill
                        sizes="24px"
                        className="object-cover"
                      />
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-[#FFFDF7] max-w-[130px] truncate">
                    {item.name}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Subtle antique gold bottom hair-accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px] bg-gradient-to-r from-transparent via-[#2E6B4E]/70 via-50% to-transparent"
      />
    </section>
  );
}
