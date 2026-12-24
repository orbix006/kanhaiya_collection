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

function MorpankhEyeSvg() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="morpankh-eye pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] opacity-0 -translate-x-2 rotate-12 group-hover/morpankh:opacity-90 group-hover/morpankh:translate-x-0 group-hover/morpankh:rotate-0 transition-all duration-300 ease-out shrink-0"
      fill="none"
    >
      <ellipse
        cx="12"
        cy="12"
        rx="7.5"
        ry="9.5"
        transform="rotate(18 12 12)"
        fill="#D49B38"
        fillOpacity="0.32"
        stroke="#D49B38"
        strokeOpacity="0.7"
        strokeWidth="0.9"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="4.8"
        ry="6.5"
        transform="rotate(18 12 12)"
        fill="#16796F"
        fillOpacity="0.82"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="2.6"
        ry="3.6"
        transform="rotate(18 12 12)"
        fill="#123456"
      />
      <circle cx="11.2" cy="10.8" r="0.85" fill="#FAF4E8" fillOpacity="0.92" />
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
        }, 620);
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
      className={`group/morpankh relative overflow-hidden inline-flex items-center justify-center transition-all duration-200 ${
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
                  "--spark-x": "-16px",
                  "--spark-y": "-18px",
                } as React.CSSProperties
              }
              className="morpankh-spark pointer-events-none absolute z-0 h-2 w-2 rounded-full bg-[#D49B38]"
            />
            <span
              aria-hidden="true"
              style={
                {
                  left: burst.x,
                  top: burst.y,
                  "--spark-x": "18px",
                  "--spark-y": "-14px",
                } as React.CSSProperties
              }
              className="morpankh-spark pointer-events-none absolute z-0 h-2 w-2 rounded-full bg-[#16796F]"
            />
            <span
              aria-hidden="true"
              style={
                {
                  left: burst.x,
                  top: burst.y,
                  "--spark-x": "8px",
                  "--spark-y": "16px",
                } as React.CSSProperties
              }
              className="morpankh-spark pointer-events-none absolute z-0 h-1.5 w-1.5 rounded-full bg-[#FAF4E8]"
            />
          </React.Fragment>
        ))}

      {/* Label & Icon Content */}
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5 min-w-0">
        {children}
      </span>

      {/* Subtle Floating Peacock Feather Eye Accent */}
      {!disabled && showFeatherEye && <MorpankhEyeSvg />}
    </button>
  );
}
