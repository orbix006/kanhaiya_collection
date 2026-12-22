"use client";

import React from "react";
import { CheckCircle2, Quote, Star } from "lucide-react";
import type { CustomerTestimonial, TestimonialSource } from "@/lib/data/testimonials";
import bundledTestimonials from "@/data/testimonials.json";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

export type { CustomerTestimonial, TestimonialSource };

interface TestimonialsProps {
  testimonials?: CustomerTestimonial[];
  productFilter?: {
    name: string;
    slug?: string | null;
  };
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

const SOURCE_LABELS: Record<TestimonialSource, string> = {
  whatsapp: "Verified via WhatsApp",
  google: "Verified via Google",
  instagram: "Verified via Instagram",
};

function matchesProduct(
  entry: CustomerTestimonial,
  filter?: { name: string; slug?: string | null }
): boolean {
  if (!filter) return true;
  const reviewProd = (entry.product || "").trim().toLowerCase();
  if (!reviewProd) return false;
  const targetName = filter.name.trim().toLowerCase();
  const normalizedSlug = (filter.slug || "").replace(/[-_]+/g, " ").trim().toLowerCase();

  if (reviewProd === targetName) return true;
  if (targetName.includes(reviewProd) || reviewProd.includes(targetName)) return true;
  if (normalizedSlug && (reviewProd.includes(normalizedSlug) || normalizedSlug.includes(reviewProd))) {
    return true;
  }
  return false;
}

function normalizeEntries(raw: unknown): CustomerTestimonial[] {
  if (!Array.isArray(raw)) return [];
  const validSources = new Set(["whatsapp", "google", "instagram"]);

  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const sourceRaw = typeof item.source === "string" ? item.source.toLowerCase() : "";
      const source: TestimonialSource = validSources.has(sourceRaw)
        ? (sourceRaw as TestimonialSource)
        : "whatsapp";
      const ratingNum = Number(item.rating);

      return {
        name: typeof item.name === "string" ? item.name.trim() : "",
        city: typeof item.city === "string" ? item.city.trim() : "",
        rating: Number.isFinite(ratingNum)
          ? Math.min(5, Math.max(1, Math.round(ratingNum)))
          : 5,
        text: typeof item.text === "string" ? item.text.trim() : "",
        product: typeof item.product === "string" ? item.product.trim() : "",
        source,
        verified: item.verified !== false,
        date: typeof item.date === "string" ? item.date.trim() : "",
      };
    })
    .filter((item) => item.name.length > 0 && item.text.length > 0);
}

function TestimonialCard({ item }: { item: CustomerTestimonial }) {
  const sourceLabel = SOURCE_LABELS[item.source] || "Verified via WhatsApp";
  const authorLine = item.city ? `${item.name}, ${item.city}` : item.name;

  return (
    <article className="snap-center min-w-[85%] sm:min-w-[340px] md:min-w-0 shrink-0 flex flex-col justify-between p-6 sm:p-7 rounded-2xl bg-white border border-[#E6D8C0] shadow-[0_8px_24px_rgba(59,36,22,0.04)] hover:border-[#9E2A47]/45 transition-colors">
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-0.5 text-[#9E2A47]" aria-label={`${item.rating} out of 5 stars`}>
            {Array.from({ length: 5 }).map((_, starIdx) => (
              <Star
                key={starIdx}
                className={`h-4 w-4 ${
                  starIdx < item.rating
                    ? "fill-[#9E2A47] text-[#9E2A47]"
                    : "fill-transparent text-[#D6C5B0]"
                }`}
              />
            ))}
          </div>
          <Quote className="h-4 w-4 text-[#9E2A47]/40 shrink-0" aria-hidden="true" />
        </div>

        <p className="text-sm sm:text-[15px] text-[#2C1810] leading-relaxed mb-5 font-sans">
          &ldquo;{item.text}&rdquo;
        </p>
      </div>

      <div className="pt-4 border-t border-[#E6D8C0]/70 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="font-serif text-sm font-semibold text-[#2C1810]">
            {authorLine}
          </span>
          {item.verified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF4E8] border border-[#E6D8C0] px-2.5 py-0.5 text-[11px] font-medium text-[#2C1810]">
              <CheckCircle2 className="h-3 w-3 text-[#9E2A47] shrink-0" aria-hidden="true" />
              <span>{sourceLabel}</span>
            </span>
          )}
        </div>

        {item.product && (
          <p className="text-xs text-[#261A14] font-medium truncate">
            {item.product}
          </p>
        )}
      </div>
    </article>
  );
}

export function Testimonials({
  testimonials,
  productFilter,
  title,
  subtitle,
  compact = false,
}: TestimonialsProps) {
  const sourceList = normalizeEntries(
    testimonials !== undefined ? testimonials : bundledTestimonials
  );
  const filtered = sourceList.filter((item) => matchesProduct(item, productFilter));

  if (filtered.length === 0) {
    return null;
  }

  const headingText =
    title || (productFilter ? "Customer Reviews for This Offering" : "Devotee Reviews");
  const subtitleText =
    subtitle ||
    (productFilter
      ? "Verified feedback shared with permission by our customers."
      : "Real experiences shared by devotees across India.");

  const wrapperClass = compact
    ? "mt-14 pt-12 border-t border-[#E6D8C0]"
    : `py-14 sm:py-20 ${
        isAmbientBgEnabled() ? "ambient-band-ivory" : "bg-[#FFFFFF]"
      } border-b border-[#E6D8C0]/60`;

  return (
    <section aria-label={headingText} className={wrapperClass}>
      <div className={compact ? "" : "container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"}>
        <div className={compact ? "mb-6" : "text-center max-w-2xl mx-auto mb-10 sm:mb-12"}>
          <h2 className="font-serif text-2xl sm:text-3xl md:text-4xl font-medium tracking-tight text-[#2C1810]">
            {headingText}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#261A14] font-sans">
            {subtitleText}
          </p>
        </div>

        {/* Mobile Swipe Carousel */}
        <div className="flex md:hidden gap-4 overflow-x-auto snap-x snap-mandatory pb-2 -mx-4 px-4 scrollbar-none">
          {filtered.map((item, idx) => (
            <TestimonialCard key={`${item.name}-${item.date}-${idx}`} item={item} />
          ))}
        </div>

        {/* Desktop 3-Card Grid */}
        <div className="hidden md:grid md:grid-cols-3 md:gap-6">
          {filtered.map((item, idx) => (
            <TestimonialCard key={`${item.name}-${item.date}-${idx}`} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}

export const TestimonialsSection = Testimonials;
export default Testimonials;
