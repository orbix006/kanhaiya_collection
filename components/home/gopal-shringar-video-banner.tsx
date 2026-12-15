"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

const CHAPTER_BREAKPOINTS = [0, 0.25, 0.5, 0.75] as const;

export function GopalShringarVideoBanner() {
  const { t } = useI18n();
  const sectionRef = useRef<HTMLElement | null>(null);
  const mediaLayerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number>(0);

  const [hasEntered, setHasEntered] = useState(false);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [isInViewport, setIsInViewport] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(true);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [activeChapter, setActiveChapter] = useState<number>(0);
  const [progressPercent, setProgressPercent] = useState<number>(0);

  useEffect(() => {
    const mqDesktop = window.matchMedia("(min-width: 768px)");
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncViewport = () => setIsDesktopViewport(mqDesktop.matches);
    const syncMotion = () => setReducedMotion(mqMotion.matches);

    syncViewport();
    syncMotion();

    mqDesktop.addEventListener("change", syncViewport);
    mqMotion.addEventListener("change", syncMotion);
    return () => {
      mqDesktop.removeEventListener("change", syncViewport);
      mqMotion.removeEventListener("change", syncMotion);
    };
  }, []);

  // Lazy-load near viewport + reveal + auto pause outside viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const preloadObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoadVideo(true);
          preloadObserver.disconnect();
        }
      },
      { rootMargin: "360px 0px" }
    );

    const playObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting;
        setIsInViewport(visible);
        if (visible && entry.intersectionRatio >= 0.1) {
          setHasEntered(true);
        }
      },
      { threshold: [0, 0.1, 0.35] }
    );

    preloadObserver.observe(el);
    playObserver.observe(el);

    return () => {
      preloadObserver.disconnect();
      playObserver.disconnect();
    };
  }, []);

  // Playback synchronization (autoplay when visible, respect reduced motion / tab visibility / manual pause)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !shouldLoadVideo || videoFailed) return;

    const syncPlayback = () => {
      if (reducedMotion || userPaused || document.hidden || !isInViewport) {
        if (!vid.paused) vid.pause();
      } else {
        const p = vid.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            // Browser blocked autoplay; poster remains intact
          });
        }
      }
    };

    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [shouldLoadVideo, isInViewport, reducedMotion, userPaused, videoFailed, isDesktopViewport]);

  // Subtle passive scroll-driven depth shift on media layer (GPU transform, zero React re-renders)
  useEffect(() => {
    if (reducedMotion) return;

    const updateScrollShift = () => {
      const sec = sectionRef.current;
      const layer = mediaLayerRef.current;
      if (!sec || !layer) return;
      const rect = sec.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const progress = Math.max(-1, Math.min(1, (vh * 0.5 - (rect.top + rect.height * 0.5)) / vh));
      layer.style.setProperty("--scroll-y", `${(progress * 18).toFixed(1)}px`);
      layer.style.setProperty("--scroll-scale", `${(1.05 + Math.abs(progress) * 0.025).toFixed(4)}`);
    };

    const onScroll = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(updateScrollShift);
    };

    updateScrollShift();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [reducedMotion]);

  // Gentle desktop pointer light-sweep offset
  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reducedMotion || !isDesktopViewport || e.pointerType !== "mouse") return;
    const layer = mediaLayerRef.current;
    if (!layer) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    layer.style.setProperty("--mx", `${(-nx * 10).toFixed(1)}px`);
    layer.style.setProperty("--my", `${(-ny * 8).toFixed(1)}px`);
  };

  const handlePointerLeave = () => {
    const layer = mediaLayerRef.current;
    if (!layer) return;
    layer.style.setProperty("--mx", "0px");
    layer.style.setProperty("--my", "0px");
  };

  const handleVideoTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !vid.duration || !Number.isFinite(vid.duration)) return;
    const ratio = vid.currentTime / vid.duration;
    setProgressPercent(Math.min(100, Math.max(0, Math.round(ratio * 100))));
    const chapter = CHAPTER_BREAKPOINTS.reduce<number>(
      (acc, bp, idx) => (ratio >= bp ? idx : acc),
      0
    );
    setActiveChapter(chapter);
  };

  const posterSrc = isDesktopViewport
    ? "/videos/braj-journey-poster.jpg"
    : "/videos/braj-journey-mobile-poster.jpg";
  const mp4Src = isDesktopViewport
    ? "/videos/braj-journey-desktop.mp4"
    : "/videos/braj-journey-mobile.mp4";
  const webmSrc = isDesktopViewport
    ? "/videos/braj-journey-desktop.webm"
    : "/videos/braj-journey-mobile.webm";

  const showReveal = hasEntered || reducedMotion;
  const chapters = [
    t("home.brajChapter1"),
    t("home.brajChapter2"),
    t("home.brajChapter3"),
    t("home.brajChapter4"),
  ];

  return (
    <section
      ref={sectionRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-labelledby="braj-video-banner-heading"
      className="relative w-full overflow-hidden border-y border-[#D4A243]/25 bg-[#061018] text-[#FDF8EE]"
    >
      {/* Top & bottom antique-gold hairline framing */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-30 h-px bg-gradient-to-r from-transparent via-[#E5C27A]/65 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-px bg-gradient-to-r from-transparent via-[#D4A243]/55 to-transparent"
      />

      {/* Immersive Cinematic Viewport Stage */}
      <div className="relative w-full min-h-[590px] sm:min-h-[620px] md:min-h-[640px] lg:h-[78svh] lg:max-h-[760px] flex flex-col justify-end">
        {/* Background Video + Seamless Poster Fallback + Scroll Parallax Depth */}
        <div
          ref={mediaLayerRef}
          style={
            {
              "--scroll-y": "0px",
              "--scroll-scale": "1.05",
              "--mx": "0px",
              "--my": "0px",
              transform: reducedMotion
                ? "none"
                : "translate3d(var(--mx), calc(var(--scroll-y) + var(--my)), 0) scale(var(--scroll-scale))",
            } as React.CSSProperties
          }
          className={`absolute inset-0 overflow-hidden transition-opacity duration-[900ms] ease-out motion-reduce:transition-none ${
            showReveal ? "opacity-100" : "opacity-0"
          }`}
        >
          <Image
            src={posterSrc}
            alt="Golden morning sunlight over Vrindavan temples and Yamuna river transitioning into detailed Laddu Gopal shringar craft"
            fill
            sizes="100vw"
            quality={88}
            loading="lazy"
            className="object-cover object-center"
          />

          {shouldLoadVideo && !videoFailed && !reducedMotion && (
            <video
              key={mp4Src}
              ref={videoRef}
              muted
              loop
              playsInline
              autoPlay
              preload="metadata"
              poster={posterSrc}
              aria-hidden="true"
              onCanPlay={() => setVideoReady(true)}
              onTimeUpdate={handleVideoTimeUpdate}
              onError={() => setVideoFailed(true)}
              className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
                videoReady ? "opacity-100" : "opacity-0"
              }`}
            >
              <source src={webmSrc} type="video/webm" />
              <source src={mp4Src} type="video/mp4" />
            </video>
          )}
        </div>

        {/* Multi-stage Atmospheric Lighting Scrims (midnight shadow below, airy golden haze above) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050D15]/95 via-[#071422]/45 via-45% to-[#061018]/25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(240,193,101,0.14)_0%,transparent_58%)]"
        />

        {/* Delicate Centered Temple-Sanctuary Architectural Outline (Desktop/Tablet) */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden md:block absolute inset-6 lg:inset-9 z-10 rounded-[28px] border border-[#EBD6B9]/14"
        />

        {/* Subtle Floating Editorial Playback Control (Top Right) */}
        {!reducedMotion && !videoFailed && (
          <div className="absolute top-5 right-5 md:top-9 md:right-10 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUserPaused((p) => !p)}
              aria-label={userPaused ? "Play Braj journey video" : "Pause Braj journey video"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E5C27A]/35 bg-[#061018]/65 text-[#FDF8EE] backdrop-blur-sm transition-colors hover:border-[#E5C27A] hover:bg-[#0D2132] cursor-pointer"
            >
              {userPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          </div>
        )}

        {/* Foreground Centered-Sanctuary Typography + Smooth Staggered Entrance */}
        <div className="relative z-20 container mx-auto max-w-6xl px-5 sm:px-8 lg:px-12 pb-10 sm:pb-12 lg:pb-14 pt-36">
          <div className="flex flex-col items-center text-center space-y-4 sm:space-y-5">
            {/* Eyebrow */}
            <div
              className={`inline-flex items-center gap-3 text-[10px] sm:text-xs font-sans font-semibold uppercase tracking-[0.26em] text-[#E5C27A] transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5"
              }`}
            >
              <span aria-hidden="true" className="h-px w-6 sm:w-8 bg-[#D4A243]/75" />
              <span>{t("home.brajVideoEyebrow")}</span>
              <span aria-hidden="true" className="h-px w-6 sm:w-8 bg-[#D4A243]/75" />
            </div>

            {/* Main Devanagari Serif Display Headline */}
            <h2
              id="braj-video-banner-heading"
              style={{
                fontFamily:
                  '"Noto Serif Devanagari", "Cormorant Garamond", "Noto Sans Devanagari", Georgia, serif',
              }}
              className={`text-[30px] min-[390px]:text-[34px] sm:text-5xl lg:text-[54px] font-semibold tracking-tight text-[#FDF8EE] leading-[1.28] drop-shadow-[0_4px_24px_rgba(4,10,18,0.75)] transition-[opacity,transform] duration-[800ms] delay-100 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
              }`}
            >
              {t("home.brajVideoHeadline")}
            </h2>

            {/* Supporting Editorial Line */}
            <p
              className={`max-w-2xl text-[13px] sm:text-base lg:text-[17px] text-[#EBD6B9]/92 leading-[1.7] drop-shadow-[0_2px_14px_rgba(4,10,18,0.65)] transition-[opacity,transform] duration-[800ms] delay-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
              }`}
            >
              {t("home.brajVideoSubtitle")}
            </p>

            {/* Primary Sanctuary CTA */}
            <div
              className={`pt-1 transition-[opacity,transform] duration-[800ms] delay-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
              }`}
            >
              <Link
                href="/shop"
                className="group inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full border border-[#E5C27A]/60 bg-[#0A1826]/75 px-8 py-3 text-sm font-sans font-semibold tracking-wide text-[#FDF8EE] backdrop-blur-sm shadow-[0_14px_34px_rgba(4,10,18,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#F2D184] hover:bg-[#D4A243] hover:text-[#071422] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5C27A]"
              >
                <span>{t("home.brajVideoCta")}</span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                />
              </Link>
            </div>

            {/* Choreographed 4-Scene Chapter Indicator synced with video loop */}
            <div
              aria-hidden="true"
              className={`pt-4 w-full max-w-xl transition-opacity duration-700 delay-300 ${
                showReveal ? "opacity-100" : "opacity-0"
              }`}
            >
              <div className="h-[2px] w-full rounded-full bg-[#EBD6B9]/20 overflow-hidden mb-2.5">
                <div
                  className="h-full bg-gradient-to-r from-[#D4A243] to-[#F3D78B] transition-[width] duration-200 ease-linear"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="grid grid-cols-4 gap-2 text-[10px] sm:text-[11px] font-sans tracking-wider uppercase">
                {chapters.map((label, idx) => (
                  <span
                    key={label}
                    className={`truncate transition-colors duration-300 ${
                      activeChapter === idx
                        ? "text-[#F3D78B] font-semibold"
                        : "text-[#EBD6B9]/50 font-normal"
                    }`}
                  >
                    0{idx + 1} · {label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
