"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import {
  CALM_MODE_CHANGE_EVENT,
  CALM_MODE_COOKIE_NAME,
  getAmbientRouteMode,
  resolveFestivalParticleVariant,
} from "@/lib/ambient-config";

const AmbientParticlesCanvas = dynamic(
  () => import("@/components/layout/ambient-particles-canvas"),
  { ssr: false }
);

interface AmbientBackgroundProps {
  initialCalmMode: boolean;
  activeFestivalName?: string | null;
}

function readCalmCookie(): boolean {
  if (typeof document === "undefined") return false;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${CALM_MODE_COOKIE_NAME}=([^;]*)`)
  );
  return match ? decodeURIComponent(match[1]) === "1" : false;
}

function readDataSaverRestriction(): boolean {
  if (typeof navigator === "undefined") return false;
  const conn = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === "2g" || conn.effectiveType === "slow-2g";
}

export function AmbientBackground({
  initialCalmMode,
  activeFestivalName,
}: AmbientBackgroundProps) {
  const pathname = usePathname();
  const routeMode = getAmbientRouteMode(pathname);
  const [calmMode, setCalmMode] = useState<boolean>(initialCalmMode);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);
  const [dataRestricted, setDataRestricted] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    setCalmMode(readCalmCookie() || initialCalmMode);
    setDataRestricted(readDataSaverRestriction());

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);

    const onMotionChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    const onCalmChange = (e: Event) => {
      const detail = (e as CustomEvent<{ calm?: boolean }>).detail;
      if (typeof detail?.calm === "boolean") {
        setCalmMode(detail.calm);
      } else {
        setCalmMode(readCalmCookie());
      }
    };

    mq.addEventListener("change", onMotionChange);
    window.addEventListener(CALM_MODE_CHANGE_EVENT, onCalmChange);

    return () => {
      mq.removeEventListener("change", onMotionChange);
      window.removeEventListener(CALM_MODE_CHANGE_EVENT, onCalmChange);
    };
  }, [initialCalmMode]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.ambient = routeMode === "off" ? "off" : "on";
    return () => {
      delete document.documentElement.dataset.ambient;
    };
  }, [routeMode]);

  if (routeMode === "off") {
    return null;
  }

  const motionDisabled = calmMode || prefersReducedMotion || dataRestricted;
  const showParticles = mounted && routeMode === "full" && !motionDisabled;
  const particleVariant = resolveFestivalParticleVariant(
    activeFestivalName ||
      (typeof document !== "undefined"
        ? document.documentElement.dataset.theme
        : null)
  );

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none isolate overflow-hidden select-none"
    >
      {/* Layer 1: Static token gradient wash + subtle tiled jaali line pattern */}
      <div className="ambient-layer-base absolute inset-0" />
      <div className="ambient-layer-jaali absolute inset-0" />

      {/* Layer 2: Soft slow-moving radial glows (CSS transform/opacity only) */}
      <div
        className={`ambient-glow-gold absolute -top-[18%] -left-[12%] h-[64vh] w-[64vw] rounded-full ${
          motionDisabled ? "" : "ambient-drift-a"
        }`}
      />
      <div
        className={`ambient-glow-saffron absolute top-[28%] -right-[14%] h-[62vh] w-[58vw] rounded-full ${
          motionDisabled ? "" : "ambient-drift-b"
        }`}
      />
      <div
        className={`ambient-glow-accent absolute -bottom-[20%] left-[18%] h-[60vh] w-[64vw] rounded-full ${
          motionDisabled ? "" : "ambient-drift-c"
        }`}
      />

      {/* Layer 3: Lightweight canvas particles (homepage & categories only) */}
      {showParticles ? (
        <AmbientParticlesCanvas variant={particleVariant} />
      ) : null}
    </div>
  );
}
