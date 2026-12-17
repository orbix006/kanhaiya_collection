"use client";

import { useEffect, useRef } from "react";
import type { AmbientParticleVariant } from "@/lib/ambient-config";

interface AmbientParticlesCanvasProps {
  variant: AmbientParticleVariant;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  rotation: number;
  rotSpeed: number;
}

export default function AmbientParticlesCanvas({
  variant,
}: AmbientParticlesCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Low-end device check (<= 4 cores or <= 4 GB memory -> skip Layer 3)
    const nav = navigator as Navigator & { deviceMemory?: number };
    const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 8;
    const mem = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 8;
    if (cores <= 4 || mem <= 4) {
      return;
    }

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let idleId = 0;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let paused = document.hidden;
    let lastFrameMs = 0;
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];

    const computedPrimary =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--primary")
        .trim() || "#722F37";
    const computedAccent =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--accent")
        .trim() || "#E5DDD0";

    const createParticles = (w: number, h: number): Particle[] => {
      const count = w < 768 ? 14 : 28;
      const isFalling = variant === "marigold-petals";
      return Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * (isFalling ? 0.28 : 0.14),
        vy: isFalling
          ? 0.25 + Math.random() * 0.35
          : -(0.16 + Math.random() * (variant === "diwali-embers" ? 0.36 : 0.24)),
        size: isFalling
          ? 3.2 + Math.random() * 2.6
          : variant === "diwali-embers"
            ? 1.5 + Math.random() * 1.9
            : 1.4 + Math.random() * 2.2,
        alpha: 0.2 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.02,
      }));
    };

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = createParticles(width, height);
    };

    const drawFrame = (now: number) => {
      if (stopped || paused) return;
      rafId = window.requestAnimationFrame(drawFrame);

      // Cap at 30 fps (~33.3ms)
      if (now - lastFrameMs < 33) return;
      lastFrameMs = now;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += 0.022;
        p.x += p.vx + Math.sin(p.phase) * 0.18;
        p.y += p.vy;
        p.rotation += p.rotSpeed;

        if (p.vy < 0 && p.y < -12) {
          p.y = height + 10;
          p.x = Math.random() * width;
        } else if (p.vy > 0 && p.y > height + 12) {
          p.y = -10;
          p.x = Math.random() * width;
        }
        if (p.x < -16) p.x = width + 14;
        if (p.x > width + 16) p.x = -14;

        ctx.save();
        if (variant === "marigold-petals") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = i % 2 === 0 ? "#D97706" : "#F59E0B";
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const twinkle =
            variant === "diwali-embers"
              ? 0.72 + Math.sin(p.phase * 2.4) * 0.28
              : 0.85 + Math.sin(p.phase) * 0.15;
          ctx.globalAlpha = p.alpha * twinkle;
          ctx.fillStyle =
            variant === "diwali-embers"
              ? i % 3 === 0
                ? "#F59E0B"
                : "#EA580C"
              : i % 4 === 0
                ? computedAccent
                : computedPrimary;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    const startLoop = () => {
      if (stopped) return;
      syncSize();
      if (!paused) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const scheduleIdleStart = () => {
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(startLoop, { timeout: 1500 });
      } else {
        fallbackTimer = setTimeout(startLoop, 280);
      }
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (paused && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!paused && !stopped && !rafId && width > 0) {
        lastFrameMs = 0;
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!stopped) syncSize();
      }, 200);
    };

    if (document.readyState === "complete") {
      scheduleIdleStart();
    } else {
      window.addEventListener("load", scheduleIdleStart, { once: true });
    }

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      stopped = true;
      window.removeEventListener("load", scheduleIdleStart);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (idleId && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (resizeTimer) clearTimeout(resizeTimer);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
}
