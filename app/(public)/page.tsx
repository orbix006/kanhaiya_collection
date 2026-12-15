import React from "react";
import {
  getActiveBanners,
  getActiveCategories,
  getAllProducts,
  getBestsellerProducts,
  getNewlyAddedProducts,
  getExploreProducts,
  getFestiveOffer,
  getLovedProducts,
} from "@/lib/store";
import {
  isLovedSectionEnabled,
  MAX_LOVED_PRODUCTS,
  MIN_LOVED_SECTION_PRODUCTS,
} from "@/lib/constants";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { getActiveFestiveCampaigns } from "@/lib/data/cms";
import { readTestimonialsJson } from "@/lib/data/testimonials";
import { HeroBanner } from "@/components/home/hero-banner";
import { RecentlyViewed } from "@/components/home/recently-viewed";
import { BestsellerSection } from "@/components/home/bestseller-section";
import { NewlyAddedSection } from "@/components/home/newly-added-section";
import { ExploreProductsSection } from "@/components/home/explore-products-section";
import { MathuraBrandBanner } from "@/components/home/mathura-brand-banner";
import { FestiveOfferSection } from "@/components/home/festive-offer-section";
import { CategoriesSection } from "@/components/home/categories-section";
import { MostLovedSection } from "@/components/home/most-loved-section";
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

async function HomeHeroSection() {
  const banners = await getActiveBanners();
  return <HeroBanner banners={banners} />;
}

async function HomeProductsShowcase() {
  const [categories, allProducts, bestsellers, newlyAdded, exploreProducts] =
    await Promise.all([
      getActiveCategories(),
      getAllProducts(),
      getBestsellerProducts(10),
      getNewlyAddedProducts(20),
      getExploreProducts(12),
    ]);

  return (
    <>
      <RecentlyViewed allProducts={allProducts} categories={categories} />
      <BestsellerSection products={bestsellers} categories={categories} />
      <NewlyAddedSection products={newlyAdded} categories={categories} />
      <ExploreProductsSection products={exploreProducts} categories={categories} />
    </>
  );
}

async function HomeMathuraBannerSection() {
  const [categories, allProducts] = await Promise.all([
    getActiveCategories(),
    getAllProducts(),
  ]);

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

  const featuredProducts = allProducts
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
    <MathuraBrandBanner
      poshakHref={poshakHref}
      featuredProducts={featuredProducts}
    />
  );
}

async function HomeFestiveSection() {
  const [festiveOfferData, festiveCampaigns, allProducts, categories] =
    await Promise.all([
      getFestiveOffer(),
      getActiveFestiveCampaigns(),
      getAllProducts(),
      getActiveCategories(),
    ]);

  return (
    <FestiveOfferSection
      offer={festiveOfferData.offer}
      campaigns={festiveCampaigns}
      products={allProducts}
      categories={categories}
    />
  );
}

async function HomeDiscoverySection() {
  const lovedEnabled = isLovedSectionEnabled();

  const [categories, lovedProducts] = await Promise.all([
    getActiveCategories(),
    lovedEnabled ? getLovedProducts(MAX_LOVED_PRODUCTS) : Promise.resolve([]),
  ]);
  const testimonials = readTestimonialsJson();

  const showMostLoved =
    lovedEnabled &&
    Array.isArray(lovedProducts) &&
    lovedProducts.length >= MIN_LOVED_SECTION_PRODUCTS;

  return (
    <>
      <CategoriesSection categories={categories} />
      <DevoteeToolsStrip />
      {showMostLoved ? <MostLovedSection products={lovedProducts} /> : null}
      <Testimonials testimonials={testimonials} />
      <GopalShringarVideoBanner />
    </>
  );
}

export default async function HomePage() {
  const ambientEnabled = isAmbientBgEnabled();
  const [heroSection, productsShowcase, mathuraBanner, festiveSection, discoverySection] =
    await Promise.all([
      HomeHeroSection(),
      HomeProductsShowcase(),
      HomeMathuraBannerSection(),
      HomeFestiveSection(),
      HomeDiscoverySection(),
    ]);

  return (
    <div
      className={`flex flex-col min-h-screen ${
        ambientEnabled ? "bg-transparent" : "bg-[#FFFDF7]"
      } text-[#3B2416] font-sans w-full max-w-full overflow-x-hidden`}
    >
      {/* 1. Dynamic Multi-Banner Section */}
      {heroSection}

      {/* 2-5. Merchandising Product Rows */}
      <RevealOnScroll>{productsShowcase}</RevealOnScroll>

      {/* 5.5 Mathura Heritage Campaign Banner (Between Build/Explore & Festive Campaign) */}
      {mathuraBanner}

      {/* 6. Festive Discount Campaigns */}
      <RevealOnScroll delayMs={60}>{festiveSection}</RevealOnScroll>

      {/* 7-8. Categories, Most Loved, Customer Reviews & Video Banner */}
      <RevealOnScroll delayMs={100}>{discoverySection}</RevealOnScroll>
    </div>
  );
}
