"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

function PeacockFeatherIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Subtle Feather Quills */}
      <path
        d="M60 212 C58 158, 60 112, 62 28"
        stroke="url(#featherGold)"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.85"
      />
      {/* Outer Radiant Plume Halo */}
      <ellipse
        cx="61"
        cy="68"
        rx="36"
        ry="52"
        fill="url(#featherTealGlow)"
        opacity="0.48"
      />
      {/* Delicate Barbules */}
      <path
        d="M61 48 C40 52, 29 72, 34 94 M61 62 C38 72, 30 92, 39 114 M61 78 C43 90, 38 110, 46 130 M61 98 C47 110, 45 128, 52 146"
        stroke="#D4A243"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M61 48 C82 52, 93 72, 88 94 M61 62 C84 72, 92 92, 83 114 M61 78 C79 90, 84 110, 76 130 M61 98 C75 110, 77 128, 70 146"
        stroke="#D4A243"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* Eye Ring: Antique Gold -> Emerald -> Deep Peacock Sapphire */}
      <ellipse cx="61" cy="64" rx="22" ry="30" fill="#1C5D70" opacity="0.72" />
      <ellipse cx="61" cy="64" rx="15" ry="21" fill="#C8891A" opacity="0.85" />
      <ellipse cx="61" cy="66" rx="10" ry="14" fill="#0B222D" />
      <circle cx="64" cy="61" r="2.6" fill="#FFFDF7" opacity="0.75" />
      <defs>
        <linearGradient id="featherGold" x1="60" y1="212" x2="62" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8A5E12" stopOpacity="0.2" />
          <stop offset="0.5" stopColor="#E5B85B" stopOpacity="0.85" />
          <stop offset="1" stopColor="#FFFDF7" stopOpacity="0.4" />
        </linearGradient>
        <radialGradient id="featherTealGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(61 68) rotate(90) scale(52 36)">
          <stop stopColor="#2A7A8C" stopOpacity="0.85" />
          <stop offset="0.65" stopColor="#123C4A" stopOpacity="0.4" />
          <stop offset="1" stopColor="#091D26" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

export function GopalShringarVideoBanner() {
  const { t } = useI18n();
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafMoveRef = useRef<number>(0);

  const [hasEntered, setHasEntered] = useState(false);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [isInViewport, setIsInViewport] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(true);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Track responsive breakpoint for desktop vs dedicated mobile video source & cursor 3D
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

  // Lazy-load video approaching viewport + reveal entrance + pause outside viewport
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
      { rootMargin: "320px 0px" }
    );

    const playObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting;
        setIsInViewport(visible);
        if (visible && entry.intersectionRatio >= 0.12) {
          setHasEntered(true);
        }
      },
      { threshold: [0, 0.12, 0.35] }
    );

    preloadObserver.observe(el);
    playObserver.observe(el);

    return () => {
      preloadObserver.disconnect();
      playObserver.disconnect();
    };
  }, []);

  // Coordinate autoplay / pause safely based on viewport visibility, reduced motion & tab visibility
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !shouldLoadVideo || videoFailed) return;

    const syncPlayback = () => {
      if (reducedMotion || document.hidden || !isInViewport) {
        if (!vid.paused) vid.pause();
      } else {
        const playPromise = vid.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            // Autoplay blocked by browser policy; keep clean poster image
          });
        }
      }
    };

    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [shouldLoadVideo, isInViewport, reducedMotion, videoFailed, isDesktopViewport]);

  // Smooth desktop cursor 3D parallax (mouse only, zero React re-renders per frame)
  const applyParallaxVars = (nx: number, ny: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    // Clamp subtle luxury range: ±4.2deg tilt & ±18px parallax
    stage.style.setProperty("--tilt-x", `${(-ny * 4.2).toFixed(2)}deg`);
    stage.style.setProperty("--tilt-y", `${(nx * 4.2).toFixed(2)}deg`);
    stage.style.setProperty("--px", `${(nx * 18).toFixed(2)}px`);
    stage.style.setProperty("--py", `${(ny * 14).toFixed(2)}px`);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reducedMotion || !isDesktopViewport || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;

    if (rafMoveRef.current) cancelAnimationFrame(rafMoveRef.current);
    rafMoveRef.current = requestAnimationFrame(() => applyParallaxVars(nx, ny));
  };

  const handlePointerLeave = () => {
    if (rafMoveRef.current) cancelAnimationFrame(rafMoveRef.current);
    applyParallaxVars(0, 0);
  };

  useEffect(() => {
    return () => {
      if (rafMoveRef.current) cancelAnimationFrame(rafMoveRef.current);
    };
  }, []);

  const posterSrc = isDesktopViewport
    ? "/videos/gopal-shringar-poster.jpg"
    : "/videos/gopal-shringar-mobile-poster.jpg";
  const mp4Src = isDesktopViewport
    ? "/videos/gopal-shringar-desktop.mp4"
    : "/videos/gopal-shringar-mobile.mp4";
  const webmSrc = isDesktopViewport
    ? "/videos/gopal-shringar-desktop.webm"
    : "/videos/gopal-shringar-mobile.webm";

  const showReveal = hasEntered || reducedMotion;

  return (
    <section
      ref={sectionRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-labelledby="shringar-video-banner-heading"
      className="relative w-full overflow-hidden border-y border-[#C8891A]/30 bg-[#081A22] text-[#FFFDF7] [perspective:1200px]"
    >
      {/* Top Antique Gold Accent Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] bg-gradient-to-r from-transparent via-[#D99B26]/80 to-transparent"
      />

      {/* 3D Interactive Stage Container */}
      <div
        ref={stageRef}
        style={
          {
            "--tilt-x": "0deg",
            "--tilt-y": "0deg",
            "--px": "0px",
            "--py": "0px",
            transformStyle: "preserve-3d",
            transform: reducedMotion
              ? "none"
              : "rotateX(var(--tilt-x)) rotateY(var(--tilt-y))",
          } as React.CSSProperties
        }
        className="relative w-full min-h-[540px] sm:min-h-[580px] lg:min-h-[640px] flex items-end md:items-center transition-transform duration-300 ease-out motion-reduce:transition-none"
      >
        {/* LAYER 1 (Deep Background Z): Video / Optimized Poster Fallback */}
        <div
          style={{
            transform: reducedMotion
              ? "none"
              : "translate3d(calc(var(--px) * -0.8), calc(var(--py) * -0.8), -24px) scale(1.07)",
          }}
          className={`absolute inset-0 overflow-hidden transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            showReveal ? "opacity-100" : "opacity-0"
          }`}
        >
          {/* Poster Image always reserved to prevent any CLS and serve immediate/offline fallback */}
          <Image
            src={posterSrc}
            alt="Laddu Gopal ji in royal peacock-blue silk poshak with kundan mukut, bansuri, and glowing brass diya"
            fill
            sizes="100vw"
            quality={85}
            className="object-cover object-center"
          />

          {/* Lazy-mounted Looping Video (paused automatically outside viewport or under reduced motion) */}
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

        {/* Cinematic Peacock-Blue & Warm Gold Atmospheric Contrast Scrims */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06141B]/92 via-[#081A22]/52 to-[#081A22]/25 md:bg-gradient-to-r md:from-[#06141B]/90 md:via-[#081A22]/58 md:via-50% md:to-transparent"
        />

        {/* LAYER 2 (Mid Depth Z): Subtle 3D Architectural Inner Frame + Floating Peacock Feathers */}
        <div
          aria-hidden="true"
          style={{
            transform: reducedMotion
              ? "none"
              : "translate3d(calc(var(--px) * 0.45), calc(var(--py) * 0.45), 18px)",
          }}
          className="pointer-events-none hidden md:block absolute inset-6 lg:inset-10 rounded-3xl border border-[#E5B85B]/20 transition-transform duration-300 ease-out"
        />

        {/* Floating Mor-Pankh Elements (Desktop only so mobile stays crisp & uncluttered) */}
        <div
          aria-hidden="true"
          style={{
            transform: reducedMotion
              ? "none"
              : "translate3d(calc(var(--px) * 1.1), calc(var(--py) * 1.1), 28px)",
          }}
          className="pointer-events-none hidden lg:block absolute top-10 right-[9%] z-10 w-24 opacity-75 transition-transform duration-300 ease-out"
        >
          <PeacockFeatherIllustration className="shringar-feather-a w-full h-auto drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)]" />
        </div>

        <div
          aria-hidden="true"
          style={{
            transform: reducedMotion
              ? "none"
              : "translate3d(calc(var(--px) * 0.75), calc(var(--py) * 0.75), 22px)",
          }}
          className="pointer-events-none hidden lg:block absolute bottom-8 right-[24%] z-10 w-16 opacity-60 transition-transform duration-300 ease-out"
        >
          <PeacockFeatherIllustration className="shringar-feather-b w-full h-auto drop-shadow-[0_10px_20px_rgba(0,0,0,0.4)]" />
        </div>

        {/* LAYER 3 (Foreground Z): Typography & Interactive CTA */}
        <div
          style={{
            transform: reducedMotion
              ? "none"
              : "translate3d(calc(var(--px) * 0.65), calc(var(--py) * 0.65), 44px)",
          }}
          className="relative z-20 container mx-auto max-w-7xl px-5 sm:px-8 lg:px-12 py-12 sm:py-16 lg:py-20 transition-transform duration-300 ease-out"
        >
          <div className="max-w-xl lg:max-w-2xl space-y-4 sm:space-y-5">
            {/* Eyebrow */}
            <div
              className={`inline-flex items-center gap-2 text-[11px] sm:text-xs font-sans font-semibold uppercase tracking-[0.22em] text-[#E5B85B] transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
              }`}
            >
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-[#E5B85B]" />
              <span>{t("home.shringarBannerEyebrow")}</span>
            </div>

            {/* Staggered Display Headline */}
            <h2
              id="shringar-video-banner-heading"
              className={`font-serif text-3xl sm:text-5xl lg:text-[3.4rem] font-medium tracking-tight text-[#FFFDF7] leading-[1.22] drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)] transition-[opacity,transform] duration-700 delay-100 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-7"
              }`}
            >
              {t("home.shringarBannerHeadline")}
            </h2>

            {/* Supporting Line */}
            <p
              className={`max-w-lg font-sans text-sm sm:text-base lg:text-lg text-[#F4E8D3]/92 leading-relaxed transition-[opacity,transform] duration-700 delay-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-7"
              }`}
            >
              {t("home.shringarBannerSubtitle")}
            </p>

            {/* Primary CTA with subtle 3D depth hover */}
            <div
              className={`pt-2 transition-[opacity,transform] duration-700 delay-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-7"
              }`}
            >
              <Link
                href="/shop"
                className="group inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#C8891A] to-[#D99B26] px-7 py-3 text-sm font-sans font-semibold tracking-wide text-[#FFFDF7] shadow-[0_10px_28px_rgba(200,137,26,0.35)] transition-[transform,box-shadow,filter] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_16px_36px_rgba(217,155,38,0.48)] hover:brightness-105 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5B85B]"
              >
                <span>{t("home.shringarBannerCta")}</span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Antique Gold Accent Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[2px] bg-gradient-to-r from-transparent via-[#D99B26]/80 to-transparent"
      />
    </section>
  );
}
