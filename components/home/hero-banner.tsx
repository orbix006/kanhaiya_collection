"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { getImageProps } from "next/image";
import { Banner } from "@/lib/store";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { SkeletonImage } from "@/components/ui/skeleton-image";
import { isHeroResponsiveEnabled } from "@/lib/constants";

interface HeroBannerProps {
  banners: Banner[];
}

function getSafeAlt(banner: Banner): string {
  const title = banner.title?.trim();
  if (title) return title;
  return "Kanhaiya Collection featured promotional banner";
}

function LegacyHeroBanner({
  activeBanners,
  currentIndex,
  setCurrentIndex,
  setIsPaused,
  parallaxY,
  handlePrev,
  handleNext,
}: {
  activeBanners: Banner[];
  currentIndex: number;
  setCurrentIndex: React.Dispatch<React.SetStateAction<number>>;
  setIsPaused: React.Dispatch<React.SetStateAction<boolean>>;
  parallaxY: number;
  handlePrev: (e: React.MouseEvent) => void;
  handleNext: (e: React.MouseEvent) => void;
}) {
  return (
    <section
      aria-label="Promotional Campaign Banners"
      className="relative w-full overflow-hidden bg-[#2C1810] select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="relative w-full min-h-[220px] sm:min-h-[260px] md:min-h-0 md:h-[540px] lg:h-[70vh] lg:min-h-[500px] lg:max-h-[720px] overflow-hidden p-0">
        {activeBanners.map((banner, index) => {
          const isActive = index === currentIndex;
          const mobileSrc = banner.mobile_image_url || banner.image_url;

          return (
            <div
              key={banner.id}
              className={`transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isActive
                  ? "relative w-full min-h-[220px] sm:min-h-[260px] md:min-h-0 md:absolute md:inset-0 opacity-100 scale-100 z-10"
                  : "absolute inset-0 opacity-0 scale-[1.02] z-0 pointer-events-none"
              }`}
            >
              <Link
                href={banner.link_url || banner.cta_link || "/shop"}
                className="relative block w-full min-h-[220px] sm:min-h-[260px] md:min-h-0 md:absolute md:inset-0 cursor-pointer z-10"
                tabIndex={isActive ? 0 : -1}
                aria-label={getSafeAlt(banner)}
              >
                {/* Mobile: edge-to-edge with taller presence and gentle center crop */}
                <img
                  src={mobileSrc || "/images/janmashtami-campaign.jpg"}
                  alt={getSafeAlt(banner)}
                  loading={index === 0 ? "eager" : "lazy"}
                  decoding="async"
                  className="block w-full min-h-[220px] sm:min-h-[260px] h-full object-cover object-center md:hidden"
                />

                {/* Desktop (md+): parallax cover stage */}
                <div
                  style={{ transform: `translate3d(0, ${parallaxY}px, 0) scale(1.04)` }}
                  className="hidden md:block relative w-full h-full transition-transform duration-200 ease-out will-change-transform"
                >
                  <SkeletonImage
                    src={banner.image_url || "/images/janmashtami-campaign.jpg"}
                    alt={getSafeAlt(banner)}
                    fill
                    priority={index === 0}
                    sizes="100vw"
                    className="object-cover object-center"
                  />
                </div>

                <div className="absolute inset-0 bg-gradient-to-t from-[#2C1810]/85 via-[#2C1810]/30 to-transparent sm:bg-gradient-to-r sm:from-[#2C1810]/80 sm:via-[#2C1810]/30 sm:to-transparent" />
                <div
                  aria-hidden="true"
                  style={{
                    background:
                      "radial-gradient(circle at 12% 0%, rgba(246,196,99,0.22) 0%, transparent 45%), radial-gradient(circle at 88% 0%, rgba(212,155,56,0.18) 0%, transparent 45%)",
                  }}
                  className="pointer-events-none absolute inset-0 z-[15]"
                />

                <div className="absolute inset-0 z-20 container mx-auto max-w-7xl px-4 min-[380px]:px-6 sm:px-10 lg:px-14 flex items-end sm:items-center pb-4 min-[380px]:pb-5 sm:pb-0">
                  <div className="max-w-xl text-left text-white space-y-1 min-[380px]:space-y-2 sm:space-y-3.5">
                    {banner.title && (
                      <h2
                        className={`font-serif text-lg min-[380px]:text-xl sm:text-5xl lg:text-6xl font-medium tracking-tight text-[#FFFFFF] leading-[1.12] drop-shadow-md transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isActive ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                        }`}
                      >
                        {banner.title}
                      </h2>
                    )}

                    {banner.subtitle && (
                      <p
                        className={`font-sans text-[11px] min-[380px]:text-xs sm:text-base lg:text-lg text-[#E6D8C0]/90 font-normal leading-relaxed max-w-lg drop-shadow-xs line-clamp-2 transition-all duration-500 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isActive ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                        }`}
                      >
                        {banner.subtitle}
                      </p>
                    )}

                    {banner.cta_text && (
                      <div
                        className={`pt-1 min-[380px]:pt-2 sm:pt-4 transition-all duration-500 delay-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isActive ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 sm:gap-2 px-4 min-[380px]:px-5 sm:px-7 py-1.5 min-[380px]:py-2 sm:py-3 rounded-full bg-[#2C1810] text-[#FAF4E8] font-sans text-xs sm:text-sm font-semibold hover:bg-[#3E2216] transition-all shadow-[0_4px_18px_rgba(128,0,32,0.42)] ring-1 ring-[#9E2A47]/50 group-hover:scale-105">
                          <span>{banner.cta_text}</span>
                          <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            </div>
          );
        })}

        {activeBanners.length > 1 && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 pointer-events-none container mx-auto max-w-7xl px-2 sm:px-6 hidden min-[480px]:flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous promotional banner"
              className="pointer-events-auto h-8 w-8 sm:h-12 sm:w-12 rounded-full bg-black/35 hover:bg-black/60 text-white backdrop-blur-xs border border-white/20 flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-lg"
            >
              <ChevronLeft className="h-4 w-4 sm:h-6 sm:w-6" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next promotional banner"
              className="pointer-events-auto h-8 w-8 sm:h-12 sm:w-12 rounded-full bg-black/35 hover:bg-black/60 text-white backdrop-blur-xs border border-white/20 flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-lg"
            >
              <ChevronRight className="h-4 w-4 sm:h-6 sm:w-6" />
            </button>
          </div>
        )}

        {activeBanners.length > 1 && (
          <div className="absolute bottom-2.5 min-[380px]:bottom-3 sm:bottom-5 inset-x-0 z-30 flex items-center justify-center gap-1.5 sm:gap-2 pointer-events-auto">
            {activeBanners.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                aria-label={`Go to promotional banner ${idx + 1}`}
                className={`transition-all duration-300 rounded-full ${
                  idx === currentIndex
                    ? "w-5 min-[380px]:w-7 h-1.5 sm:h-2 bg-[#9E2A47] shadow-xs"
                    : "w-1.5 sm:w-2 h-1.5 sm:h-2 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function ResponsiveHeroPicture({
  banner,
  isPriority,
  className,
  style,
}: {
  banner: Banner;
  isPriority: boolean;
  className: string;
  style?: React.CSSProperties;
}) {
  const desktopSrc = banner.image_url || "/images/janmashtami-campaign.jpg";
  const dW = banner.desktop_width && banner.desktop_width > 0 ? banner.desktop_width : 2400;
  const dH = banner.desktop_height && banner.desktop_height > 0 ? banner.desktop_height : 1000;
  const mW = banner.mobile_width && banner.mobile_width > 0 ? banner.mobile_width : 1080;
  const mH = banner.mobile_height && banner.mobile_height > 0 ? banner.mobile_height : 1350;
  const alt = getSafeAlt(banner);

  const isLocalAsset = desktopSrc.startsWith("blob:") || desktopSrc.startsWith("data:");
  const {
    props: { srcSet: desktopSrcSet, ...desktopImgProps },
  } = getImageProps({
    src: desktopSrc,
    alt,
    width: dW,
    height: dH,
    quality: 82,
    sizes: "100vw",
    priority: isPriority,
    unoptimized: isLocalAsset,
  });

  const mobileSrc = banner.mobile_image_url?.trim() || "";
  const isMobileLocal = mobileSrc.startsWith("blob:") || mobileSrc.startsWith("data:");
  const mobileImageProps = mobileSrc
    ? getImageProps({
        src: mobileSrc,
        alt,
        width: mW,
        height: mH,
        quality: 80,
        sizes: "100vw",
        priority: isPriority,
        unoptimized: isMobileLocal,
      })
    : null;

  return (
    <picture className="block w-full h-full min-h-[220px] sm:min-h-[260px] md:min-h-0">
      {mobileImageProps?.props.srcSet ? (
        <source
          media="(max-width: 767px)"
          srcSet={mobileImageProps.props.srcSet}
          sizes="100vw"
        />
      ) : mobileSrc ? (
        <source media="(max-width: 767px)" srcSet={mobileSrc} />
      ) : null}
      {desktopSrcSet ? (
        <source media="(min-width: 768px)" srcSet={desktopSrcSet} sizes="100vw" />
      ) : null}
      <img
        {...desktopImgProps}
        alt={alt}
        loading={isPriority ? "eager" : "lazy"}
        decoding="async"
        style={style}
        className={className}
      />
    </picture>
  );
}

export function HeroBanner({ banners }: HeroBannerProps) {
  const responsiveEnabled = isHeroResponsiveEnabled();
  const [activeBanners, setActiveBanners] = useState<Banner[]>(() => {
    return banners && banners.length > 0 ? banners : [];
  });
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [parallaxY, setParallaxY] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Subtle GPU scroll parallax on desktop only (disabled on mobile & under reduced-motion)
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.innerWidth < 1024
    ) {
      return;
    }

    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        const y = Math.min(24, Math.max(0, window.scrollY * 0.1));
        setParallaxY(y);
        rafId = null;
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Sync real-time updates when prop changes
  useEffect(() => {
    if (banners) {
      setActiveBanners(banners.filter((b) => b.is_active));
    }
  }, [banners]);

  // Autoplay carousel (6s interval, pauses on hover/touch)
  useEffect(() => {
    if (activeBanners.length <= 1 || isPaused) return;

    timerRef.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeBanners.length);
    }, 6000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [activeBanners.length, isPaused]);

  if (activeBanners.length === 0) {
    return null;
  }

  const handlePrev = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setCurrentIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
  };

  const handleNext = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setCurrentIndex((prev) => (prev + 1) % activeBanners.length);
  };

  if (!responsiveEnabled) {
    return (
      <LegacyHeroBanner
        activeBanners={activeBanners}
        currentIndex={currentIndex}
        setCurrentIndex={setCurrentIndex}
        setIsPaused={setIsPaused}
        parallaxY={parallaxY}
        handlePrev={handlePrev}
        handleNext={handleNext}
      />
    );
  }

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (activeBanners.length <= 1) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    setIsPaused(false);
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || activeBanners.length <= 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) handlePrev();
      else handleNext();
    }
  };

  // Reserve consistent height across all slides per breakpoint so switching slides causes 0 CLS
  const refBanner = activeBanners[0];
  const refHasMobile = Boolean(refBanner.mobile_image_url?.trim());
  const refFocalX = refBanner.focal_x ?? 50;
  const refFocalY = refBanner.focal_y ?? 50;
  const refHasCustomFocal = refFocalX !== 50 || refFocalY !== 50;
  const refDW = refBanner.desktop_width && refBanner.desktop_width > 0 ? refBanner.desktop_width : 2400;
  const refDH = refBanner.desktop_height && refBanner.desktop_height > 0 ? refBanner.desktop_height : 1000;
  const refMW = refBanner.mobile_width && refBanner.mobile_width > 0 ? refBanner.mobile_width : 1080;
  const refMH = refBanner.mobile_height && refBanner.mobile_height > 0 ? refBanner.mobile_height : 1350;

  const mobileAspectValue = refHasMobile
    ? `${refMW} / ${refMH}`
    : refHasCustomFocal
      ? "4 / 3"
      : `${refDW} / ${refDH}`;

  const desktopAspectValue = `${refDW} / ${refDH}`;

  // When mobile shows the complete wide desktop image (no mobile upload & no focal crop), move captions below image so zero artwork is obscured
  const anySlideHasCopy = activeBanners.some(
    (b) => Boolean(b.title || b.subtitle || b.cta_text)
  );
  const currentBanner = activeBanners[currentIndex] || activeBanners[0];
  const useMobileOverlay = refHasMobile;

  return (
    <section
      aria-label="Promotional Campaign Banners"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full overflow-hidden bg-[#2C1810] select-none"
    >
      {/* Responsive Stage Container: Uniform Aspect Ratio Box per Breakpoint -> 0.000 CLS */}
      <div
        style={
          {
            "--hero-mobile-ar": mobileAspectValue,
            "--hero-desktop-ar": desktopAspectValue,
          } as React.CSSProperties
        }
        className="relative w-full min-h-[220px] sm:min-h-[260px] md:min-h-0 md:aspect-[var(--hero-desktop-ar)] md:max-h-none lg:h-[70vh] lg:min-h-[500px] lg:max-h-[720px] overflow-hidden p-0"
      >
        {activeBanners.map((banner, index) => {
          const isActive = index === currentIndex;
          const focalX = banner.focal_x ?? 50;
          const focalY = banner.focal_y ?? 50;
          const hasMobileImg = Boolean(banner.mobile_image_url?.trim());

          return (
            <div
              key={banner.id}
              aria-hidden={!isActive}
              className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isActive
                  ? "relative w-full min-h-[220px] sm:min-h-[260px] md:min-h-0 md:absolute md:inset-0 opacity-100 scale-100 z-10"
                  : "absolute inset-0 opacity-0 scale-[1.02] z-0 pointer-events-none"
              }`}
            >
              <Link
                href={banner.link_url || banner.cta_link || "/shop"}
                className="group relative block w-full min-h-[220px] sm:min-h-[260px] md:min-h-0 md:absolute md:inset-0 cursor-pointer z-10 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#D49B38]"
                tabIndex={isActive ? 0 : -1}
                aria-label={getSafeAlt(banner)}
              >
                {/* Art-Directed Single Picture (downloads ONLY one image per viewport) */}
                <div
                  style={{
                    transform:
                      parallaxY > 0
                        ? `translate3d(0, ${parallaxY}px, 0) scale(1.03)`
                        : undefined,
                  }}
                  className="relative w-full h-full min-h-[220px] sm:min-h-[260px] md:min-h-0 transition-transform duration-200 ease-out will-change-transform motion-reduce:transform-none"
                >
                  <ResponsiveHeroPicture
                    banner={banner}
                    isPriority={index === 0}
                    style={{
                      objectPosition: hasMobileImg
                        ? undefined
                        : `${focalX}% ${focalY}%`,
                    }}
                    className="block w-full h-full min-h-[220px] sm:min-h-[260px] md:min-h-0 object-cover object-center"
                  />
                </div>

                {/* Desktop & Safe-Zone Warm Teakwood Contrast Scrim + Golden Lamp Glow */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 ${
                    useMobileOverlay
                      ? "bg-gradient-to-t from-[#2C1810]/85 via-[#2C1810]/25 to-transparent md:bg-gradient-to-r md:from-[#2C1810]/80 md:via-[#2C1810]/30 md:to-transparent"
                      : "hidden md:block md:bg-gradient-to-r md:from-[#2C1810]/80 md:via-[#2C1810]/30 md:to-transparent"
                  }`}
                />
                <div
                  aria-hidden="true"
                  style={{
                    background:
                      "radial-gradient(circle at 12% 0%, rgba(246,196,99,0.22) 0%, transparent 45%), radial-gradient(circle at 88% 0%, rgba(212,155,56,0.18) 0%, transparent 45%)",
                  }}
                  className="pointer-events-none absolute inset-0 z-[15]"
                />

                {/* Overlay Typography & CTA (Always visible on md+; on mobile ONLY when dedicated mobile frame gives safe space) */}
                {(banner.title || banner.subtitle || banner.cta_text) && (
                  <div
                    className={`absolute inset-0 z-20 container mx-auto max-w-7xl px-4 min-[380px]:px-6 sm:px-10 lg:px-14 items-end md:items-center pb-12 md:pb-0 ${
                      useMobileOverlay ? "flex" : "hidden md:flex"
                    }`}
                  >
                    <div className="max-w-xl text-left text-white space-y-2 sm:space-y-3.5">
                      {banner.title && (
                        <h2
                          className={`font-serif text-xl min-[380px]:text-2xl sm:text-4xl lg:text-6xl font-medium tracking-tight text-[#FFFFFF] leading-[1.12] drop-shadow-md transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                            isActive ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                          }`}
                        >
                          {banner.title}
                        </h2>
                      )}

                      {banner.subtitle && (
                        <p
                          className={`font-sans text-xs sm:text-base lg:text-lg text-[#E6D8C0]/95 font-normal leading-relaxed max-w-lg drop-shadow-xs line-clamp-2 transition-all duration-500 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                            isActive ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                          }`}
                        >
                          {banner.subtitle}
                        </p>
                      )}

                      {banner.cta_text && (
                        <div
                          className={`pt-1.5 sm:pt-3 transition-all duration-500 delay-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                            isActive ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                          }`}
                        >
                          <span className="inline-flex min-h-[44px] items-center gap-2 px-5 sm:px-7 py-2 sm:py-3 rounded-full bg-[#2C1810] text-[#FAF4E8] font-sans text-xs sm:text-sm font-semibold hover:bg-[#3E2216] transition-all shadow-[0_4px_18px_rgba(128,0,32,0.42)] ring-1 ring-[#9E2A47]/50 group-hover:scale-105">
                            <span>{banner.cta_text}</span>
                            <ArrowRight className="h-4 w-4" />
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </Link>
            </div>
          );
        })}

        {/* Carousel Prev & Next Controls (>= 44px accessible touch & desktop targets) */}
        {activeBanners.length > 1 && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 pointer-events-none container mx-auto max-w-7xl px-2 sm:px-6 hidden min-[480px]:flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous promotional banner"
              className="pointer-events-auto h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-black/40 hover:bg-black/65 text-white backdrop-blur-xs border border-white/25 flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D49B38]"
            >
              <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next promotional banner"
              className="pointer-events-auto h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-black/40 hover:bg-black/65 text-white backdrop-blur-xs border border-white/25 flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D49B38]"
            >
              <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
          </div>
        )}

        {/* Accessible Slide Indicator Dots (>= 44px touch targets) */}
        {activeBanners.length > 1 && (
          <div className="absolute bottom-1 sm:bottom-3 inset-x-0 z-30 flex items-center justify-center gap-0.5 pointer-events-auto">
            {activeBanners.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                aria-label={`Go to promotional banner ${idx + 1}`}
                aria-current={idx === currentIndex ? "true" : undefined}
                className="flex min-h-[44px] min-w-[32px] items-center justify-center px-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#D49B38]"
              >
                <span
                  className={`block transition-all duration-300 rounded-full ${
                    idx === currentIndex
                      ? "w-6 sm:w-7 h-1.5 sm:h-2 bg-[#9E2A47] shadow-xs"
                      : "w-2 h-1.5 sm:h-2 bg-white/60 hover:bg-white/90"
                  }`}
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Mobile Below-Image Caption Strip (Only when desktop banner renders complete/uncovered on phones) */}
      {!useMobileOverlay && anySlideHasCopy && (
        <div className="md:hidden border-t border-[#9E2A47]/30 bg-[#2C1810] px-4 py-4 text-left text-[#FAF4E8]">
          <Link
            href={currentBanner.link_url || currentBanner.cta_link || "/shop"}
            className="flex flex-col gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D49B38]"
          >
            {currentBanner.title && (
              <h2 className="font-serif text-xl font-medium tracking-tight text-[#FAF4E8] leading-snug">
                {currentBanner.title}
              </h2>
            )}
            {currentBanner.subtitle && (
              <p className="font-sans text-xs text-[#E6D8C0]/90 leading-relaxed line-clamp-2">
                {currentBanner.subtitle}
              </p>
            )}
            {currentBanner.cta_text && (
              <div className="pt-1">
                <span className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#2C1810] px-5 py-2 text-xs font-semibold text-[#FAF4E8] shadow-sm ring-1 ring-[#9E2A47]/50">
                  <span>{currentBanner.cta_text}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            )}
          </Link>
        </div>
      )}
    </section>
  );
}
