"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";

export function FooterBackgroundVideo() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [isDesktopViewport, setIsDesktopViewport] = useState(true);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [isInViewport, setIsInViewport] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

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

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const preloadObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoadVideo(true);
          preloadObserver.disconnect();
        }
      },
      { rootMargin: "400px 0px" }
    );

    const playObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsInViewport(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );

    preloadObserver.observe(el);
    playObserver.observe(el);

    return () => {
      preloadObserver.disconnect();
      playObserver.disconnect();
    };
  }, []);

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

  const posterSrc = isDesktopViewport
    ? "/videos/braj-journey-poster.jpg"
    : "/videos/braj-journey-mobile-poster.jpg";
  const mp4Src = isDesktopViewport
    ? "/videos/braj-journey-desktop.mp4"
    : "/videos/braj-journey-mobile.mp4";
  const webmSrc = isDesktopViewport
    ? "/videos/braj-journey-desktop.webm"
    : "/videos/braj-journey-mobile.webm";

  return (
    <>
      <div
        ref={containerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <Image
          src={posterSrc}
          alt=""
          fill
          sizes="100vw"
          quality={85}
          loading="lazy"
          className="object-cover object-center"
        />

        {shouldLoadVideo && !videoFailed && !reducedMotion && (
          <video
            key={mp4Src}
            ref={videoRef}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            poster={posterSrc}
            onCanPlay={() => setVideoReady(true)}
            onPlaying={() => setVideoReady(true)}
            onError={() => setVideoFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700 ${
              videoReady && !userPaused ? "opacity-100" : "opacity-0"
            }`}
          >
            <source src={webmSrc} type="video/webm" />
            <source src={mp4Src} type="video/mp4" />
          </video>
        )}
      </div>

      {/* Marina Palette Translucent Contrast Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#172A40]/80 via-[#172A40]/75 to-[#172A40]/90"
      />

      {/* Subtle Pause / Play Toggle (positioned cleanly above floating WhatsApp button) */}
      {!reducedMotion && !videoFailed && (
        <button
          type="button"
          onClick={() => setUserPaused((prev) => !prev)}
          aria-label={userPaused ? "Play footer background video" : "Pause footer background video"}
          title={userPaused ? "Play background video" : "Pause background video"}
          className="absolute bottom-20 sm:bottom-24 right-4 sm:right-6 z-20 inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E5DDD0]/45 bg-[#172A40]/65 px-3 text-[11px] font-medium text-[#F8F5EF] backdrop-blur-sm hover:bg-[#172A40] hover:border-[#F8F5EF]/70 transition-colors cursor-pointer print:hidden"
        >
          {userPaused ? (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              <span className="hidden sm:inline">Play</span>
            </>
          ) : (
            <>
              <Pause className="h-3.5 w-3.5 fill-current" />
              <span className="hidden sm:inline">Pause</span>
            </>
          )}
        </button>
      )}
    </>
  );
}
