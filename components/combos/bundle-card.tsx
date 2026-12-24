"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, Loader2, PackageCheck, ShoppingBag, Sparkles } from "lucide-react";
import type { ResolvedBundleOffer } from "@/lib/offers/bundles";
import { addBundleToCartAction } from "@/app/(public)/cart/actions";
import { trackOfferEvent } from "@/lib/analytics/events";

interface BundleCardProps {
  bundle: ResolvedBundleOffer;
}

export function BundleCard({ bundle }: BundleCardProps) {
  const [selectedSize, setSelectedSize] = useState<string>(bundle.defaultSize || "2");
  const [isAdding, setIsAdding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleAddBundle = async () => {
    setIsAdding(true);
    setFeedback(null);

    try {
      const res = await addBundleToCartAction({
        bundleId: bundle.id,
        selectedSize,
      });

      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }

      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message || `${bundle.name} added to your shopping bag!`,
        });

        trackOfferEvent("bundle_added", {
          bundleId: bundle.id,
          bundleName: bundle.name,
          selectedSize,
          discount: res.savings ?? bundle.pricing.savings,
          source: "combos_page",
        });

        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("cart:updated", {
              detail: {
                count: res.newCartCount,
              },
            })
          );
          window.dispatchEvent(
            new CustomEvent("cart:seva-basket", {
              detail: {
                productName: bundle.name,
                sizeLabel: selectedSize || null,
              },
            })
          );
        }
      }
    } catch {
      setFeedback({ type: "error", text: "Unable to add bundle right now. Please try again." });
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <article className="rounded-3xl bg-white border border-[#E5DDD0] shadow-[0_14px_40px_rgba(59,36,22,0.06)] overflow-hidden flex flex-col">
      {/* Header Banner */}
      <div className="p-6 sm:p-8 bg-gradient-to-br from-[#F8F5EF] via-[#FBF1DC] to-[#FFFFFF] border-b border-[#E5DDD0]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#722F37]/35 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#722F37]">
            <Sparkles className="h-3.5 w-3.5 text-[#722F37]" />
            <span>{bundle.badge}</span>
          </span>

          {bundle.pricing.savings > 0 && (
            <span className="inline-flex items-center rounded-full bg-emerald-600 text-white px-3.5 py-1 text-xs font-bold shadow-xs">
              You save ₹{bundle.pricing.savings.toLocaleString("en-IN")}
            </span>
          )}
        </div>

        <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#172A40] tracking-tight">
          {bundle.name}
        </h2>
        {bundle.subtitle && (
          <p className="mt-1.5 text-sm text-[#6E5B49] leading-relaxed max-w-2xl">
            {bundle.subtitle}
          </p>
        )}
      </div>

      {/* Included Items List */}
      <div className="p-6 sm:p-8 space-y-6 flex-1">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#292929] mb-3">
            4 Coordinated Pieces Included
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {bundle.slots.map((slot) => (
              <div
                key={slot.key}
                className="flex items-center gap-3 p-3 rounded-2xl border border-[#E5DDD0] bg-[#F8F5EF]"
              >
                <div className="relative h-14 w-14 rounded-xl bg-[#E5DDD0] border border-[#E5DDD0] overflow-hidden shrink-0 flex items-center justify-center">
                  {slot.matchedProduct?.image_url ? (
                    <Image
                      src={slot.matchedProduct.image_url}
                      alt={slot.matchedProduct.name}
                      fill
                      sizes="56px"
                      loading="lazy"
                      unoptimized={slot.matchedProduct.image_url.startsWith("http")}
                      className="object-cover"
                    />
                  ) : (
                    <PackageCheck className="h-5 w-5 text-[#722F37]" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#722F37] block">
                    {slot.role}
                    {slot.appliesSelectedSize ? ` • Size ${selectedSize}` : ""}
                  </span>
                  {slot.matchedProduct ? (
                    <Link
                      href={`/shop/product/${slot.matchedProduct.slug}`}
                      className="text-xs sm:text-sm font-serif font-medium text-[#172A40] hover:text-[#172A40] line-clamp-1"
                    >
                      {slot.matchedProduct.name}
                    </Link>
                  ) : (
                    <p className="text-xs sm:text-sm font-serif font-medium text-[#172A40] line-clamp-1">
                      {slot.label}
                    </p>
                  )}
                  <p className="text-xs text-[#292929] mt-0.5">
                    Separate price: ₹{slot.displayPrice.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Single Size Selector (applied automatically to the Poshak slot) */}
        <div className="space-y-2.5 pt-2 border-t border-[#E5DDD0]/70">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[#172A40]">
              Select Gopal Ji Size (Applies to Poshak)
            </label>
            <span className="text-xs font-semibold text-[#722F37]">Size {selectedSize}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {bundle.sizeOptions.map((size) => {
              const active = selectedSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  className={`h-10 min-w-[44px] px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    active
                      ? "bg-[#172A40] text-[#F8F5EF] border-[#172A40] shadow-xs"
                      : "bg-white text-[#172A40] border-[#E5DDD0] hover:border-[#722F37]"
                  }`}
                >
                  Size {size}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pricing Comparison Footer */}
        <div className="rounded-2xl bg-[#F8F5EF] border border-[#E5DDD0] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-baseline gap-2.5">
              <span className="font-sans text-2xl sm:text-3xl font-extrabold text-[#172A40]">
                ₹{bundle.pricing.bundlePrice.toLocaleString("en-IN")}
              </span>
              {bundle.pricing.separateTotal > bundle.pricing.bundlePrice && (
                <span className="text-sm text-[#292929] line-through">
                  ₹{bundle.pricing.separateTotal.toLocaleString("en-IN")}
                </span>
              )}
            </div>
            {bundle.pricing.savings > 0 && (
              <p className="text-xs font-semibold text-emerald-700">
                You save ₹{bundle.pricing.savings.toLocaleString("en-IN")} ({bundle.pricing.savingsPercent}% off separate items)
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={isAdding}
            onClick={() => void handleAddBundle()}
            className="h-12 px-6 rounded-xl bg-[#172A40] hover:bg-[#101E2E] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            {isAdding ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Adding Kit...</span>
              </>
            ) : (
              <>
                <ShoppingBag className="h-4 w-4" />
                <span>Add Bundle to Bag</span>
              </>
            )}
          </button>
        </div>

        {feedback && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2 border ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {feedback.type === "success" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>
    </article>
  );
}
