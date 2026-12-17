"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  ShoppingBag,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { StoreReel } from "@/lib/data/store-reels";

interface WatchAndShopReelsProps {
  reels: StoreReel[];
}

interface WatchAndShopReelItem extends StoreReel {
  isMock?: boolean;
}

const FALLBACK_MOCK_REELS: WatchAndShopReelItem[] = [
  {
    id: "mock-reel-poshak",
    title: "Handcrafted Laddu Gopal Poshak Showcase",
    video_url: "/videos/braj-journey-mobile.mp4",
    thumbnail_url: "/images/mathura-poshak-campaign.jpg",
    instagram_url: null,
    linked_product_id: null,
    sort_order: 0,
    is_active: true,
    created_at: "2026-12-17T00:00:00.000Z",
    isMock: true,
    linked_product: {
      id: "mock-prod-poshak",
      name: "Handcrafted Velvet Thakur Ji Poshak",
      slug: "",
      price: 799,
      image_url: "/images/mathura-poshak-campaign.jpg",
    },
  },
  {
    id: "mock-reel-shringar",
    title: "Festive Shringar & Mukut Set",
    video_url: "/videos/braj-journey-desktop.mp4",
    thumbnail_url: "/images/preview-murti.jpg",
    instagram_url: null,
    linked_product_id: null,
    sort_order: 1,
    is_active: true,
    created_at: "2026-12-17T00:00:00.000Z",
    isMock: true,
    linked_product: {
      id: "mock-prod-shringar",
      name: "Kundan Mukut & Pearl Shringar Set",
      slug: "",
      price: 1199,
      image_url: "/images/preview-murti.jpg",
    },
  },
  {
    id: "mock-reel-chitrapatt",
    title: "Custom Framed Chitrapatt Preview",
    video_url: "/videos/braj-journey-mobile.mp4",
    thumbnail_url: "/images/temple-atmosphere.jpg",
    instagram_url: null,
    linked_product_id: null,
    sort_order: 2,
    is_active: true,
    created_at: "2026-12-17T00:00:00.000Z",
    isMock: true,
    linked_product: {
      id: "mock-prod-chitrapatt",
      name: "Bespoke Temple Framed Chitrapatt",
      slug: "",
      price: 1499,
      image_url: "/images/temple-atmosphere.jpg",
    },
  },
];

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function getInstagramEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/i);
  if (match && match[1]) {
    return `https://www.instagram.com/reel/${match[1]}/embed/`;
  }
  return null;
}

function isDirectVideoFile(url?: string | null): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    !lower.includes("instagram.com/") &&
    (lower.includes(".mp4") ||
      lower.includes(".webm") ||
      lower.includes(".mov") ||
      lower.includes("supabase.co/storage/") ||
      lower.startsWith("/videos/"))
  );
}

function ReelSlide({
  reel,
  isActive,
  isMuted,
  isPaused,
  onToggleMute,
  onTogglePause,
  onActivate,
}: {
  reel: StoreReel;
  isActive: boolean;
  isMuted: boolean;
  isPaused: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onActivate: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  const directVideo = isDirectVideoFile(reel.video_url) && !videoFailed;
  const igEmbedUrl = getInstagramEmbedUrl(reel.instagram_url || reel.video_url);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    if (isActive && !isPaused) {
      vid.muted = isMuted;
      const p = vid.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          // Autoplay may be blocked when unmuted; fallback to muted
          vid.muted = true;
          void vid.play().catch(() => {});
        });
      }
    } else {
      vid.pause();
    }
  }, [isActive, isMuted, isPaused]);

  return (
    <div
      onClick={() => {
        if (!isActive) {
          onActivate();
        } else if (directVideo) {
          onTogglePause();
        }
      }}
      className={`relative aspect-[9/16] w-[250px] min-[400px]:w-[280px] sm:w-[310px] md:w-[330px] shrink-0 overflow-hidden rounded-2xl transition-all duration-500 ease-out select-none ${
        isActive
          ? "z-20 scale-100 opacity-100 border-2 border-[#805232] shadow-[0_24px_54px_-12px_rgba(30,46,59,0.32)] cursor-pointer bg-[#1E2E3B]"
          : "z-10 scale-90 opacity-60 border border-[#B5D2E6]/60 shadow-md cursor-pointer bg-[#1E2E3B]/80 hover:opacity-80"
      }`}
    >
      {/* Thumbnail / Poster Underlay */}
      {reel.thumbnail_url ? (
        <Image
          src={reel.thumbnail_url}
          alt={reel.title}
          fill
          sizes="(max-width: 640px) 280px, 330px"
          unoptimized={reel.thumbnail_url.startsWith("http")}
          className="object-cover object-center"
        />
      ) : null}

      {/* Direct MP4 / Supabase Storage Video */}
      {directVideo ? (
        <video
          ref={videoRef}
          src={reel.video_url}
          poster={reel.thumbnail_url || undefined}
          autoPlay={isActive}
          loop
          muted={isMuted}
          playsInline
          preload={isActive ? "auto" : "metadata"}
          onError={() => setVideoFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      ) : igEmbedUrl && isActive ? (
        <iframe
          src={igEmbedUrl}
          title={reel.title}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0 bg-black"
        />
      ) : null}

      {/* Top/Bottom Contrast Gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1E2E3B]/85 via-transparent to-[#1E2E3B]/35"
      />

      {/* Top Controls (Active Center Reel Only) */}
      {isActive && directVideo && (
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#1E2E3B]/65 backdrop-blur-xs px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#FFF1E7] border border-[#B5D2E6]/30 truncate max-w-[190px]">
            {reel.title}
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            aria-label={isMuted ? "Unmute reel" : "Mute reel"}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E2E3B]/70 text-[#FFF1E7] border border-[#B5D2E6]/40 hover:bg-[#326080] transition-colors cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      )}

      {/* Center Play Indicator when paused or inactive */}
      {(!isActive || (directVideo && isPaused)) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF1E7]/90 text-[#326080] shadow-lg">
            {isActive && isPaused ? (
              <Play className="h-5 w-5 fill-current ml-0.5" />
            ) : (
              <Pause className="h-4 w-4 opacity-0" />
            )}
            {!isActive && <Play className="h-5 w-5 fill-current ml-0.5" />}
          </span>
        </div>
      )}

      {/* Bottom Linked Product Strip (Active Center Reel) */}
      {isActive && reel.linked_product ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-3 right-3 z-20 rounded-xl border border-[#805232]/40 bg-[#FFF1E7]/95 backdrop-blur-md p-2.5 shadow-lg flex items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative h-11 w-11 rounded-lg overflow-hidden border border-[#B5D2E6] bg-white shrink-0 flex items-center justify-center">
              {reel.linked_product.image_url ? (
                <Image
                  src={reel.linked_product.image_url}
                  alt={reel.linked_product.name}
                  fill
                  sizes="44px"
                  unoptimized={reel.linked_product.image_url.startsWith("http")}
                  className="object-cover"
                />
              ) : (
                <ShoppingBag className="h-4 w-4 text-[#805232]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-serif text-xs font-semibold text-[#1E2E3B] truncate">
                {reel.linked_product.name}
              </p>
              <p className="text-xs font-bold text-[#805232] tabular-nums">
                {formatInr(reel.linked_product.price)}
              </p>
            </div>
          </div>

          <Link
            href={
              reel.linked_product.slug
                ? `/shop/product/${reel.linked_product.slug}`
                : "/shop"
            }
            className="shrink-0 rounded-lg bg-[#326080] hover:bg-[#244861] text-[#FFF1E7] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider transition-colors"
          >
            Shop Now
          </Link>
        </div>
      ) : (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10">
          <p className="font-serif text-sm font-medium text-[#FFF1E7] drop-shadow-sm truncate">
            {reel.title}
          </p>
        </div>
      )}
    </div>
  );
}

export function WatchAndShopReels({ reels }: WatchAndShopReelsProps) {
  const usingMockReels = !Array.isArray(reels) || reels.length === 0;
  const displayReels: WatchAndShopReelItem[] = usingMockReels
    ? FALLBACK_MOCK_REELS
    : reels;

  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (usingMockReels && process.env.NODE_ENV === "development") {
      console.info(
        "[WatchAndShopReels] No active Supabase store_reels found; rendering 3 sample preview reels."
      );
    }
  }, [usingMockReels]);

  const total = displayReels.length;
  const safeIndex = ((activeIndex % total) + total) % total;
  const prevIndex = (safeIndex - 1 + total) % total;
  const nextIndex = (safeIndex + 1) % total;

  const goPrev = () => {
    setIsPaused(false);
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const goNext = () => {
    setIsPaused(false);
    setActiveIndex((prev) => (prev + 1) % total);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || total <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = touchStartX.current - endX;
    touchStartX.current = null;
    if (Math.abs(delta) > 42) {
      if (delta > 0) goNext();
      else goPrev();
    }
  };

  return (
    <section
      aria-label="Watch & Shop Reels"
      className="w-full overflow-hidden bg-[#FFF1E7] border-b border-[#B5D2E6]/60 py-14 sm:py-20"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Header */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#805232] font-semibold font-sans mb-2">
            Shringar in Motion
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#1E2E3B]">
            Watch &amp; Shop
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#5A4638] font-sans">
            See our handcrafted Poshak, Mukut, and Chitrapatt collections come alive — tap any reel to shop the featured piece.
          </p>
        </div>

        {/* Centered 9:16 Carousel Stage with Peeking Side Reels */}
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative flex items-center justify-center overflow-hidden py-3"
        >
          <div className="flex items-center justify-center gap-3 sm:gap-6 md:gap-8">
            {total > 1 && (
              <div className="hidden min-[360px]:block">
                <ReelSlide
                  reel={displayReels[prevIndex]}
                  isActive={false}
                  isMuted={isMuted}
                  isPaused={isPaused}
                  onToggleMute={() => setIsMuted((m) => !m)}
                  onTogglePause={() => setIsPaused((p) => !p)}
                  onActivate={goPrev}
                />
              </div>
            )}

            <ReelSlide
              reel={displayReels[safeIndex]}
              isActive={true}
              isMuted={isMuted}
              isPaused={isPaused}
              onToggleMute={() => setIsMuted((m) => !m)}
              onTogglePause={() => setIsPaused((p) => !p)}
              onActivate={() => {}}
            />

            {total > 1 && (
              <div className="hidden min-[360px]:block">
                <ReelSlide
                  reel={displayReels[nextIndex]}
                  isActive={false}
                  isMuted={isMuted}
                  isPaused={isPaused}
                  onToggleMute={() => setIsMuted((m) => !m)}
                  onTogglePause={() => setIsPaused((p) => !p)}
                  onActivate={goNext}
                />
              </div>
            )}
          </div>

          {/* Left & Right Navigation Arrows */}
          {total > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous reel"
                className="absolute left-2 sm:left-8 md:left-16 lg:left-28 top-1/2 -translate-y-1/2 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-[#326080] text-[#FFF1E7] shadow-lg hover:bg-[#244861] hover:ring-4 hover:ring-[#B5D2E6] transition-all cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={goNext}
                aria-label="Next reel"
                className="absolute right-2 sm:right-8 md:right-16 lg:right-28 top-1/2 -translate-y-1/2 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-[#326080] text-[#FFF1E7] shadow-lg hover:bg-[#244861] hover:ring-4 hover:ring-[#B5D2E6] transition-all cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Subtle Pagination Dots */}
        {total > 1 && (
          <div className="mt-5 flex items-center justify-center gap-1.5">
            {displayReels.map((r, idx) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  setActiveIndex(idx);
                }}
                aria-label={`View reel ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === safeIndex
                    ? "w-6 bg-[#326080]"
                    : "w-2 bg-[#B5D2E6] hover:bg-[#805232]"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
