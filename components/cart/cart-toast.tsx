"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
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

export function emitAppToast(payload: AppToastPayload) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("cart:toast", { detail: payload }));
  }
}

export function CartToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const lastSignatureRef = useRef<{ sig: string; at: number }>({ sig: "", at: 0 });

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 220);
  };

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

      setTimeout(() => {
        dismissToast(newToast.id);
      }, 3400);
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
      className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-[9999] flex flex-col gap-2 pointer-events-none max-w-sm w-[calc(100%-2rem)] sm:w-full"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-[#FFFFFF]/98 backdrop-blur-md border border-[#E5DDD0] shadow-[0_14px_34px_rgba(59,36,22,0.16)] text-[#172A40] ${
            toast.exiting ? "luxury-toast-exit" : "luxury-toast-enter"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                toast.type === "success"
                  ? "bg-emerald-50 text-emerald-600 border border-emerald-200/60"
                  : toast.type === "warning"
                  ? "bg-amber-50 text-amber-600 border border-amber-200/60"
                  : toast.type === "info"
                  ? "bg-[#E5DDD0] text-[#722F37] border border-[#E5DDD0]"
                  : "bg-red-50 text-red-600 border border-red-200/60"
              }`}
            >
              {toast.type === "success" ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : toast.type === "warning" ? (
                <AlertTriangle className="h-5 w-5" />
              ) : toast.type === "info" ? (
                <Info className="h-5 w-5" />
              ) : (
                <AlertCircle className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#172A40] leading-tight">
                {toast.message}
              </p>
              {toast.productName && (
                <p className="text-[11px] text-[#292929] truncate mt-0.5 font-sans">
                  {toast.productName}
                </p>
              )}
              {toast.type === "success" && (
                <Link
                  href="/cart"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#722F37] hover:underline mt-1"
                >
                  <ShoppingBag className="h-3 w-3" />
                  <span>View Bag</span>
                </Link>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Close notification"
            className="p-1.5 rounded-full text-[#292929] hover:text-[#172A40] hover:bg-[#E5DDD0] transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
