"use client";

export type OfferAnalyticsEventName =
  | "coupon_applied"
  | "bundle_added"
  | "free_delivery_reached";

export interface OfferAnalyticsPayload {
  code?: string;
  discount?: number;
  bundleId?: string;
  bundleName?: string;
  selectedSize?: string;
  threshold?: number;
  subtotal?: number;
  source?: string;
}

const SESSION_FLAG_PREFIX = "kc_evt_";

/**
 * Emits non-blocking analytics events for core offer milestones
 * (`coupon_applied`, `bundle_added`, `free_delivery_reached`).
 */
export function trackOfferEvent(
  event: OfferAnalyticsEventName,
  properties: OfferAnalyticsPayload = {},
  options?: { oncePerKey?: string }
): void {
  if (typeof window === "undefined") return;

  try {
    if (options?.oncePerKey) {
      const flagKey = `${SESSION_FLAG_PREFIX}${event}:${options.oncePerKey}`;
      if (window.sessionStorage.getItem(flagKey) === "1") {
        return;
      }
      window.sessionStorage.setItem(flagKey, "1");
    }

    const body = JSON.stringify({
      event,
      properties,
      path: window.location.pathname,
      timestamp: new Date().toISOString(),
    });

    window.dispatchEvent(
      new CustomEvent("kanhaiya:analytics", {
        detail: { event, properties },
      })
    );

    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/analytics/event", blob);
    } else {
      fetch("/api/analytics/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Analytics must never interrupt checkout or shopping flow
  }
}
