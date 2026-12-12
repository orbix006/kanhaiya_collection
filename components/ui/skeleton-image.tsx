"use client";

import React, { useState } from "react";
import Image, { type ImageProps } from "next/image";

interface SkeletonImageProps extends Omit<ImageProps, "onLoad" | "onError"> {
  wrapperClassName?: string;
  skeletonClassName?: string;
  fallback?: React.ReactNode;
  onImageLoad?: () => void;
}

/**
 * Next.js Image wrapper that displays an underlying shimmer skeleton until decoded,
 * preventing blank flashes and cumulative layout shifts on slow connections.
 */
export function SkeletonImage({
  src,
  alt,
  className = "",
  wrapperClassName = "",
  skeletonClassName = "",
  fallback,
  onImageLoad,
  ...props
}: SkeletonImageProps) {
  const srcKey = typeof src === "string" ? src : JSON.stringify(src);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const isLoaded = loadedKey === srcKey;
  const hasError = errorKey === srcKey;

  if (hasError && fallback) {
    return <>{fallback}</>;
  }

  const baseWrapperClass = props.fill ? "absolute inset-0" : "relative w-full h-full";

  return (
    <div className={`${baseWrapperClass} ${wrapperClassName}`}>
      {!isLoaded && !hasError && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 skeleton-shimmer pointer-events-none ${skeletonClassName}`}
        />
      )}
      <Image
        src={src}
        alt={alt}
        className={`${className} transition-opacity duration-300 ${
          isLoaded ? "opacity-100" : "opacity-0"
        }`}
        onLoad={() => {
          setLoadedKey(srcKey);
          onImageLoad?.();
        }}
        onError={() => {
          setErrorKey(srcKey);
        }}
        {...props}
      />
    </div>
  );
}
