import React from "react";
import {
  getActiveBanners,
  getActiveCategories,
  getAllProducts,
  getBestsellerProducts,
  getNewlyAddedProducts,
  getExploreProducts,
  getFestiveOffer,
} from "@/lib/store";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { getActiveFestiveCampaigns } from "@/lib/data/cms";
import { readTestimonialsJson } from "@/lib/data/testimonials";
import { HeroBanner } from "@/components/home/hero-banner";
import { RecentlyViewed } from "@/components/home/recently-viewed";
import { BestsellerSection } from "@/components/home/bestseller-section";
import { NewlyAddedSection } from "@/components/home/newly-added-section";
import { ExploreProductsSection } from "@/components/home/explore-products-section";
import { MathuraBrandBanner } from "@/components/home/mathura-brand-banner";
import { ExploreCollectionsSection } from "@/components/home/explore-collections-section";
import { ShopTheComboSection } from "@/components/home/shop-the-combo-section";
import { getActiveShringarCombos } from "@/lib/data/shringar-combos";
import { FestiveOfferSection } from "@/components/home/festive-offer-section";
import { CategoriesSection } from "@/components/home/categories-section";
import { FeaturedItemsSection } from "@/components/home/featured-items-section";
import { Testimonials } from "@/components/home/testimonials-section";
import { DevoteeToolsStrip } from "@/components/home/devotee-tools-strip";
import { GopalShringarVideoBanner } from "@/components/home/gopal-shringar-video-banner";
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
    newlyAdded,
    exploreProducts,
    festiveOfferData,
    festiveCampaigns,
    shringarCombos,
  ] = await Promise.all([
    getActiveBanners(),
    getActiveCategories(),
    getAllProducts(),
    getBestsellerProducts(10),
    getNewlyAddedProducts(20),
    getExploreProducts(12),
    getFestiveOffer(),
    getActiveFestiveCampaigns(),
    getActiveShringarCombos(),
  ]);

  const testimonials = readTestimonialsJson();

  const poshakCategory =
    categories.find((c) => /poshak/i.test(c.slug) || /poshak/i.test(c.name)) ||
    categories.find((c) => /laddu.?gopal|krishna|vastra/i.test(`${c.slug} ${c.name}`)) ||
    null;

  const poshakHref = poshakCategory?.slug
    ? `/shop?category=${encodeURIComponent(poshakCategory.slug)}`
    : "/shop";

  const poshakCategoryIds = new Set<string>();
  if (poshakCategory) {
    poshakCategoryIds.add(poshakCategory.id);
    for (const c of categories) {
      if (c.parent_id === poshakCategory.id) {
        poshakCategoryIds.add(c.id);
      }
    }
    for (const c of categories) {
      if (c.parent_id && poshakCategoryIds.has(c.parent_id)) {
        poshakCategoryIds.add(c.id);
      }
    }
  }

  const mathuraFeaturedProducts = allProducts
    .filter((p) => {
      if (p.is_active === false || !p.image_url) return false;
      if (
        poshakCategoryIds.size > 0 &&
        ((p.category_id && poshakCategoryIds.has(p.category_id)) ||
          (p.subcategory_id && poshakCategoryIds.has(p.subcategory_id)) ||
          (p.sub_subcategory_id && poshakCategoryIds.has(p.sub_subcategory_id)))
      ) {
        return true;
      }
      return /poshak|kanha|krishna|gopal/i.test(p.name || "");
    })
    .slice(0, 3)
    .map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      base_price: p.base_price,
      image_url: p.image_url || null,
    }));

  return (
    <div
      className={`flex flex-col min-h-screen ${
        ambientEnabled ? "bg-transparent" : "bg-[#FFFFFF]"
      } text-[#29201D] font-sans w-full max-w-full overflow-x-hidden`}
    >
      {/* 2. Hero Banner (1. Header rendered in layout) */}
      <HeroBanner banners={banners} />

      {/* 3. Divine Tools */}
      <DevoteeToolsStrip />

      {/* 3B. Explore Our Sacred Collections (Dynamic Categories + Subcategory Hover Menu) */}
      <RevealOnScroll delayMs={20} className="relative z-40">
        <ExploreCollectionsSection categories={categories} products={allProducts} />
      </RevealOnScroll>

      {/* 3C. Shop the Combo (Interactive Shringar Lookbook Accordion) */}
      <RevealOnScroll delayMs={30}>
        <ShopTheComboSection combos={shringarCombos} />
      </RevealOnScroll>

      {/* 4. Recently Viewed */}
      <RevealOnScroll>
        <RecentlyViewed allProducts={allProducts} categories={categories} />
      </RevealOnScroll>

      {/* 5. Newly Added */}
      <RevealOnScroll delayMs={40}>
        <NewlyAddedSection products={newlyAdded} categories={categories} />
      </RevealOnScroll>

      {/* 6. Explore Products */}
      <RevealOnScroll delayMs={60}>
        <ExploreProductsSection products={exploreProducts} categories={categories} />
      </RevealOnScroll>

      {/* Existing Bestseller Collection preserved */}
      <RevealOnScroll delayMs={60}>
        <BestsellerSection products={bestsellers} categories={categories} />
      </RevealOnScroll>

      {/* 7. Banner */}
      <MathuraBrandBanner
        poshakHref={poshakHref}
        featuredProducts={mathuraFeaturedProducts}
      />

      {/* 8. Festive Campaign */}
      <RevealOnScroll delayMs={60}>
        <FestiveOfferSection
          offer={festiveOfferData.offer}
          campaigns={festiveCampaigns}
          products={allProducts}
          categories={categories}
        />
      </RevealOnScroll>

      {/* 9. Sacred Categories */}
      <RevealOnScroll delayMs={80}>
        <CategoriesSection categories={categories} />
      </RevealOnScroll>

      {/* 10. Our Featured Items (LocalStorage Loved Products immediately after Sacred Categories) */}
      <RevealOnScroll delayMs={80}>
        <FeaturedItemsSection products={allProducts} categories={categories} />
      </RevealOnScroll>

      <RevealOnScroll delayMs={100}>
        <Testimonials testimonials={testimonials} />
      </RevealOnScroll>

      {/* 10. Video Banners (11. Signature & 12. Footer rendered in layout) */}
      <RevealOnScroll delayMs={100}>
        <GopalShringarVideoBanner />
      </RevealOnScroll>
    </div>
  );
}
