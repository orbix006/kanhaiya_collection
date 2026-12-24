"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { CONTACT_CONFIG } from "@/lib/constants";
import { useI18n } from "@/lib/i18n/client";

export function WhatsAppStickyButton() {
  const { t } = useI18n();
  const [showTooltip, setShowTooltip] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const isPdpRoute =
    pathname?.startsWith("/shop/product/") ||
    pathname?.startsWith("/product/") ||
    pathname?.startsWith("/products/");
  const isCheckoutRoute = pathname?.startsWith("/checkout");

  useEffect(() => {
    if (typeof document !== "undefined" && document.body.dataset.mobileDrawerOpen === "true") {
      setDrawerOpen(true);
    }

    const onDrawerToggle = (e: Event) => {
      const custom = e as CustomEvent<{ open?: boolean }>;
      setDrawerOpen(Boolean(custom.detail?.open));
    };

    window.addEventListener("mobile-drawer:toggle", onDrawerToggle);
    return () => {
      window.removeEventListener("mobile-drawer:toggle", onDrawerToggle);
    };
  }, []);

  if (drawerOpen || isCheckoutRoute) return null;

  return (
    <aside
      aria-label="WhatsApp Support Assistance"
      className={`fixed right-4 sm:right-6 z-40 flex items-center gap-2 print:hidden ${
        isPdpRoute ? "bottom-22 lg:bottom-6" : "bottom-4 sm:bottom-6"
      }`}
    >
      {/* Floating Prompt Pill (dismissible) */}
      {showTooltip && (
        <div className="hidden sm:flex items-center gap-2 bg-[#FAF4E8]/95 backdrop-blur-md text-[#2C1810] font-sans text-xs font-medium px-3.5 py-2 rounded-xl shadow-[0_12px_32px_rgba(44,24,16,0.12)] border border-[#2C1810]/12 animate-in fade-in slide-in-from-right-3 duration-300">
          <span>{t("common.needHelpChat")}</span>
          <button
            type="button"
            onClick={() => setShowTooltip(false)}
            aria-label="Dismiss chat prompt"
            className="text-[#2C1810]/60 hover:text-[#2C1810] p-0.5 rounded-full hover:bg-[#2C1810]/10 transition-colors cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Floating Circular WhatsApp Button */}
      <a
        href={CONTACT_CONFIG.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="group relative flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_4px_20px_rgba(37,211,102,0.4)] hover:shadow-[0_6px_25px_rgba(37,211,102,0.6)] hover:scale-105 active:scale-95 transition-all duration-200"
      >
        <span className="sr-only">Open WhatsApp chat</span>
        <MessageCircle className="h-6 w-6 sm:h-7 sm:w-7 fill-white stroke-[#25D366] transition-transform duration-200 group-hover:scale-110" />

        {/* Online Indicator Pulse */}
        <span className="absolute top-1 right-1 flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-300" />
        </span>
      </a>
    </aside>
  );
}
