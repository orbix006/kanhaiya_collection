import React from "react";
import {
  getActiveBanners,
  getActiveCategories,
  getAllProducts,
  getBestsellerProducts,
  getFestiveOffer,
} from "@/lib/store";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { getActiveFestiveCampaigns } from "@/lib/data/cms";
import { readTestimonialsJson } from "@/lib/data/testimonials";
import { HeroBanner } from "@/components/home/hero-banner";
import { RecentlyViewed } from "@/components/home/recently-viewed";
import { BestsellerSection } from "@/components/home/bestseller-section";
import { ExploreProductsSection } from "@/components/home/explore-products-section";
import { ExploreCollectionsSection } from "@/components/home/explore-collections-section";
import { CuratedEditsSection } from "@/components/home/curated-edits-section";
import { ShopTheComboSection } from "@/components/home/shop-the-combo-section";
import { WatchAndShopReels } from "@/components/home/watch-and-shop-reels";
import { DeitySizeStrip } from "@/components/home/deity-size-strip";
import { ArtisanTrustSection } from "@/components/home/artisan-trust-section";
import { getActiveShringarCombos } from "@/lib/data/shringar-combos";
import { getActiveStoreReels } from "@/lib/data/store-reels";
import { getPublishedSevaEvents } from "@/lib/data/seva-events";
import { UpcomingUtsavsStrip } from "@/components/home/upcoming-utsavs-strip";
import { FestiveOfferSection } from "@/components/home/festive-offer-section";
import { Testimonials } from "@/components/home/testimonials-section";
import { RevealOnScroll } from "@/components/ui/reveal-on-scroll";
import { getServerI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";
export const revalidate = 0; // Dynamic server rendering for live admin updates

export async function generateMetadata() {
  const { t } = await getServerI18n();
  const title = `${t("brand.name")} — ${t("header.brandTagline")}`;
  return {
    title: {
      absolute: title,
    },
    description:
      "Shop handcrafted Laddu Gopal poshak, sringar, mukut, bansuri, jhula, singhasan, and sacred temple offerings across India.",
    alternates: {
      canonical: "/",
    },
  };
}

export default async function HomePage() {
  const ambientEnabled = isAmbientBgEnabled();

  const [
    banners,
    categories,
    allProducts,
    bestsellers,
    festiveOfferData,
    festiveCampaigns,
    shringarCombos,
    storeReels,
    sevaEvents,
  ] = await Promise.all([
    getActiveBanners(),
    getActiveCategories(),
    getAllProducts(),
    getBestsellerProducts(10),
    getFestiveOffer(),
    getActiveFestiveCampaigns(),
    getActiveShringarCombos(),
    getActiveStoreReels(),
    getPublishedSevaEvents(),
  ]);

  const testimonials = readTestimonialsJson();

  return (
    <div
      className="relative z-10 flex flex-col min-h-dvh bg-transparent text-[#2C1810] font-sans w-full max-w-full overflow-x-clip"
    >
      {/* 1. Editorial Hero Banner / Carousel */}
      <HeroBanner banners={banners} />

      {/* 2. Shop by Category Strip (Dynamic Supabase Categories + Subcategory Popup Modal) */}
      <RevealOnScroll delayMs={20}>
        <ExploreCollectionsSection categories={categories} products={allProducts} />
      </RevealOnScroll>

      {/* 2B. Shop by Standard Poshak Size (0–6 No.) */}
      <RevealOnScroll delayMs={25}>
        <DeitySizeStrip />
      </RevealOnScroll>

      {/* 3. Bespoke & Custom Orders via WhatsApp */}
      <RevealOnScroll delayMs={30}>
        <CuratedEditsSection />
      </RevealOnScroll>

      {/* 3B. Winter Collection / Festive Campaign */}
      <RevealOnScroll delayMs={40}>
        <FestiveOfferSection
          offer={festiveOfferData.offer}
          campaigns={festiveCampaigns}
          products={allProducts}
          categories={categories}
        />
      </RevealOnScroll>

      {/* 4. "Shop the Shringar" Interactive Lookbook Accordion */}
      <RevealOnScroll delayMs={50}>
        <ShopTheComboSection combos={shringarCombos} />
      </RevealOnScroll>

      {/* 6. Artisan Story & Trust Strip */}
      <RevealOnScroll delayMs={70}>
        <ArtisanTrustSection />
      </RevealOnScroll>

      {/* Recently Viewed & Full Catalog Gallery */}
      <RevealOnScroll>
        <RecentlyViewed allProducts={allProducts} categories={categories} />
      </RevealOnScroll>

      <RevealOnScroll delayMs={80}>
        <ExploreProductsSection
          products={allProducts}
          categories={categories}
          bestsellerIds={bestsellers.map((p) => p.id)}
        />
      </RevealOnScroll>

      {/* Existing Bestseller Collection preserved */}
      <RevealOnScroll delayMs={60}>
        <BestsellerSection products={bestsellers} categories={categories} />
      </RevealOnScroll>

      {/* 7. Watch & Shop 9:16 Reels Carousel */}
      <RevealOnScroll delayMs={70}>
        <WatchAndShopReels reels={storeReels} />
      </RevealOnScroll>

      {/* 8. Upcoming Utsavs & Annual Seva Calendar Preview */}
      <RevealOnScroll delayMs={85}>
        <UpcomingUtsavsStrip events={sevaEvents} />
      </RevealOnScroll>

      <RevealOnScroll delayMs={100}>
        <Testimonials testimonials={testimonials} />
      </RevealOnScroll>
    </div>
  );
}
