import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  getActiveCategories,
  getAllProducts,
  getFestiveOffer,
} from "@/lib/store";
import { getActiveFestiveCampaigns } from "@/lib/data/cms";
import { FestiveOfferSection } from "@/components/home/festive-offer-section";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Festive Campaign | Kanhaiya Collection",
  description:
    "Explore active festive campaigns, seasonal Poshak offers, and curated Thakur Ji Shringar specials.",
  alternates: {
    canonical: "/festive-campaign",
  },
};

export default async function FestiveCampaignPage() {
  const [categories, allProducts, festiveOfferData, festiveCampaigns] =
    await Promise.all([
      getActiveCategories(),
      getAllProducts(),
      getFestiveOffer(),
      getActiveFestiveCampaigns(),
    ]);

  const hasActiveCampaigns =
    festiveCampaigns.some((c) => c.is_active !== false) ||
    Boolean(festiveOfferData.offer?.enabled);

  return (
    <main className="relative z-10 min-h-screen bg-transparent text-[#2C1810]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14">
        <header className="text-center max-w-2xl mx-auto space-y-2.5">
          <p className="text-[11px] font-sans font-semibold uppercase tracking-[0.22em] text-[#9E2A47]">
            SEASONAL &amp; UTSAV OFFERS
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-[0.04em] text-[#2C1810]">
            Festive Campaign
          </h1>
          <p className="font-devanagari text-sm text-[#9E2A47] tracking-normal">
            आओ ठाकुरजी करें श्रृंगार
          </p>
          <p className="font-sans text-xs sm:text-sm text-[#2C1810]/75 leading-relaxed">
            Discover our active seasonal Poshak collections, special festival discounts, and handcrafted Shringar offerings.
          </p>
        </header>
      </div>

      {hasActiveCampaigns ? (
        <FestiveOfferSection
          offer={festiveOfferData.offer}
          campaigns={festiveCampaigns}
          products={allProducts}
          categories={categories}
        />
      ) : (
        <section className="relative z-10 bg-transparent py-14">
          <div className="max-w-xl mx-auto px-4 text-center space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#2C1810]">
              New Festive Campaign Coming Soon
            </h2>
            <p className="text-xs sm:text-sm text-[#2C1810]/75">
              Explore our full Poshak, Shringar, and Calendar offerings while our next utsav campaign prepares.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 rounded-xl bg-[#2C1810] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#FAF4E8] hover:bg-[#3E2216] transition-colors"
              >
                <span>Explore Full Store</span>
                <ArrowRight className="h-4 w-4 text-[#D49B38]" />
              </Link>
              <Link
                href="/seva-calendar"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D49B38]/60 bg-[#FAF4E8] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#2C1810] hover:border-[#9E2A47] transition-colors"
              >
                <span>View Calendar</span>
              </Link>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
