"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { MapPin, Phone, MessageCircle, X, ArrowUpRight, Sparkles } from "lucide-react";
import { CONTACT_CONFIG } from "@/lib/constants";
import { InstagramIcon } from "@/components/ui/social-icons";
import { useLocation } from "@/components/layout/location-context";
import { useCart } from "@/components/cart/cart-context";

const BLOCKED_PATH_PREFIXES = [
  "/checkout",
  "/cart",
  "/account",
  "/my-account",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
];

export function WelcomeConnectModal() {
  const pathname = usePathname();
  const { isModalOpen: isLocationModalOpen } = useLocation();
  const { isDrawerOpen: isCartDrawerOpen } = useCart();

  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  const hasTriggeredThisLoadRef = useRef(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const isExcludedRoute = BLOCKED_PATH_PREFIXES.some((prefix) =>
    pathname?.startsWith(prefix)
  );

  const handleClose = useCallback(() => {
    setIsVisible(false);
    setTimeout(() => {
      setIsOpen(false);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === "function") {
        previousFocusRef.current.focus();
      }
    }, 240);
  }, []);

  // Trigger once on fresh entry or full browser refresh (after initial cinematic intro & paint settle)
  useEffect(() => {
    if (hasTriggeredThisLoadRef.current || isExcludedRoute) return;
    if (isLocationModalOpen || isCartDrawerOpen) return;

    let timer: number | null = null;
    const scheduleOpen = (delayMs: number) => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (hasTriggeredThisLoadRef.current) return;
        hasTriggeredThisLoadRef.current = true;
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setIsOpen(true);
        window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      }, delayMs);
    };

    const handleIntroComplete = () => {
      scheduleOpen(500);
    };

    if (typeof window !== "undefined" && (window as any).__kcIntroActive) {
      window.addEventListener("kc-intro-complete", handleIntroComplete, { once: true });
    } else {
      scheduleOpen(700);
    }

    return () => {
      if (timer !== null) window.clearTimeout(timer);
      if (typeof window !== "undefined") {
        window.removeEventListener("kc-intro-complete", handleIntroComplete);
      }
    };
  }, [isExcludedRoute, isLocationModalOpen, isCartDrawerOpen]);

  // Dismiss cleanly if user navigates into checkout/cart or opens cart drawer
  useEffect(() => {
    if (isOpen && (isExcludedRoute || isCartDrawerOpen || isLocationModalOpen)) {
      handleClose();
    }
  }, [isOpen, isExcludedRoute, isCartDrawerOpen, isLocationModalOpen, handleClose]);

  // Focus close button & handle Escape key + body scroll lock while open
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, handleClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const connectChannels = [
    {
      id: "instagram",
      title: "Instagram",
      detail: CONTACT_CONFIG.instagramHandle,
      cta: "Follow Us",
      href: CONTACT_CONFIG.instagramUrl,
      external: true,
      iconBg: "bg-gradient-to-br from-[#FDF2F8] to-[#FFF1E6] border-[#E6D8C0] text-[#9E2A47]",
      ctaStyle: "bg-[#FAF4E8] text-[#9E2A47] border-[#E6D8C0] group-hover:bg-[#2C1810] group-hover:text-white group-hover:border-[#9E2A47]",
      icon: <InstagramIcon className="h-4.5 w-4.5" />,
    },
    {
      id: "store",
      title: "Visit Our Store",
      detail: "Find Kanhaiya Collection on Maps",
      cta: "Get Directions",
      href: CONTACT_CONFIG.googleMapsUrl,
      external: true,
      iconBg: "bg-[#E6D8C0] border-[#E6D8C0] text-[#9E2A47]",
      ctaStyle: "bg-[#FAF4E8] text-[#2C1810] border-[#E6D8C0] group-hover:bg-[#2C1810] group-hover:text-white group-hover:border-[#2C1810]",
      icon: <MapPin className="h-4.5 w-4.5" />,
    },
    {
      id: "call",
      title: "Call Us",
      detail: CONTACT_CONFIG.phoneDisplay,
      cta: "Call Now",
      href: CONTACT_CONFIG.phoneUrl,
      external: false,
      iconBg: "bg-[#E6D8C0] border-[#E6D8C0] text-[#9E2A47]",
      ctaStyle: "bg-[#FAF4E8] text-[#2C1810] border-[#E6D8C0] group-hover:bg-[#2C1810] group-hover:text-white group-hover:border-[#9E2A47]",
      icon: <Phone className="h-4.5 w-4.5" />,
    },
    {
      id: "whatsapp",
      title: "WhatsApp",
      detail: "Direct concierge assistance",
      cta: "Chat With Us",
      href: CONTACT_CONFIG.whatsappUrl,
      external: true,
      iconBg: "bg-emerald-50 border-emerald-200/70 text-[#25D366]",
      ctaStyle: "bg-[#25D366]/10 text-[#1B8A44] border-[#25D366]/30 group-hover:bg-[#25D366] group-hover:text-white group-hover:border-[#25D366]",
      icon: <MessageCircle className="h-4.5 w-4.5" />,
    },
  ];

  return createPortal(
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isVisible ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* Click-outside Backdrop */}
      <div
        onClick={handleClose}
        aria-hidden="true"
        className="absolute inset-0"
      />

      {/* Popup Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-connect-heading"
        aria-describedby="welcome-connect-subtitle"
        className={`relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-[#FFFFFF] border border-[#E6D8C0] shadow-[0_24px_64px_rgba(28,18,12,0.32)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isVisible ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-[0.96] translate-y-3"
        }`}
      >
        {/* Decorative Gold Top Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#9E2A47]/70 via-[#9E2A47] to-[#9E2A47]/70" />

        {/* Close Button */}
        <button
          ref={closeButtonRef}
          type="button"
          onClick={handleClose}
          aria-label="Close welcome popup"
          className="absolute top-4 right-4 h-9 w-9 rounded-full border border-[#E6D8C0] bg-white/90 hover:bg-[#E6D8C0] text-[#2C1810] flex items-center justify-center transition-colors shadow-2xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="p-6 sm:p-7 space-y-5 font-sans">
          {/* Brand Crest & Header */}
          <div className="text-center space-y-2.5 pr-4 pl-4 pt-1">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white border border-[#E6D8C0] shadow-xs p-1.5 overflow-hidden">
              <img
                src="/logo.png"
                alt="Kanhaiya Collection"
                className="h-full w-full object-contain"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E6D8C0] border border-[#E6D8C0] px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#9E2A47]">
              <Sparkles className="h-3 w-3" />
              <span>Welcome</span>
            </div>

            <h2
              id="welcome-connect-heading"
              className="font-serif text-2xl sm:text-[26px] font-semibold tracking-tight text-[#2C1810] leading-snug"
            >
              Stay Connected With Kanhaiya Collection
            </h2>

            <p
              id="welcome-connect-subtitle"
              className="text-xs sm:text-sm text-[#261A14] leading-relaxed max-w-sm mx-auto"
            >
              Follow us, explore our store and get in touch with us.
            </p>
          </div>

          {/* 4 Clickable Contact & Social Options */}
          <div className="space-y-2.5">
            {connectChannels.map((channel) => (
              <a
                key={channel.id}
                href={channel.href}
                target={channel.external ? "_blank" : undefined}
                rel={channel.external ? "noopener noreferrer" : undefined}
                onClick={() => handleClose()}
                className="group flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-2xl bg-white border border-[#E6D8C0] hover:border-[#9E2A47]/70 hover:shadow-[0_8px_22px_rgba(59,36,22,0.08)] hover:-translate-y-0.5 transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-250 group-hover:scale-105 ${channel.iconBg}`}
                  >
                    {channel.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#2C1810] leading-tight">
                      {channel.title}
                    </p>
                    <p className="text-[11px] text-[#261A14] truncate mt-0.5">
                      {channel.detail}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-[11px] font-bold shrink-0 transition-colors duration-200 ${channel.ctaStyle}`}
                >
                  <span>{channel.cta}</span>
                  <ArrowUpRight className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </a>
            ))}
          </div>

          {/* Subtle Dismiss Link */}
          <div className="text-center pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="text-xs font-medium text-[#261A14] hover:text-[#2C1810] transition-colors cursor-pointer"
            >
              Continue to Storefront
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
