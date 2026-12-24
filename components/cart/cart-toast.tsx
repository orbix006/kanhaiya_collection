"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X, ShoppingBag } from "lucide-react";

export type AppToastType = "success" | "error" | "warning" | "info";

export interface AppToastPayload {
  type?: AppToastType;
  message: string;
  productName?: string;
}

interface ToastItem {
  id: string;
  type: AppToastType;
  message: string;
  productName?: string;
  exiting?: boolean;
}

const TOAST_DURATION_MS = 3600;
const EXIT_ANIMATION_MS = 220;

export function emitAppToast(payload: AppToastPayload) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("cart:toast", { detail: payload }));
  }
}

const TOAST_ACCENTS: Record<
  AppToastType,
  { bar: string; icon: string; progress: string }
> = {
  success: {
    bar: "bg-[#D49B38]",
    icon: "text-[#D49B38]",
    progress: "bg-[#D49B38]",
  },
  error: {
    bar: "bg-[#9E2A47]",
    icon: "text-[#9E2A47]",
    progress: "bg-[#9E2A47]",
  },
  warning: {
    bar: "bg-[#9E2A47]",
    icon: "text-[#9E2A47]",
    progress: "bg-[#9E2A47]",
  },
  info: {
    bar: "bg-[#2C1810]",
    icon: "text-[#2C1810]",
    progress: "bg-[#2C1810]",
  },
};

function ToastIcon({ type, className }: { type: AppToastType; className?: string }) {
  if (type === "success") {
    return <CheckCircle2 className={className} />;
  }
  if (type === "warning") {
    return <AlertTriangle className={className} />;
  }
  if (type === "info") {
    return <Info className={className} />;
  }
  return <AlertCircle className={className} />;
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const [isPaused, setIsPaused] = useState(false);
  const remainingRef = useRef(TOAST_DURATION_MS);
  const startedAtRef = useRef<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    if (toast.exiting || remainingRef.current <= 0) return;
    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      onDismiss(toast.id);
    }, remainingRef.current);
  }, [clearTimer, onDismiss, toast.exiting, toast.id]);

  useEffect(() => {
    if (toast.exiting) {
      clearTimer();
      return;
    }
    if (!isPaused) {
      startTimer();
    } else {
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      clearTimer();
    }
    return clearTimer;
  }, [isPaused, toast.exiting, startTimer, clearTimer]);

  const accent = TOAST_ACCENTS[toast.type];

  return (
    <div
      role="status"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className={`pointer-events-auto relative overflow-hidden flex items-stretch rounded-xl bg-[#FAF4E8]/95 backdrop-blur-md border border-[#2C1810]/12 shadow-[0_12px_32px_rgba(44,24,16,0.12)] text-[#2C1810] ${
        toast.exiting ? "luxury-toast-exit" : "luxury-toast-enter"
      }`}
    >
      {/* Left 3px Semantic Accent Bar */}
      <span aria-hidden="true" className={`w-[3px] shrink-0 ${accent.bar}`} />

      {/* Main Content */}
      <div className="flex flex-1 items-center justify-between gap-3 px-3.5 py-3 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <ToastIcon
            type={toast.type}
            className={`h-[17px] w-[17px] shrink-0 ${accent.icon}`}
          />

          <div className="min-w-0 flex-1 font-sans">
            <p className="text-[13px] sm:text-sm font-semibold text-[#2C1810] leading-snug tracking-[-0.01em] truncate">
              {toast.message}
            </p>
            {toast.productName && (
              <p className="text-xs text-[#2C1810]/65 truncate mt-0.5 leading-tight">
                {toast.productName}
              </p>
            )}
            {toast.type === "success" && (
              <Link
                href="/cart"
                onClick={() => onDismiss(toast.id)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9E2A47] hover:underline mt-1"
              >
                <ShoppingBag className="h-3 w-3 shrink-0" />
                <span>View Bag</span>
              </Link>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Close notification"
          className="p-1.5 rounded-lg text-[#2C1810]/55 hover:text-[#2C1810] hover:bg-[#2C1810]/10 transition-colors shrink-0 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom 2px Auto-Dismiss Progress Hairline */}
      <span
        aria-hidden="true"
        style={{
          animationDuration: `${TOAST_DURATION_MS}ms`,
          animationPlayState: isPaused ? "paused" : "running",
        }}
        className={`luxury-toast-progress absolute bottom-0 left-0 right-0 h-[2px] ${accent.progress}`}
      />
    </div>
  );
}

export function CartToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const lastSignatureRef = useRef<{ sig: string; at: number }>({ sig: "", at: 0 });
  const pathname = usePathname();
  const isPdpRoute =
    pathname?.startsWith("/shop/product/") ||
    pathname?.startsWith("/product/") ||
    pathname?.startsWith("/products/");

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, EXIT_ANIMATION_MS);
  }, []);

  useEffect(() => {
    const handleToastEvent = (e: Event) => {
      const custom = e as CustomEvent<AppToastPayload>;
      if (!custom.detail?.message) return;

      const sig = `${custom.detail.type || "success"}|${custom.detail.message}|${custom.detail.productName || ""}`;
      const now = Date.now();
      if (lastSignatureRef.current.sig === sig && now - lastSignatureRef.current.at < 1200) {
        return;
      }
      lastSignatureRef.current = { sig, at: now };

      const newToast: ToastItem = {
        id: `${now}_${Math.random().toString(36).substring(2, 6)}`,
        type: custom.detail.type || "success",
        message: custom.detail.message,
        productName: custom.detail.productName,
      };

      setToasts((prev) => [...prev.slice(-2), newToast]);
    };

    window.addEventListener("cart:toast", handleToastEvent);
    return () => {
      window.removeEventListener("cart:toast", handleToastEvent);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className={`fixed left-4 right-4 sm:left-6 sm:right-auto mx-auto sm:mx-0 z-[85] flex flex-col gap-2.5 pointer-events-none max-w-sm ${
        isPdpRoute ? "bottom-24 lg:bottom-6" : "bottom-20 sm:bottom-6"
      }`}
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={dismissToast} />
      ))}
    </div>
  );
}
