"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { StoreReel } from "@/lib/data/store-reels";

interface WatchAndShopReelsProps {
  reels: StoreReel[];
}

function getVideoMimeType(url?: string | null): string {
  if (!url) return "video/mp4";
  const clean = url.split("?")[0].toLowerCase();
  if (clean.endsWith(".webm")) return "video/webm";
  if (clean.endsWith(".mov")) return "video/quicktime";
  return "video/mp4";
}

function ReelSlide({
  reel,
  isActive,
  isInViewport,
  isMuted,
  shouldLoop,
  onToggleMute,
  onActivate,
  onVideoEnded,
}: {
  reel: StoreReel;
  isActive: boolean;
  isInViewport: boolean;
  isMuted: boolean;
  shouldLoop: boolean;
  onToggleMute: () => void;
  onActivate: () => void;
  onVideoEnded?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const prevUrlRef = useRef<string>(reel.video_url);
  const userPausedRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [codecError, setCodecError] = useState<string | null>(null);

  const attemptMutedPlay = (vid: HTMLVideoElement | null) => {
    if (!vid) return;
    vid.defaultMuted = true;
    vid.muted = isMuted;
    vid.setAttribute("muted", "");
    vid.setAttribute("playsinline", "");
    const p = vid.play();
    if (p !== undefined) {
      p.then(() => setIsPlaying(true)).catch((err: any) => {
        console.warn("Reel autoplay failed:", err?.name, err?.message);
        setIsPlaying(false);
      });
    } else {
      setIsPlaying(!vid.paused);
    }
  };

  // Keep muted state synced imperatively without restarting playback
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.defaultMuted = true;
    vid.muted = isMuted;
  }, [isMuted]);

  // Imperatively trigger muted autoplay when active & in viewport, or pause when inactive/offscreen
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    if (prevUrlRef.current !== reel.video_url) {
      prevUrlRef.current = reel.video_url;
      setCodecError(null);
      userPausedRef.current = false;
      vid.load();
    }

    if (isActive && isInViewport && !userPausedRef.current) {
      attemptMutedPlay(vid);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, isInViewport, reel.video_url]);

  const handleCardClick = () => {
    if (!isActive) {
      onActivate();
      return;
    }

    const vid = videoRef.current;
    if (!vid || codecError) return;

    if (vid.paused) {
      userPausedRef.current = false;
      attemptMutedPlay(vid);
    } else {
      userPausedRef.current = true;
      vid.pause();
      setIsPlaying(false);
    }
  };

  const cardClasses = `relative aspect-[9/16] w-[260px] min-[400px]:w-[290px] sm:w-[320px] md:w-[340px] lg:w-[360px] shrink-0 overflow-hidden rounded-lg transition-all duration-500 ease-out select-none bg-[#2C1810] ${
    isActive
      ? "z-20 scale-100 opacity-100 border border-[#D49B38] shadow-lg cursor-pointer pointer-events-auto"
      : "z-10 scale-90 opacity-65 border border-[#261A14]/20 shadow-sm cursor-pointer hover:opacity-85"
  }`;

  return (
    <div
      onClick={handleCardClick}
      aria-label={
        isActive
          ? isPlaying
            ? `Pause ${reel.title || "reel"}`
            : `Play ${reel.title || "reel"}`
          : reel.title || "Select reel"
      }
      className={cardClasses}
    >
      <video
        ref={videoRef}
        poster={reel.thumbnail_url || undefined}
        autoPlay={isActive && isInViewport}
        muted
        loop={shouldLoop}
        playsInline
        preload={isActive ? "auto" : "metadata"}
        onLoadedData={(e) => {
          if (isActive && isInViewport && !userPausedRef.current && e.currentTarget.paused) {
            attemptMutedPlay(e.currentTarget);
          }
        }}
        onCanPlay={(e) => {
          if (isActive && isInViewport && !userPausedRef.current && e.currentTarget.paused) {
            attemptMutedPlay(e.currentTarget);
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          if (!shouldLoop && isActive && onVideoEnded) {
            onVideoEnded();
          }
        }}
        onError={(e) => {
          const mediaErr = e.currentTarget.error;
          const code = mediaErr?.code;
          const msg = mediaErr?.message || "";
          console.warn("Reel video error:", {
            url: reel.video_url,
            code,
            message: msg,
          });
          setIsPlaying(false);
          if (code === 2) {
            setCodecError(
              "Unable to load video due to a network or storage access error."
            );
          } else if (code === 3) {
            setCodecError(
              "Video stream could not be decoded. Please re-encode as standard H.264 .mp4 or .webm."
            );
          } else if (code === 1) {
            setCodecError("Video playback was aborted.");
          } else {
            setCodecError(
              "Unable to play this video source. Verify the URL is accessible and uses H.264 .mp4 or .webm."
            );
          }
        }}
        className={`h-full w-full object-cover ${
          isActive ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        <source src={reel.video_url} type={getVideoMimeType(reel.video_url)} />
      </video>

      {/* Unsupported Codec / Playback Error Message */}
      {isActive && codecError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#2C1810]/85 p-6 text-center">
          <p className="text-xs font-sans text-[#FAF4E8]/90 leading-relaxed">
            {codecError}
          </p>
        </div>
      )}

      {/* Play indicator only when active video is paused or autoplay was blocked */}
      {isActive && !isPlaying && !codecError && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#2C1810]/15"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF4E8]/90 text-[#2C1810] shadow-md">
            <Play className="h-5 w-5 fill-current ml-0.5" />
          </span>
        </div>
      )}

      {/* Linked Product Anchor Tag at Bottom-Left (Active Card Only, Never Overlaps Mute Button) */}
      {isActive && (reel.linked_product?.slug || reel.product_slug) && (
        <Link
          href={`/shop/product/${reel.linked_product?.slug || reel.product_slug}`}
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-3 z-20 inline-flex max-w-[calc(100%-4.75rem)] items-center gap-1.5 rounded-sm border border-[#D49B38]/50 bg-[#2C1810]/80 backdrop-blur-xs px-3 py-2 text-xs sm:text-sm font-sans font-medium text-[#FAF4E8] hover:border-[#D49B38] hover:bg-[#2C1810] transition-colors"
        >
          <span className="truncate">
            Shop {reel.linked_product?.name || reel.title || "Product"}
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#D49B38]" aria-hidden="true" />
        </Link>
      )}

      {/* Unobtrusive Mute / Unmute Toggle in Bottom-Right (Active Card Only) */}
      {isActive && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          aria-label={isMuted ? "Unmute reel" : "Mute reel"}
          className="absolute bottom-3 right-3 z-20 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-[#2C1810]/75 backdrop-blur-xs text-[#FAF4E8] hover:bg-[#2C1810]/90 transition-colors cursor-pointer"
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>
      )}
    </div>
  );
}

export function WatchAndShopReels({ reels }: WatchAndShopReelsProps) {
  const activeReels = Array.isArray(reels)
    ? reels.filter((r) => r.is_active !== false && Boolean(r.video_url))
    : [];

  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [isInViewport, setIsInViewport] = useState(true);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInViewport(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const total = activeReels.length;
  const safeIndex = total > 0 ? ((activeIndex % total) + total) % total : 0;
  const prevIndex = total > 0 ? (safeIndex - 1 + total) % total : 0;
  const nextIndex = total > 0 ? (safeIndex + 1) % total : 0;

  const goPrev = () => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const goNext = () => {
    if (total <= 1) return;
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
      ref={sectionRef}
      aria-label="Watch & Shop Reels"
      style={{ overflowAnchor: "none" }}
      className="w-full overflow-hidden bg-transparent border-b border-[#E6D8C0]/60 py-14 sm:py-20"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Header */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#9E2A47] font-semibold font-sans mb-2">
            Shringar in Motion
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#2C1810] leading-[1.18]">
            Watch &amp; Shop
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#261A14] font-sans">
            See our handcrafted Poshak, Mukut, and Chitrapatt collections come alive — tap to play or pause.
          </p>
          <a
            href="https://www.instagram.com/kanhaiyacollection_/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#9E2A47] hover:text-[#2C1810] underline underline-offset-4 decoration-[#D49B38]/60 hover:decoration-[#2C1810] transition-colors"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 shrink-0"
              aria-hidden="true"
            >
              <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
              <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
            </svg>
            <span>@kanhaiyacollection_</span>
          </a>
        </div>

        {total === 0 ? (
          <div className="mx-auto max-w-md rounded-sm border border-[#D49B38]/40 bg-[#FAF4E8] px-6 py-12 text-center">
            <p className="font-serif text-xl font-medium text-[#2C1810]">
              New reels coming soon
            </p>
            <p className="mt-2 text-xs sm:text-sm font-sans text-[#261A14]/75">
              Follow our latest Thakur Ji shringar &amp; poshak showcases on Instagram in the meantime.
            </p>
            <a
              href="https://www.instagram.com/kanhaiyacollection_/"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-sm border border-[#D49B38]/60 bg-[#2C1810] px-5 py-2.5 text-xs font-sans font-semibold tracking-wide text-[#FAF4E8] hover:bg-[#3E2216] transition-colors"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
              <span>@kanhaiyacollection_</span>
            </a>
          </div>
        ) : (
          <>
            {/* Centered 9:16 Carousel Stage with Peeking Side Reels (Fixed Min-Height to Prevent Layout Shift) */}
            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              style={{ overflowAnchor: "none", touchAction: "pan-y" }}
              className="relative flex items-center justify-center overflow-hidden touch-pan-y overscroll-x-contain py-3 min-h-[490px] min-[400px]:min-h-[545px] sm:min-h-[595px] md:min-h-[630px] lg:min-h-[665px]"
            >
              <div className="flex items-center justify-center gap-3 sm:gap-6 md:gap-8">
                {total > 1 && (
                  <div className="hidden min-[360px]:block">
                    <ReelSlide
                      reel={activeReels[prevIndex]}
                      isActive={false}
                      isInViewport={isInViewport}
                      isMuted={isMuted}
                      shouldLoop={false}
                      onToggleMute={() => setIsMuted((m) => !m)}
                      onActivate={goPrev}
                    />
                  </div>
                )}

                {/* Active Center Card with Outer-Edge Navigation Arrows */}
                <div className="relative shrink-0">
                  <ReelSlide
                    reel={activeReels[safeIndex]}
                    isActive={true}
                    isInViewport={isInViewport}
                    isMuted={isMuted}
                    shouldLoop={total <= 1}
                    onToggleMute={() => setIsMuted((m) => !m)}
                    onActivate={() => {}}
                    onVideoEnded={total > 1 ? goNext : undefined}
                  />

                  {total > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={goPrev}
                        aria-label="Previous reel"
                        className="absolute -left-4 sm:-left-5 top-1/2 -translate-y-1/2 z-30 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-[#2C1810] text-[#FAF4E8] shadow-lg border border-[#D49B38]/40 hover:bg-[#3E2216] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>

                      <button
                        type="button"
                        onClick={goNext}
                        aria-label="Next reel"
                        className="absolute -right-4 sm:-right-5 top-1/2 -translate-y-1/2 z-30 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-[#2C1810] text-[#FAF4E8] shadow-lg border border-[#D49B38]/40 hover:bg-[#3E2216] transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  )}
                </div>

                {total > 1 && (
                  <div className="hidden min-[360px]:block">
                    <ReelSlide
                      reel={activeReels[nextIndex]}
                      isActive={false}
                      isInViewport={isInViewport}
                      isMuted={isMuted}
                      shouldLoop={false}
                      onToggleMute={() => setIsMuted((m) => !m)}
                      onActivate={goNext}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Subtle Pagination Dots */}
            {total > 1 && (
              <div className="mt-5 flex items-center justify-center gap-1.5">
                {activeReels.map((r, idx) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`View reel ${idx + 1}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === safeIndex
                        ? "w-6 bg-[#2C1810]"
                        : "w-2 bg-[#E6D8C0] hover:bg-[#9E2A47]"
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
