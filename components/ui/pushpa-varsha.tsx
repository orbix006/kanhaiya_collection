"use client";

import React from "react";
import { usePathname } from "next/navigation";

interface PushpaPetalSpec {
  id: string;
  left: string;
  size: number;
  duration: number;
  delay: number;
  driftPx: number;
  spinDeg: number;
  opacity: number;
  color: string;
  mobileVisible: boolean;
  shape: "marigold" | "rose";
}

const PUSHPA_COLORS = [
  "#D49B38", // Marigold Gold
  "#F6C463", // Warm Amber
  "#B86A77", // Muted Rose
  "#9E2A47", // Kumkum
  "#C8B08A", // Soft Cream-Gold
] as const;

// 76 delicate petals (38 on mobile, 76 on sm+ desktop), 7px–15px,
// evenly distributed 1%–99% with negative delays for instant full-screen coverage.
const PUSHPA_PETALS: PushpaPetalSpec[] = Array.from({ length: 76 }, (_, i) => {
  const driftDirection = i % 2 === 0 ? 1 : -1;
  return {
    id: `pushpa-${i + 1}`,
    left: `${Math.round(1 + (i * 98) / 75)}%`,
    size: 7 + ((i * 3) % 9), // 7px – 15px
    duration: 13 + ((i * 5) % 12), // 13s – 24s
    delay: -(1 + ((i * 7) % 22)), // -1s to -22s
    driftPx: driftDirection * (18 + ((i * 11) % 34)), // -52px to +52px
    spinDeg: driftDirection * (220 + ((i * 45) % 180)),
    opacity: Number((0.5 + ((i * 7) % 36) / 100).toFixed(2)), // 0.50 – 0.85
    color: PUSHPA_COLORS[i % PUSHPA_COLORS.length],
    mobileVisible: i % 2 === 0, // 38 on mobile, 76 on sm+
    shape: i % 2 === 0 ? "marigold" : "rose",
  };
});

function CornerMandalaSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="100" cy="100" r="88" stroke="#D49B38" strokeWidth="1" strokeDasharray="4 4" />
      <circle cx="100" cy="100" r="64" stroke="#9E2A47" strokeWidth="0.9" />
      <circle cx="100" cy="100" r="36" stroke="#D49B38" strokeWidth="0.9" />
      <path
        d="M100 12C110 42 110 66 100 100C90 66 90 42 100 12ZM100 188C110 158 110 134 100 100C90 134 90 158 100 188ZM12 100C42 90 66 90 100 100C66 110 42 110 12 100ZM188 100C158 90 134 90 100 100C134 110 158 110 188 100Z"
        stroke="#D49B38"
        strokeWidth="0.9"
      />
      <path
        d="M38 38C64 54 80 70 100 100C70 80 54 64 38 38ZM162 162C136 146 120 130 100 100C130 120 146 136 162 162ZM162 38C146 64 130 80 100 100C120 70 136 54 162 38ZM38 162C54 136 70 120 100 100C80 130 64 146 38 162Z"
        stroke="#9E2A47"
        strokeWidth="0.8"
      />
    </svg>
  );
}

export function PushpaVarsha() {
  const pathname = usePathname();

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 w-screen h-screen overflow-hidden pointer-events-none select-none z-0"
    >
      {/* Subtle Faint Mandala / Lotus Corner Watermarks */}
      <CornerMandalaSvg className="absolute -top-20 -left-20 w-72 h-72 sm:w-96 sm:h-96 opacity-[0.05]" />
      <CornerMandalaSvg className="absolute -bottom-24 -right-24 w-80 h-80 sm:w-[26rem] sm:h-[26rem] opacity-[0.045]" />

      {/* Delicate Drifting Petals */}
      {PUSHPA_PETALS.map((petal) => (
        <span
          key={petal.id}
          style={
            {
              left: petal.left,
              top: 0,
              "--petal-opacity": String(petal.opacity),
              "--petal-drift": `${petal.driftPx}px`,
              "--petal-spin": `${petal.spinDeg}deg`,
              animation: `pushpa-fall ${petal.duration}s linear ${petal.delay}s infinite`,
              willChange: "transform",
            } as React.CSSProperties
          }
          className={`pushpa-petal absolute ${
            petal.mobileVisible ? "block" : "hidden sm:block"
          }`}
        >
          {petal.shape === "marigold" ? (
            <svg
              viewBox="0 0 24 24"
              width={petal.size}
              height={petal.size}
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 3.5C9.5 6 7 9.6 7.5 14C8 17.8 9.8 20.2 12 20.5C14.2 20.2 16 17.8 16.5 14C17 9.6 14.5 6 12 3.5Z"
                fill={petal.color}
              />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              width={petal.size}
              height={petal.size}
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 3C7.9 5.5 5 9.8 5.6 14.5C6.2 18.4 9.1 21 12 21C15.4 21 18.4 18 18.4 13.9C18.4 9.2 15.6 5.2 12 3Z"
                fill={petal.color}
              />
            </svg>
          )}
        </span>
      ))}
    </div>
  );
}
