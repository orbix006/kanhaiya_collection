"use client";

import React, { useEffect, useState } from "react";
import { MapPin, MessageCircle, X } from "lucide-react";
import { CONTACT_CONFIG } from "@/lib/constants";

const DISMISS_STORAGE_KEY = "kanhaiya_outside_wb_banner_dismissed";

export function OutsideWbBanner() {
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    try {
      if (typeof window !== "undefined" && window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === "true") {
        setIsDismissed(true);
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts
    }
  }, []);

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(DISMISS_STORAGE_KEY, "true");
      }
    } catch {
      // Ignore storage access errors
    }
  };

  if (isDismissed) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Outside West Bengal Ordering Notice"
      className="relative z-50 w-full bg-[#326080] border-b border-[#B5D2E6]/40 text-[#FFF1E7] font-sans print:hidden"
    >
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-2 sm:py-2.5">
        <div className="flex items-start sm:items-center justify-between gap-2 sm:gap-4">
          <div className="flex flex-1 min-w-0 flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap sm:items-center sm:justify-center gap-2 sm:gap-x-3 sm:gap-y-1.5 text-left sm:text-center">
            <p className="text-xs sm:text-[13px] leading-relaxed sm:leading-snug text-[#FFF1E7] break-words">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#B5D2E6]/20 border border-[#B5D2E6]/45 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FFF1E7] mr-1.5 align-middle">
                <MapPin className="h-3 w-3 shrink-0" />
                <span>Outside West Bengal</span>
              </span>
              <span>
                Direct website ordering outside West Bengal is coming soon. Please select the
                products you would like and message us on WhatsApp to place your order.
              </span>
            </p>

            <a
              href={CONTACT_CONFIG.outsideWbWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 self-start sm:self-center shrink-0 rounded-full bg-[#FFF1E7] hover:bg-[#B5D2E6] text-[#326080] px-3.5 py-1.5 text-xs font-bold shadow-2xs transition-colors whitespace-nowrap"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Order on WhatsApp</span>
            </a>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss ordering notice"
            title="Dismiss"
            className="shrink-0 p-1.5 rounded-lg text-[#B5D2E6] hover:text-[#FFF1E7] hover:bg-[#FFF1E7]/15 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
