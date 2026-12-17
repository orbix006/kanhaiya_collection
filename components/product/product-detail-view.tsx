"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Share2,
  Check,
} from "lucide-react";
import type {
  ProductDetail,
  ProductVariant,
  ProductRatingSummary,
  StorePdpConfig,
} from "@/lib/data/products";
import type { ProductItem } from "@/lib/data/homepage";
import { ProductGallery } from "./product-gallery";
import { ProductPurchasePanel } from "./product-purchase-panel";
import { Testimonials, type CustomerTestimonial } from "@/components/home/testimonials-section";
import { FrequentlyBoughtTogether } from "./frequently-bought-together";
import { ProductCard } from "@/components/ui/product-card";
import type { Product } from "@/lib/store";
import { useI18n } from "@/lib/i18n/client";

interface ProductDetailViewProps {
  product: ProductDetail;
  relatedProducts: ProductItem[];
  reviews?: unknown[];
  userPendingReview?: unknown | null;
  reviewSummary: ProductRatingSummary;
  canReview?: boolean;
  alreadyReviewed?: boolean;
  reviewIneligibilityReason?: string;
  isAuthenticated?: boolean;
  currentUserId?: string | null;
  storeConfig: StorePdpConfig;
  productTestimonials?: CustomerTestimonial[];
  frequentlyBoughtAccessories?: Product[];
  initialSize?: string | null;
}

export function ProductDetailView({
  product,
  relatedProducts,
  reviewSummary,
  storeConfig,
  productTestimonials,
  frequentlyBoughtAccessories = [],
  initialSize = null,
}: ProductDetailViewProps) {
  const { t } = useI18n();
  const [selectedVariantImage, setSelectedVariantImage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleVariantChange = (variant: ProductVariant | null) => {
    if (variant?.image_url) {
      setSelectedVariantImage(variant.image_url);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text: product.description || `Check out ${product.name} on Kanhaiya Collection`,
          url: window.location.href,
        });
        return;
      } catch {
        // Fall back to clipboard
      }
    }

    if (navigator.clipboard) {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const discountPercent =
    product.compare_at_price && product.compare_at_price > product.base_price
      ? Math.round(
          ((product.compare_at_price - product.base_price) /
            product.compare_at_price) *
            100
        )
      : null;

  return (
    <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-24 lg:pb-14">
      {/* Breadcrumb Navigation & Share */}
      <div className="flex items-center justify-between gap-4 mb-6 sm:mb-8">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs font-medium text-[#5A4638] overflow-x-auto whitespace-nowrap scrollbar-none font-sans"
        >
          <Link
            href="/"
            className="hover:text-[#1E2E3B] flex items-center gap-1 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t("pdp.home")}</span>
          </Link>
          <span>/</span>
          <Link href="/shop" className="hover:text-[#1E2E3B] transition-colors">
            {t("pdp.shop")}
          </Link>
          {product.category && (
            <>
              <span>/</span>
              <Link
                href={`/shop?category=${encodeURIComponent(product.category.slug)}`}
                className="hover:text-[#326080] transition-colors"
              >
                {product.category.name}
              </Link>
            </>
          )}
          <span>/</span>
          <span className="text-[#1E2E3B] font-medium truncate max-w-[200px]">
            {product.name}
          </span>
        </nav>

        <button
          type="button"
          onClick={handleShare}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#B5D2E6] bg-white hover:bg-[#FFF1E7] text-xs font-medium text-[#1E2E3B] transition-colors shrink-0 cursor-pointer font-sans"
          title="Share this product"
        >
          {copiedLink ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              <span className="text-emerald-700">{t("pdp.copied")}</span>
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5 text-[#5A4638]" />
              <span className="hidden sm:inline">{t("pdp.share")}</span>
            </>
          )}
        </button>
      </div>

      {/* Main Product Presentation (Gallery on Left, Boutique Purchase Panel on Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Gallery Column */}
        <div className="lg:col-span-7 lg:sticky lg:top-28">
          <ProductGallery
            images={product.images}
            productName={product.name}
            selectedVariantImage={selectedVariantImage}
            discountPercent={discountPercent}
            isTopSeller={product.is_featured_top_seller}
          />
        </div>

        {/* Purchase Panel Column */}
        <div className="lg:col-span-5">
          <ProductPurchasePanel
            product={product}
            reviewSummary={reviewSummary}
            storeConfig={storeConfig}
            onVariantChange={handleVariantChange}
            initialSize={initialSize}
          />
        </div>
      </div>

      <FrequentlyBoughtTogether accessories={frequentlyBoughtAccessories} />

      {relatedProducts.length > 0 && (
        <section className="mt-16 border-t border-[#B5D2E6] pt-12" aria-label="Related products">
          <div className="mb-6">
            <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2E3B]">
              {t("pdp.youMayAlsoLike")}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5A4638] font-sans">
              {t("pdp.moreFromCollection")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-2 md:grid-cols-4 overflow-visible">
            {relatedProducts.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                categoryName={item.category_id === product.category_id ? product.category?.name || undefined : undefined}
              />
            ))}
          </div>
        </section>
      )}

      {/* Curated Product Testimonials (reads data/testimonials.json, hidden when none match) */}
      <Testimonials
        testimonials={productTestimonials}
        productFilter={{ name: product.name, slug: product.slug }}
        compact
      />
    </div>
  );
}
