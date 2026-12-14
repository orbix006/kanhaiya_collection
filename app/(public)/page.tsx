import React, { Suspense } from "react";
import {
  getActiveBanners,
  getActiveCategories,
  getAllProducts,
  getBestsellerProducts,
  getNewlyAddedProducts,
  getExploreProducts,
  getFestiveOffer,
} from "@/lib/store";
import { getActiveFestiveCampaigns } from "@/lib/data/cms";
import { getActiveTestimonials } from "@/lib/data/homepage";
import { HeroBanner } from "@/components/home/hero-banner";
import { RecentlyViewed } from "@/components/home/recently-viewed";
import { BestsellerSection } from "@/components/home/bestseller-section";
import { NewlyAddedSection } from "@/components/home/newly-added-section";
import { ExploreProductsSection } from "@/components/home/explore-products-section";
import { FestiveOfferSection } from "@/components/home/festive-offer-section";
import { CategoriesSection } from "@/components/home/categories-section";
import { TestimonialsSection } from "@/components/home/testimonials-section";
import { RevealOnScroll } from "@/components/ui/reveal-on-scroll";
import {
  HeroBannerSkeleton,
  ProductRowSkeleton,
  FestiveOfferSkeleton,
  CategoriesSectionSkeleton,
  TestimonialsSectionSkeleton,
} from "@/components/skeletons/storefront-skeletons";

export const dynamic = "force-dynamic";
export const revalidate = 0; // Dynamic server rendering for live admin updates

export const metadata = {
  title: "Kanhaiya Collection — Sacred Devotion & Craft",
  description:
    "Explore handcrafted brass idols, akhand diyas, artisan puja thalis, and sacred temple offerings for your home mandir.",
};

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
  const [categories, testimonials] = await Promise.all([
    getActiveCategories(),
    getActiveTestimonials(),
  ]);

  return (
    <>
      <CategoriesSection categories={categories} />
      <TestimonialsSection testimonials={testimonials} />
    </>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#FFFDF7] text-[#3B2416] font-sans w-full max-w-full overflow-x-hidden">
      {/* 1. Dynamic Multi-Banner Section */}
      <Suspense fallback={<HeroBannerSkeleton />}>
        <HomeHeroSection />
      </Suspense>

      {/* 2-5. Merchandising Product Rows */}
      <RevealOnScroll>
        <Suspense
          fallback={
            <>
              <ProductRowSkeleton count={4} />
              <ProductRowSkeleton count={4} />
            </>
          }
        >
          <HomeProductsShowcase />
        </Suspense>
      </RevealOnScroll>

      {/* 6. Festive Discount Campaigns */}
      <RevealOnScroll delayMs={60}>
        <Suspense fallback={<FestiveOfferSkeleton />}>
          <HomeFestiveSection />
        </Suspense>
      </RevealOnScroll>

      {/* 7-8. Categories & Customer Reviews */}
      <Suspense
        fallback={
          <>
            <CategoriesSectionSkeleton />
            <TestimonialsSectionSkeleton />
          </>
        }
      >
        <HomeDiscoverySection />
      </Suspense>
    </div>
  );
}
