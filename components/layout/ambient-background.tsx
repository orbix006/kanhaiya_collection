"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  CALM_MODE_CHANGE_EVENT,
  CALM_MODE_COOKIE_NAME,
  getAmbientRouteMode,
  resolveFestivalParticleVariant,
} from "@/lib/ambient-config";

interface AmbientBackgroundProps {
  initialCalmMode: boolean;
  activeFestivalName?: string | null;
}

interface FloatingPetalSpec {
  id: string;
  kind: "rose" | "marigold";
  left: string;
  sizeClass: string;
  duration: string;
  delay: string;
  driftClass: "kc-ambient-drift-a" | "kc-ambient-drift-b";
  responsiveClass: string;
  opacityClass: string;
  gentleAllowed?: boolean;
}

const FLOATING_PETALS: FloatingPetalSpec[] = [
  {
    id: "rose-1",
    kind: "rose",
    left: "6%",
    sizeClass: "w-3.5 h-3.5 sm:w-4 sm:h-4",
    duration: "21s",
    delay: "-4s",
    driftClass: "kc-ambient-drift-a",
    responsiveClass: "block",
    opacityClass: "opacity-35 sm:opacity-45",
    gentleAllowed: true,
  },
  {
    id: "marigold-1",
    kind: "marigold",
    left: "92%",
    sizeClass: "w-3.5 h-3.5 sm:w-4 sm:h-4",
    duration: "24s",
    delay: "-11s",
    driftClass: "kc-ambient-drift-b",
    responsiveClass: "block",
    opacityClass: "opacity-30 sm:opacity-40",
    gentleAllowed: true,
  },
  {
    id: "rose-2",
    kind: "rose",
    left: "21%",
    sizeClass: "w-3.5 h-3.5",
    duration: "26s",
    delay: "-16s",
    driftClass: "kc-ambient-drift-b",
    responsiveClass: "hidden md:block",
    opacityClass: "opacity-35 blur-[0.4px]",
  },
  {
    id: "marigold-2",
    kind: "marigold",
    left: "78%",
    sizeClass: "w-3.5 h-3.5",
    duration: "23s",
    delay: "-7s",
    driftClass: "kc-ambient-drift-a",
    responsiveClass: "hidden md:block",
    opacityClass: "opacity-35",
  },
  {
    id: "rose-3",
    kind: "rose",
    left: "44%",
    sizeClass: "w-3 h-3",
    duration: "29s",
    delay: "-19s",
    driftClass: "kc-ambient-drift-a",
    responsiveClass: "hidden lg:block",
    opacityClass: "opacity-25 blur-[0.6px]",
  },
];

const GOLDEN_DUST_MOTES = [
  {
    id: "dust-1",
    left: "9%",
    top: "24%",
    size: "w-1.5 h-1.5",
    duration: "14s",
    delay: "-2s",
    responsiveClass: "block",
    gentleAllowed: true,
  },
  {
    id: "dust-2",
    left: "90%",
    top: "68%",
    size: "w-1.5 h-1.5",
    duration: "16s",
    delay: "-9s",
    responsiveClass: "block",
    gentleAllowed: true,
  },
  {
    id: "dust-3",
    left: "15%",
    top: "76%",
    size: "w-2 h-2",
    duration: "18s",
    delay: "-5s",
    responsiveClass: "block",
  },
  {
    id: "dust-4",
    left: "84%",
    top: "22%",
    size: "w-1.5 h-1.5",
    duration: "15s",
    delay: "-12s",
    responsiveClass: "hidden md:block",
  },
  {
    id: "dust-5",
    left: "52%",
    top: "38%",
    size: "w-1.5 h-1.5",
    duration: "20s",
    delay: "-7s",
    responsiveClass: "hidden lg:block",
  },
  {
    id: "dust-6",
    left: "34%",
    top: "82%",
    size: "w-2 h-2",
    duration: "17s",
    delay: "-14s",
    responsiveClass: "hidden lg:block",
  },
];

function AmbientRoseSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 3C7.9 5.5 5 9.8 5.6 14.5C6.2 18.4 9.1 21 12 21C15.4 21 18.4 18 18.4 13.9C18.4 9.2 15.6 5.2 12 3Z"
        fill="#2C1810"
        fillOpacity="0.68"
      />
      <path
        d="M12 5C10.7 8.8 10.9 13.5 12 19"
        stroke="#D49B38"
        strokeOpacity="0.35"
        strokeWidth="0.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function AmbientMarigoldSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 3.5C9.5 6 7 9.6 7.5 14C8 17.8 9.8 20.2 12 20.5C14.2 20.2 16 17.8 16.5 14C17 9.6 14.5 6 12 3.5Z"
        fill="#9E2A47"
        fillOpacity="0.72"
      />
      <path
        d="M12 4.5C10.5 7.5 10.5 12 12 18.5C13.5 12 13.5 7.5 12 4.5Z"
        fill="#D49B38"
        fillOpacity="0.55"
      />
    </svg>
  );
}

function DistantPeacockSilhouette({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 140" className={className} fill="none" aria-hidden="true">
      <path
        d="M16 124C40 86 68 56 112 24"
        stroke="#9E2A47"
        strokeOpacity="0.38"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <ellipse
        cx="96"
        cy="36"
        rx="20"
        ry="12"
        transform="rotate(-35 96 36)"
        stroke="#9E2A47"
        strokeOpacity="0.32"
        strokeWidth="1"
      />
      <ellipse
        cx="96"
        cy="36"
        rx="10"
        ry="6"
        transform="rotate(-35 96 36)"
        fill="#3E2216"
        fillOpacity="0.16"
      />
      <path
        d="M48 86C58 70 74 64 88 66M38 98C46 82 60 76 74 78M62 72C72 58 84 54 96 56"
        stroke="#9E2A47"
        strokeOpacity="0.24"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DelicateLotusOutline({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 48" className={className} fill="none" aria-hidden="true">
      <path
        d="M32 6C27 16 26.5 26 32 36C37.5 26 37 16 32 6Z"
        stroke="#9E2A47"
        strokeOpacity="0.45"
        strokeWidth="1.1"
        fill="#FAF4E8"
        fillOpacity="0.35"
      />
      <path
        d="M32 36C22 33 13 26 11 16C18.5 17.5 25.5 24 32 36Z"
        stroke="#9E2A47"
        strokeOpacity="0.4"
        strokeWidth="1.1"
        fill="#D49B38"
        fillOpacity="0.2"
      />
      <path
        d="M32 36C42 33 51 26 53 16C45.5 17.5 38.5 24 32 36Z"
        stroke="#9E2A47"
        strokeOpacity="0.4"
        strokeWidth="1.1"
        fill="#D49B38"
        fillOpacity="0.2"
      />
    </svg>
  );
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
  const [tabHidden, setTabHidden] = useState<boolean>(false);

  useEffect(() => {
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
    const onVisibilityChange = () => {
      setTabHidden(document.hidden);
    };

    mq.addEventListener("change", onMotionChange);
    window.addEventListener(CALM_MODE_CHANGE_EVENT, onCalmChange);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      mq.removeEventListener("change", onMotionChange);
      window.removeEventListener(CALM_MODE_CHANGE_EVENT, onCalmChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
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

  const motionDisabled = calmMode || prefersReducedMotion || dataRestricted || tabHidden;
  const isFullExperience = routeMode === "full";
  const particleVariant = resolveFestivalParticleVariant(
    activeFestivalName ||
      (typeof document !== "undefined"
        ? document.documentElement.dataset.theme
        : null)
  );
  const preferMarigold = particleVariant === "marigold-petals";

  const activePetals = FLOATING_PETALS.filter(
    (p) => isFullExperience || p.gentleAllowed
  );
  const activeMotes = GOLDEN_DUST_MOTES.filter(
    (m) => isFullExperience || m.gentleAllowed
  );

  return (
    <div
      aria-hidden="true"
      data-testid="living-divine-background"
      data-ambient-mode={routeMode}
      className={`fixed inset-0 z-0 pointer-events-none isolate overflow-hidden select-none ${
        motionDisabled ? "kc-ambient-paused" : ""
      }`}
    >
      {/* Layer 1: Clean Ivory-White Base & Faint Temple Jaali Filigree */}
      <div className="ambient-layer-base absolute inset-0" />
      <div className="ambient-layer-jaali absolute inset-0" />

      {/* Layer 2: Champagne-Gold Ambient Glow & Subtle Maroon Accents */}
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

      {/* Layer 3: Pure-CSS Floating Devotional Petals, Golden Dust & Silhouettes (Zero JS Loops) */}
      {!calmMode && !prefersReducedMotion && !dataRestricted && (
        <div className="absolute inset-0 overflow-hidden">
          {/* Rose & Marigold Petals */}
          {activePetals.map((petal) => {
            const renderMarigold =
              preferMarigold ? true : petal.kind === "marigold";
            return (
              <span
                key={petal.id}
                style={{
                  left: petal.left,
                  top: "-8vh",
                  animationDuration: petal.duration,
                  animationDelay: petal.delay,
                }}
                className={`${petal.driftClass} ${petal.responsiveClass} ${petal.opacityClass} absolute`}
              >
                {renderMarigold ? (
                  <AmbientMarigoldSvg className={petal.sizeClass} />
                ) : (
                  <AmbientRoseSvg className={petal.sizeClass} />
                )}
              </span>
            );
          })}

          {/* Fine Golden Dust & Glowing Particles */}
          {activeMotes.map((mote) => (
            <span
              key={mote.id}
              style={{
                left: mote.left,
                top: mote.top,
                animationDuration: mote.duration,
                animationDelay: mote.delay,
              }}
              className={`kc-ambient-mote ${mote.responsiveClass} ${mote.size} absolute rounded-full bg-[#D49B38] shadow-[0_0_8px_rgba(201,154,50,0.65)]`}
            />
          ))}

          {/* Distant Low-Opacity Peacock Feather Silhouettes (Desktop only) */}
          {isFullExperience && (
            <>
              <div className="hidden lg:block kc-ambient-peacock-left absolute top-[18%] left-3 xl:left-6 w-28 h-28 opacity-[0.18]">
                <DistantPeacockSilhouette className="w-full h-full" />
              </div>
              <div className="hidden lg:block kc-ambient-peacock-right absolute bottom-[22%] right-3 xl:right-6 w-28 h-28 -scale-x-100 opacity-[0.16]">
                <DistantPeacockSilhouette className="w-full h-full" />
              </div>

              {/* Layer 4 accents: Soft lotus shapes near margins */}
              <div className="hidden md:block kc-ambient-lotus-float absolute top-[54%] left-4 w-12 h-9 opacity-30">
                <DelicateLotusOutline className="w-full h-full" />
              </div>
              <div className="hidden md:block kc-ambient-lotus-float absolute top-[32%] right-5 w-11 h-8 opacity-25">
                <DelicateLotusOutline className="w-full h-full" />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
