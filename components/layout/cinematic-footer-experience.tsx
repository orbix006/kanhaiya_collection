"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

interface RosePetalConfig {
  id: string;
  left: string;
  sizeClass: string;
  fill: string;
  blurClass: string;
  duration: string;
  delay: string;
  desktopOnly?: boolean;
  variant: "a" | "b" | "c";
}

const ROSE_PETALS: RosePetalConfig[] = [
  {
    id: "petal-1",
    left: "10%",
    sizeClass: "w-4 h-4 sm:w-5 sm:h-5",
    fill: "#800020",
    blurClass: "opacity-65",
    duration: "15s",
    delay: "-3s",
    variant: "a",
  },
  {
    id: "petal-2",
    left: "28%",
    sizeClass: "w-3.5 h-3.5 sm:w-4 sm:h-4",
    fill: "#B83232",
    blurClass: "opacity-55 blur-[0.5px]",
    duration: "19s",
    delay: "-9s",
    variant: "b",
  },
  {
    id: "petal-3",
    left: "52%",
    sizeClass: "w-4 h-4 sm:w-5 sm:h-5",
    fill: "#9E2A3B",
    blurClass: "opacity-50 blur-[1px]",
    duration: "22s",
    delay: "-14s",
    desktopOnly: true,
    variant: "c",
  },
  {
    id: "petal-4",
    left: "72%",
    sizeClass: "w-3.5 h-3.5 sm:w-4.5 sm:h-4.5",
    fill: "#800020",
    blurClass: "opacity-60",
    duration: "17s",
    delay: "-6s",
    variant: "b",
  },
  {
    id: "petal-5",
    left: "88%",
    sizeClass: "w-4.5 h-4.5 sm:w-5.5 sm:h-5.5",
    fill: "#A6283E",
    blurClass: "opacity-45 blur-[1px]",
    duration: "24s",
    delay: "-18s",
    desktopOnly: true,
    variant: "a",
  },
];

const GOLD_MOTES = [
  { id: "mote-1", left: "16%", top: "68%", size: "w-1.5 h-1.5", duration: "11s", delay: "-2s" },
  { id: "mote-2", left: "38%", top: "74%", size: "w-2 h-2", duration: "14s", delay: "-7s", desktopOnly: true },
  { id: "mote-3", left: "61%", top: "64%", size: "w-1.5 h-1.5", duration: "12.5s", delay: "-4s" },
  { id: "mote-4", left: "79%", top: "72%", size: "w-2 h-2", duration: "16s", delay: "-10s", desktopOnly: true },
  { id: "mote-5", left: "91%", top: "58%", size: "w-1.5 h-1.5", duration: "13s", delay: "-5s", desktopOnly: true },
];

const HORIZON_DIYAS = [
  { id: "diya-1", left: "14%", bottom: "18%", duration: "3.6s", delay: "-0.8s", desktopOnly: true },
  { id: "diya-2", left: "48%", bottom: "15%", duration: "4.2s", delay: "-2.1s" },
  { id: "diya-3", left: "82%", bottom: "19%", duration: "3.9s", delay: "-1.3s", desktopOnly: true },
];

function RosePetalSvg({ fill, className }: { fill: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 2.5C7.6 5.2 4.5 9.8 5.2 14.8C5.8 18.8 8.9 21.5 12 21.5C15.6 21.5 18.8 18.4 18.8 14.1C18.8 9.2 15.8 5 12 2.5Z"
        fill={fill}
        fillOpacity="0.82"
      />
      <path
        d="M12 4.5C10.4 8.5 10.6 13.5 12 19.5"
        stroke="#E5C77F"
        strokeOpacity="0.35"
        strokeWidth="0.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LotusBlossomSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <path
        d="M16 4C13.5 9.5 13 15 16 21C19 15 18.5 9.5 16 4Z"
        fill="#FFFCF5"
        fillOpacity="0.72"
      />
      <path
        d="M16 21C11 19 6.5 15.5 6 10.5C9.8 11.2 13.2 14.5 16 21Z"
        fill="#E5C77F"
        fillOpacity="0.58"
      />
      <path
        d="M16 21C21 19 25.5 15.5 26 10.5C22.2 11.2 18.8 14.5 16 21Z"
        fill="#E5C77F"
        fillOpacity="0.58"
      />
      <path
        d="M16 21.5C11.5 22.2 8 20.5 6 18C10 18.2 13 19.6 16 21.5Z"
        fill="#C99A32"
        fillOpacity="0.5"
      />
      <path
        d="M16 21.5C20.5 22.2 24 20.5 26 18C22 18.2 19 19.6 16 21.5Z"
        fill="#C99A32"
        fillOpacity="0.5"
      />
    </svg>
  );
}

function PeacockFiligreeSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} fill="none" aria-hidden="true">
      <path
        d="M14 106C34 74 58 48 96 22"
        stroke="#E5C77F"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <ellipse
        cx="84"
        cy="32"
        rx="16"
        ry="10"
        transform="rotate(-35 84 32)"
        stroke="#C99A32"
        strokeOpacity="0.48"
        strokeWidth="1.1"
      />
      <ellipse
        cx="84"
        cy="32"
        rx="8"
        ry="5"
        transform="rotate(-35 84 32)"
        fill="#C99A32"
        fillOpacity="0.22"
      />
      <circle cx="84" cy="32" r="2.2" fill="#FFFCF5" fillOpacity="0.65" />
      <path
        d="M44 74C52 60 66 56 76 58M36 84C42 70 54 66 64 68M56 62C64 50 74 46 84 48"
        stroke="#E5C77F"
        strokeOpacity="0.32"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DiyaGlow({
  left,
  bottom,
  duration,
  delay,
  desktopOnly,
}: {
  left: string;
  bottom: string;
  duration: string;
  delay: string;
  desktopOnly?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      style={{ left, bottom, animationDuration: duration, animationDelay: delay }}
      className={`kc-footer-diya pointer-events-none absolute -translate-x-1/2 ${
        desktopOnly ? "hidden md:flex" : "flex"
      } flex-col items-center`}
    >
      {/* Warm flickering aura */}
      <span className="h-9 w-9 sm:h-11 sm:w-11 rounded-full bg-[radial-gradient(circle,rgba(255,220,130,0.72)_0%,rgba(201,154,50,0.28)_45%,transparent_72%)] blur-[2px] -mb-6" />
      {/* Tiny sacred flame + brass bowl */}
      <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6 relative z-10" fill="none">
        <path
          d="M12 4.5C13.6 7 14.2 8.7 13.7 10.2C13.4 11.1 12.7 11.7 12 11.7C11.3 11.7 10.6 11.1 10.3 10.2C9.8 8.7 10.4 7 12 4.5Z"
          fill="#FFF3C4"
        />
        <path
          d="M5.5 14C5.5 17 8.4 19.2 12 19.2C15.6 19.2 18.5 17 18.5 14H5.5Z"
          fill="#C99A32"
          fillOpacity="0.88"
          stroke="#5B1025"
          strokeOpacity="0.35"
          strokeWidth="0.6"
        />
      </svg>
    </div>
  );
}

export function CinematicFooterExperience() {
  const { lang } = useI18n();
  const isHindi = lang === "hi";

  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgParallaxRef = useRef<HTMLDivElement | null>(null);
  const fgParallaxRef = useRef<HTMLDivElement | null>(null);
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

  // Sync viewport breakpoint & prefers-reduced-motion
  useEffect(() => {
    const mqDesktop = window.matchMedia("(min-width: 768px)");
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncDesktop = () => setIsDesktopViewport(mqDesktop.matches);
    const syncMotion = () => setReducedMotion(mqMotion.matches);

    syncDesktop();
    syncMotion();

    mqDesktop.addEventListener("change", syncDesktop);
    mqMotion.addEventListener("change", syncMotion);
    return () => {
      mqDesktop.removeEventListener("change", syncDesktop);
      mqMotion.removeEventListener("change", syncMotion);
    };
  }, []);

  // Lazy-load near footer + scroll-reveal + pause outside viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const preloadObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadVideo(true);
          preloadObserver.disconnect();
        }
      },
      { rootMargin: "360px 0px" }
    );

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting;
        setIsInViewport(visible);
        if (visible && entry.intersectionRatio >= 0.06) {
          setHasEntered(true);
        }
      },
      { threshold: [0, 0.06, 0.25] }
    );

    preloadObserver.observe(el);
    visibilityObserver.observe(el);

    return () => {
      preloadObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }, []);

  // Synchronize muted loop playback when in view & permitted
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !shouldLoadVideo || videoFailed) return;

    const syncPlayback = () => {
      if (reducedMotion || userPaused || document.hidden || !isInViewport) {
        if (!vid.paused) vid.pause();
      } else {
        const playPromise = vid.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            // Autoplay blocked by browser policy; graceful poster remains visible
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

  // Subtle multi-layer scroll parallax (GPU transforms only, zero React state updates)
  useEffect(() => {
    if (reducedMotion) return;

    const updateParallax = () => {
      const root = containerRef.current;
      const bg = bgParallaxRef.current;
      const fg = fgParallaxRef.current;
      if (!root || !bg || !fg) return;

      const rect = root.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const progress = Math.max(
        -1,
        Math.min(1, (vh * 0.55 - (rect.top + rect.height * 0.5)) / vh)
      );
      bg.style.transform = `translate3d(0, ${(progress * 16).toFixed(1)}px, 0) scale(1.06)`;
      fg.style.transform = `translate3d(0, ${(-progress * 10).toFixed(1)}px, 0)`;
    };

    const onScroll = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(updateParallax);
    };

    updateParallax();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [reducedMotion]);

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
  const animationsPaused = reducedMotion || userPaused || !isInViewport;

  return (
    <div
      ref={containerRef}
      data-testid="cinematic-footer-experience"
      className={`relative w-full min-h-[370px] sm:min-h-[430px] lg:min-h-[470px] overflow-hidden bg-[#3D0816] text-[#FFFCF5] flex items-center justify-center ${
        animationsPaused ? "kc-footer-paused" : ""
      }`}
    >
      {/* LAYER 1: Braj Dham Video + Poster Background with Subtle Parallax Depth */}
      <div
        ref={bgParallaxRef}
        aria-hidden="true"
        className="absolute inset-0 will-change-transform transition-transform duration-200 ease-out"
        style={{ transform: "translate3d(0, 0px, 0) scale(1.06)" }}
      >
        <Image
          src={posterSrc}
          alt="Divine Braj Dham Yamuna Ghats and Sandstone Temples at Sunrise"
          fill
          sizes="100vw"
          quality={82}
          loading="lazy"
          className="object-cover object-center"
        />

        {shouldLoadVideo && !videoFailed && (
          <video
            key={mp4Src}
            ref={videoRef}
            poster={posterSrc}
            autoPlay={!reducedMotion}
            muted
            loop
            playsInline
            preload="metadata"
            onLoadedData={() => setVideoReady(true)}
            onPlaying={() => setVideoReady(true)}
            onError={() => setVideoFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ${
              videoReady && !reducedMotion && !userPaused ? "opacity-100" : "opacity-0"
            }`}
          >
            <source src={webmSrc} type="video/webm" />
            <source src={mp4Src} type="video/mp4" />
          </video>
        )}
      </div>

      {/* LAYER 2: Cinematic Tilak Maroon & Temple Gold Color Grading + Sunlight Rays */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#3D0816]/62 via-[#5B1025]/48 to-[#29201D]/65"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_75%_65%_at_50%_40%,rgba(229,199,127,0.22)_0%,rgba(201,154,50,0.08)_46%,rgba(58,8,20,0.48)_100%)]"
      />
      <div
        aria-hidden="true"
        className="kc-footer-sunbeams pointer-events-none absolute -top-1/4 left-1/4 h-[150%] w-[70%] z-10 opacity-40"
      />

      {/* Top Subtle Temple Gold Divider */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-30 h-px bg-gradient-to-r from-transparent via-[#E5C77F]/70 to-transparent"
      />

      {/* LAYER 3: Restraint Peacock Filigree + Horizon Glowing Diyas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      >
        <div className="hidden md:block kc-footer-sway-left absolute top-5 left-5 lg:top-8 lg:left-10 w-24 h-24 lg:w-32 lg:h-32 opacity-75">
          <PeacockFiligreeSvg className="w-full h-full" />
        </div>
        <div className="hidden md:block kc-footer-sway-right absolute top-6 right-5 lg:top-8 lg:right-10 w-24 h-24 lg:w-32 lg:h-32 -scale-x-100 opacity-75">
          <PeacockFiligreeSvg className="w-full h-full" />
        </div>

        {/* Softly illuminated diyas near water horizon */}
        {HORIZON_DIYAS.map((diya) => (
          <DiyaGlow key={diya.id} {...diya} />
        ))}
      </div>

      {/* LAYER 4: Foreground Multi-Speed Floating Rose Petals, Lotus Blossoms & Golden Motes */}
      <div
        ref={fgParallaxRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden will-change-transform"
      >
        {/* Rose Petals */}
        {ROSE_PETALS.map((petal) => (
          <span
            key={petal.id}
            style={{
              left: petal.left,
              top: "-10%",
              animationDuration: petal.duration,
              animationDelay: petal.delay,
            }}
            className={`kc-footer-petal-${petal.variant} absolute ${
              petal.desktopOnly ? "hidden md:block" : "block"
            } ${petal.blurClass}`}
          >
            <RosePetalSvg fill={petal.fill} className={petal.sizeClass} />
          </span>
        ))}

        {/* Golden Glowing Particles / Sun Dust */}
        {GOLD_MOTES.map((mote) => (
          <span
            key={mote.id}
            style={{
              left: mote.left,
              top: mote.top,
              animationDuration: mote.duration,
              animationDelay: mote.delay,
            }}
            className={`kc-footer-mote absolute rounded-full bg-[#FFE49E] shadow-[0_0_10px_rgba(229,199,127,0.9)] ${
              mote.desktopOnly ? "hidden md:block" : "block"
            } ${mote.size}`}
          />
        ))}

        {/* Subtle Floating Lotus Blossoms (Desktop & Tablet) */}
        <span
          style={{ left: "22%", top: "-8%", animationDuration: "24s", animationDelay: "-5s" }}
          className="hidden sm:block kc-footer-petal-c absolute opacity-60 blur-[0.4px]"
        >
          <LotusBlossomSvg className="w-5 h-5 sm:w-6 sm:h-6" />
        </span>
        <span
          style={{ left: "77%", top: "-8%", animationDuration: "27s", animationDelay: "-16s" }}
          className="hidden md:block kc-footer-petal-a absolute opacity-55"
        >
          <LotusBlossomSvg className="w-6 h-6" />
        </span>
      </div>

      {/* LAYER 5: Seamless Ivory Transition Mist Into Lower Footer Links */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-28 sm:h-32 bg-gradient-to-b from-transparent via-[#FFFCF5]/68 to-[#FFFCF5]"
      />

      {/* LAYER 6: Centered Devotional Braj Dham Editorial Plaque */}
      <div
        className={`relative z-30 mx-auto max-w-2xl px-5 sm:px-8 pt-10 pb-20 sm:pt-12 sm:pb-24 text-center transition-all duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showReveal ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5"
        }`}
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[#E5C77F]/45 bg-[#3D0816]/55 backdrop-blur-sm px-4 py-1 text-[10px] sm:text-[11px] font-sans font-semibold uppercase tracking-[0.22em] text-[#E5C77F] shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E5C77F]" aria-hidden="true" />
          <span>{isHindi ? "पावन ब्रज धाम वातावरण" : "Divine Braj Dham"}</span>
        </div>

        <h2 className="mt-4 font-serif text-2xl sm:text-4xl lg:text-[2.6rem] font-medium tracking-tight text-[#FFFCF5] leading-[1.22] drop-shadow-[0_4px_18px_rgba(24,4,9,0.55)]">
          {isHindi
            ? "वृंदावन की पावन आभा, कान्हा के हर श्रृंगार में"
            : "Where Sacred Braj Blesses Every Shringar"}
        </h2>

        <p className="mt-3 mx-auto max-w-xl font-sans text-xs sm:text-[15px] text-[#F8F3E9]/92 leading-relaxed drop-shadow-[0_2px_10px_rgba(24,4,9,0.55)]">
          {isHindi
            ? "यमुना के शांत घाटों और मंदिरों की भक्ति से प्रेरित — हस्तनिर्मित पोशाक, मुकुट और श्रीकृष्ण सेवा सामग्री।"
            : "Inspired by the tranquil ghats of the Yamuna and timeless Vrindavan craftsmanship — bringing purity and devotion to your daily seva."}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/shop"
            className="group inline-flex items-center gap-2 rounded-xl border border-[#E5C77F]/70 bg-[#FFFCF5] px-5 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-[#5B1025] shadow-[0_12px_32px_rgba(32,5,12,0.34)] transition-all duration-200 hover:bg-[#E5C77F] hover:text-[#29201D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C77F]"
          >
            <span>{isHindi ? "श्रृंगार संग्रह देखें" : "Explore Sacred Offerings"}</span>
            <ArrowRight className="h-4 w-4 text-[#800020] transition-transform duration-200 group-hover:translate-x-1" />
          </Link>

          <Link
            href="/about#story"
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5C77F]/45 bg-[#3D0816]/55 backdrop-blur-xs px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium text-[#FFFCF5] transition-colors hover:bg-[#5B1025]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C77F]"
          >
            <span>{isHindi ? "हमारी कथा" : "Our Story"}</span>
          </Link>
        </div>
      </div>

      {/* Subtle Ambient Play/Pause Control (Accessible, Non-Intrusive) */}
      {!reducedMotion && shouldLoadVideo && !videoFailed && (
        <button
          type="button"
          onClick={() => setUserPaused((p) => !p)}
          aria-label={userPaused ? "Resume ambient Braj video" : "Pause ambient Braj video"}
          title={userPaused ? "Resume ambient Braj video" : "Pause ambient Braj video"}
          className="absolute bottom-8 right-4 sm:bottom-10 sm:right-6 z-30 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C99A32]/45 bg-[#FFFCF5]/85 text-[#5B1025] backdrop-blur-xs shadow-xs transition-colors hover:bg-[#FFFFFF] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C99A32]"
        >
          {userPaused ? (
            <Play className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Pause className="h-3.5 w-3.5" />
          )}
        </button>
      )}
    </div>
  );
}
