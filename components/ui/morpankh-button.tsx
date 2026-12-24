"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export type MorpankhButtonVariant = "add-to-cart" | "buy-now";

interface BurstInstance {
  id: number;
  x: number;
  y: number;
}

export interface MorpankhButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: MorpankhButtonVariant;
  showFeatherEye?: boolean;
}

export function MorpankhPlumeSvg({
  className = "morpankh-eye pointer-events-none absolute right-2 top-1/2 w-7 h-7 sm:w-8 sm:h-8 shrink-0",
}: {
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={className}
      fill="none"
    >
      <defs>
        <linearGradient id="kc-morpankh-shaft" x1="10" y1="54" x2="48" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4E3418" />
          <stop offset="100%" stopColor="#9C7A3C" />
        </linearGradient>
        <radialGradient id="kc-morpankh-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E5B654" stopOpacity="0.92" />
          <stop offset="72%" stopColor="#D49B38" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#0B6E68" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Fanning barbules left & right */}
      <g strokeLinecap="round">
        <path
          d="M28 36C18 33 11 26 8 18M30 33C20 27 14 20 12 12M33 30C25 22 20 15 19 8M37 28C31 19 28 12 29 5"
          stroke="#0B6E68"
          strokeOpacity="0.72"
          strokeWidth="1.2"
        />
        <path
          d="M32 40C35 50 42 56 50 58M35 37C41 47 48 52 56 52M38 34C46 41 53 45 60 43M40 30C49 34 55 36 61 32"
          stroke="#1F9D8B"
          strokeOpacity="0.75"
          strokeWidth="1.2"
        />
        {/* Antique gold barbule tips */}
        <path
          d="M11 22L8 17M15 16L12 11M21 12L19 7M46 55L51 58M52 51L57 52M56 44L60 43"
          stroke="#D49B38"
          strokeOpacity="0.82"
          strokeWidth="1.15"
        />
      </g>

      {/* Central tapered quill/rachis shaft */}
      <path
        d="M10 54C20 44 31 33 44 20"
        stroke="url(#kc-morpankh-shaft)"
        strokeWidth="1.9"
        strokeLinecap="round"
      />

      {/* Concentric ocellus ("eye") */}
      <ellipse cx="40" cy="24" rx="15" ry="18" transform="rotate(38 40 24)" fill="url(#kc-morpankh-halo)" />
      <ellipse cx="40" cy="24" rx="11.5" ry="14" transform="rotate(38 40 24)" fill="#E5B654" fillOpacity="0.88" />
      <ellipse cx="40" cy="24" rx="9" ry="11.2" transform="rotate(38 40 24)" fill="#8B5A2B" fillOpacity="0.88" />
      <ellipse cx="40" cy="24" rx="7" ry="9" transform="rotate(38 40 24)" fill="#0F7A6F" />
      <ellipse cx="40.4" cy="23.6" rx="4.6" ry="6" transform="rotate(38 40.4 23.6)" fill="#145DA0" />
      <ellipse cx="40.8" cy="23.2" rx="2.6" ry="3.4" transform="rotate(38 40.8 23.2)" fill="#0C2D57" />
      {/* Glossy specular highlight */}
      <circle cx="38.2" cy="21" r="1.4" fill="#FFFFFF" fillOpacity="0.82" />
    </svg>
  );
}

const VARIANT_CLASSES: Record<MorpankhButtonVariant, string> = {
  "add-to-cart":
    "bg-[#2C1810] text-[#FAF4E8] border border-[#D49B38]/40 hover:bg-gradient-to-r hover:from-[#18312E] hover:via-[#22251F] hover:to-[#2C1810] hover:shadow-[0_6px_20px_rgba(14,90,90,0.22),0_0_0_1px_rgba(212,155,56,0.55)]",
  "buy-now":
    "bg-[#0B1B34] text-[#FAF4E8] border border-[#D49B38]/75 hover:bg-gradient-to-r hover:from-[#0E2744] hover:via-[#123456] hover:to-[#0B1B34] hover:shadow-[0_6px_22px_rgba(14,90,90,0.28),0_0_0_1px_rgba(212,155,56,0.75)]",
};

export function MorpankhButton({
  variant = "add-to-cart",
  showFeatherEye = true,
  disabled = false,
  className = "",
  onClick,
  children,
  type = "button",
  ...rest
}: MorpankhButtonProps) {
  const [bursts, setBursts] = useState<BurstInstance[]>([]);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t));
    };
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!disabled) {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
        const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
        const id = Date.now() + Math.random();
        setBursts((prev) => [...prev.slice(-2), { id, x, y }]);
        const timer = setTimeout(() => {
          setBursts((prev) => prev.filter((b) => b.id !== id));
        }, 980);
        timersRef.current.push(timer);
      }
      onClick?.(e);
    },
    [disabled, onClick]
  );

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={`group/morpankh relative overflow-hidden inline-flex items-center justify-center transition-all duration-300 ${
        disabled
          ? "opacity-50 cursor-not-allowed pointer-events-none"
          : `${VARIANT_CLASSES[variant]} cursor-pointer active:scale-[0.97]`
      } ${className}`}
      {...rest}
    >
      {/* Iridescent Shimmer Sweep Layer */}
      {!disabled && (
        <span
          aria-hidden="true"
          className="morpankh-shimmer pointer-events-none absolute inset-0 z-0"
        />
      )}

      {/* Click Ripple & Peacock/Gold Sparks */}
      {!disabled &&
        bursts.map((burst) => (
          <React.Fragment key={burst.id}>
            <span
              aria-hidden="true"
              style={{ left: burst.x, top: burst.y }}
              className="morpankh-ripple pointer-events-none absolute z-0 h-20 w-20 rounded-full"
            />
            <span
              aria-hidden="true"
              style={
                {
                  left: burst.x,
                  top: burst.y,
                  "--spark-x": "-18px",
                  "--spark-y": "-20px",
                } as React.CSSProperties
              }
              className="morpankh-spark pointer-events-none absolute z-0 h-2 w-2 rounded-full bg-[#E5B654]"
            />
            <span
              aria-hidden="true"
              style={
                {
                  left: burst.x,
                  top: burst.y,
                  "--spark-x": "20px",
                  "--spark-y": "-16px",
                } as React.CSSProperties
              }
              className="morpankh-spark pointer-events-none absolute z-0 h-2 w-2 rounded-full bg-[#1F9D8B]"
            />
            <span
              aria-hidden="true"
              style={
                {
                  left: burst.x,
                  top: burst.y,
                  "--spark-x": "10px",
                  "--spark-y": "18px",
                } as React.CSSProperties
              }
              className="morpankh-spark pointer-events-none absolute z-0 h-1.5 w-1.5 rounded-full bg-[#145DA0]"
            />
          </React.Fragment>
        ))}

      {/* Label & Icon Content */}
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5 min-w-0">
        {children}
      </span>

      {/* Realistic Morpankh Plume Accent */}
      {!disabled && showFeatherEye && <MorpankhPlumeSvg />}
    </button>
  );
}
