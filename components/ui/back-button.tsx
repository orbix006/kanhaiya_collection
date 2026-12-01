"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface BackButtonProps {
  fallbackHref?: string;
  label?: string;
  compactMobile?: boolean;
  className?: string;
}

export function BackButton({
  fallbackHref = "/",
  label = "Back",
  compactMobile = false,
  className = "",
}: BackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={label}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-background/90 px-2.5 sm:px-3 h-9 text-xs font-semibold text-foreground hover:bg-muted hover:border-primary/40 hover:text-primary transition-colors cursor-pointer shrink-0 ${className}`}
    >
      <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
      <span className={compactMobile ? "hidden sm:inline" : "inline"}>{label}</span>
    </button>
  );
}
