"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, AlertCircle, X, ShoppingBag } from "lucide-react";

interface ToastItem {
  id: string;
  type: "success" | "error";
  message: string;
  productName?: string;
}

export function CartToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handleToastEvent = (e: Event) => {
      const custom = e as CustomEvent<{
        type?: "success" | "error";
        message?: string;
        productName?: string;
      }>;

      if (!custom.detail?.message) return;

      const newToast: ToastItem = {
        id: `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        type: custom.detail.type || "success",
        message: custom.detail.message,
        productName: custom.detail.productName,
      };

      setToasts((prev) => [...prev.slice(-2), newToast]); // keep at most 2 active toasts

      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
      }, 3500);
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
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[9999] flex flex-col gap-2 pointer-events-none max-w-sm w-full px-3 sm:px-0"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-[#FFFDF7] border border-[#E8DCC8] shadow-[0_10px_30px_rgba(59,36,22,0.14)] text-[#3B2416] transition-all animate-in fade-in slide-in-from-bottom-3 duration-300"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                toast.type === "success"
                  ? "bg-emerald-50 text-emerald-600 border border-emerald-200/60"
                  : "bg-red-50 text-red-600 border border-red-200/60"
              }`}
            >
              {toast.type === "success" ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <AlertCircle className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#3B2416] leading-tight">
                {toast.message}
              </p>
              {toast.productName && (
                <p className="text-[11px] text-[#806B57] truncate mt-0.5 font-sans">
                  {toast.productName}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {toast.type === "success" && (
              <Link
                href="/cart"
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[#C8891A] hover:text-[#B37814] hover:underline px-2 py-1 rounded-lg bg-[#F8F1E3]/80"
              >
                <ShoppingBag className="h-3 w-3" />
                <span>View Cart</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((t) => t.id !== toast.id))
              }
              aria-label="Close notification"
              className="p-1 rounded-lg text-[#806B57] hover:text-[#3B2416] hover:bg-[#F8F1E3] transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
