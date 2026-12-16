"use client";

import React, { useState } from "react";
import Image from "next/image";

interface BrandLogoImageProps {
  size?: number;
  priority?: boolean;
  fit?: "contain" | "cover";
  className?: string;
}

/**
 * Circular brand logo loaded directly from /public/logo.png with an inline
 * monogram fallback so broken image icons never render in navigation bars.
 */
export function BrandLogoImage({
  size = 40,
  priority = false,
  fit = "contain",
  className = "",
}: BrandLogoImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <span
        role="img"
        aria-label="Kanhaiya Collection Logo"
        className={`flex w-full h-full items-center justify-center rounded-full bg-[#FFF8EC] font-serif text-xs font-bold tracking-tight text-[#800020] ${className}`}
      >
        KC
      </span>
    );
  }

  const fitClass = fit === "cover" ? "object-cover" : "object-contain";

  return (
    <Image
      src="/logo.png"
      alt="Kanhaiya Collection Logo"
      width={size}
      height={size}
      sizes={`${size}px`}
      priority={priority}
      unoptimized
      onError={() => setHasError(true)}
      className={`w-full h-full ${fitClass} rounded-full ${className}`}
    />
  );
}
