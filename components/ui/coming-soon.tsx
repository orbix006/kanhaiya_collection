"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles, Bell, ArrowRight, CheckCircle2 } from "lucide-react";

interface ComingSoonProps {
  pageTitle?: string;
  categoryName?: string;
  customDescription?: string;
  id?: string;
}

export function ComingSoon({
  pageTitle,
  categoryName,
  customDescription,
  id = "story",
}: ComingSoonProps) {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email) {
      setSubmitted(true);
    }
  };

  return (
    <div id={id} className="relative min-h-[calc(100vh-5rem)] flex items-center justify-center overflow-hidden bg-[#FFFFFF] px-4 py-16 sm:px-6 lg:px-8 font-sans font-normal">
      {/* Decorative Subtle Background Gradients */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[700px] rounded-full bg-gradient-to-b from-[#B5D2E6] via-[#F4ECE0]/50 to-transparent blur-3xl opacity-70" />
        <div className="absolute top-1/3 -right-20 w-80 h-80 rounded-full bg-[#805232]/5 blur-3xl" />
        <div className="absolute bottom-10 -left-20 w-80 h-80 rounded-full bg-[#8B4513]/5 blur-3xl" />

        {/* Subtle Traditional Geometric/Mandala Motif Pattern */}
        <div className="absolute inset-0 opacity-[0.035] coming-soon-pattern" />
      </div>

      <div className="relative z-10 mx-auto max-w-2xl text-center flex flex-col items-center">
        {/* Official Brand Logo */}
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-[#B5D2E6] shadow-md p-1.5 overflow-hidden">
          <img
            src="/logo.png"
            alt="Kanhaiya Collection Logo"
            className="h-full w-full object-contain"
          />
        </div>

        {/* Eyebrow */}
        <div className="inline-flex items-center gap-2 rounded-full bg-[#B5D2E6] border border-[#B5D2E6] px-3.5 py-1 text-xs font-medium uppercase tracking-wider text-[#805232] shadow-2xs mb-4 font-sans">
          <Sparkles className="h-3 w-3" />
          <span>{categoryName ? `${categoryName} • Coming Soon` : "Kanhaiya Collection"}</span>
        </div>

        {/* Main Heading */}
        <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-[#1E2E3B] leading-tight">
          {pageTitle || "Coming Soon"}
        </h1>

        {/* Devotional Copy */}
        <div className="mt-6 space-y-3">
          <p className="font-serif text-lg sm:text-xl font-medium text-[#1E2E3B]">
            Kanhaiya Collection is preparing something special for you.
          </p>
          <p className="font-sans text-sm sm:text-base text-[#5A4638] max-w-lg mx-auto leading-relaxed font-normal">
            {customDescription ||
              "Bringing devotion, tradition and timeless Indian craftsmanship together."}
          </p>
        </div>

        {/* Devotional Motif Divider */}
        <div className="my-8 flex items-center justify-center gap-3 w-full max-w-xs">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#805232]/30" />
          <span className="text-[#805232] text-sm select-none">✦</span>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#805232]/30" />
        </div>

        {/* Early Access Notification Form */}
        <div className="w-full max-w-md bg-[#FFFFFF] border border-[#B5D2E6] rounded-2xl p-6 shadow-[0_4px_20px_rgba(59,36,22,0.06)] font-sans">
          {submitted ? (
            <div className="flex flex-col items-center py-2 text-center text-[#1E2E3B] space-y-2">
              <CheckCircle2 className="h-8 w-8 text-[#805232]" />
              <p className="font-serif font-medium text-base">You are on the blessing list!</p>
              <p className="text-xs text-[#5A4638] font-normal">
                We will notify you the moment our doors open.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <label
                htmlFor="notify-email"
                className="block text-xs font-medium uppercase tracking-wider text-[#5A4638] text-left"
              >
                Get notified on launch
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="notify-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="flex-1 h-11 px-4 rounded-xl border border-[#B5D2E6] bg-[#FFFFFF] text-sm text-[#1E2E3B] placeholder-[#5A4638]/60 font-normal focus:outline-none focus:ring-2 focus:ring-[#805232]/30"
                />
                <button
                  type="submit"
                  className="h-11 px-6 rounded-xl bg-[#326080] text-white font-medium text-sm hover:bg-[#244861] transition-all flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Bell className="h-4 w-4" />
                  <span>Notify Me</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Back Link */}
        <div className="mt-8 flex items-center gap-4 text-xs font-medium font-sans">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[#1E2E3B] hover:text-[#326080] transition-colors"
          >
            <span>Return to Home</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
