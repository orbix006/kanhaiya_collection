"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MapPin, MessageCircle, X } from "lucide-react";
import { CONTACT_CONFIG } from "@/lib/constants";

const DISMISS_STORAGE_KEY = "kanhaiya_outside_wb_banner_dismissed";

export function OutsideWbBanner() {
  const pathname = usePathname();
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

  if (isDismissed || pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Outside West Bengal Ordering Notice"
      className="relative z-30 w-full bg-[#2C1810] border-b border-[#D49B38]/35 text-[#F6C463] font-sans print:hidden"
    >
      <div className="relative mx-auto max-w-7xl px-10 sm:px-12 py-2.5">
        <div className="flex flex-col items-center justify-center text-center mx-auto sm:flex-row sm:flex-wrap lg:flex-nowrap sm:items-center sm:justify-center gap-2 sm:gap-3">
          <p className="text-xs sm:text-[13px] leading-relaxed sm:leading-snug text-[#FAF4E8] break-words">
            <span className="font-serif italic text-[#F6C463] mr-2 text-xs sm:text-sm">
              Radhe Radhe
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#D49B38]/20 border border-[#D49B38]/45 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F6C463] mr-1.5 align-middle">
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
            className="inline-flex items-center justify-center gap-1.5 shrink-0 rounded-full bg-[#F6C463] hover:bg-[#D49B38] text-[#2C1810] px-3.5 py-1.5 text-xs font-bold shadow-2xs transition-colors whitespace-nowrap"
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
          className="absolute top-2.5 right-2.5 sm:top-1/2 sm:-translate-y-1/2 sm:right-4 p-1.5 rounded-lg text-[#F6C463]/80 hover:text-[#FAF4E8] hover:bg-[#D49B38]/20 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
