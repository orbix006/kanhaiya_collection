"use client";

import { useEffect, useState } from "react";

/**
 * Delays showing a skeleton briefly on fast client fetches (< delayMs) to prevent flashing,
 * while hiding immediately when loading finishes.
 */
export function useDelayedLoading(isLoading: boolean, delayMs = 120): boolean {
  const [showSkeleton, setShowSkeleton] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setShowSkeleton(isLoading),
      isLoading ? delayMs : 0
    );

    return () => window.clearTimeout(timer);
  }, [isLoading, delayMs]);

  return isLoading && showSkeleton;
}
