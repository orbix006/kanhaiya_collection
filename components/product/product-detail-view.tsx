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
import { ProductReviewsSection } from "./product-reviews-section";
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
  reviews = [],
  userPendingReview = null,
  reviewSummary,
  canReview = false,
  alreadyReviewed = false,
  reviewIneligibilityReason,
  isAuthenticated = false,
  currentUserId = null,
  storeConfig,
  productTestimonials,
  frequentlyBoughtAccessories = [],
  initialSize = null,
}: ProductDetailViewProps) {
  const { t } = useI18n();
  const initialColor =
    product.product_colors?.[0]?.name ||
    product.variants.find((v) => v.color_name)?.color_name ||
    product.images.find((img) => img.color_name)?.color_name ||
    null;
  const [selectedColor, setSelectedColor] = useState<string | null>(initialColor);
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
          className="flex items-center gap-2 text-xs font-medium text-[#261A14] overflow-x-auto whitespace-nowrap scrollbar-none font-sans"
        >
          <Link
            href="/"
            className="hover:text-[#2C1810] flex items-center gap-1 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t("pdp.home")}</span>
          </Link>
          <span>/</span>
          <Link href="/shop" className="hover:text-[#2C1810] transition-colors">
            {t("pdp.shop")}
          </Link>
          {product.category && (
            <>
              <span>/</span>
              <Link
                href={`/shop?category=${encodeURIComponent(product.category.slug)}`}
                className="hover:text-[#2C1810] transition-colors"
              >
                {product.category.name}
              </Link>
            </>
          )}
          <span>/</span>
          <span className="text-[#2C1810] font-medium truncate max-w-[200px]">
            {product.name}
          </span>
        </nav>

        <button
          type="button"
          onClick={handleShare}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6D8C0] bg-white hover:bg-[#FAF4E8] text-xs font-medium text-[#2C1810] transition-colors shrink-0 cursor-pointer font-sans"
          title="Share this product"
        >
          {copiedLink ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              <span className="text-emerald-700">{t("pdp.copied")}</span>
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5 text-[#261A14]" />
              <span className="hidden sm:inline">{t("pdp.share")}</span>
            </>
          )}
        </button>
      </div>

      {/* Main Product Presentation (Gallery on Left, Boutique Purchase Panel on Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Gallery Column */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 lg:self-start">
          <ProductGallery
            images={product.images}
            productName={product.name}
            selectedVariantImage={selectedVariantImage}
            selectedColor={selectedColor}
            productColors={product.product_colors}
            variants={product.variants}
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
            selectedColor={selectedColor}
            onColorChange={(colorName) => {
              setSelectedColor(colorName);
              setSelectedVariantImage(null);
            }}
            initialSize={initialSize}
          />
        </div>
      </div>

      <FrequentlyBoughtTogether accessories={frequentlyBoughtAccessories} />

      {/* Editorial Product Information Blocks */}
      <section
        aria-label="Product Specifications, Delivery and Care"
        className="mt-12 border-t border-[#E6D8C0] pt-10 grid grid-cols-1 md:grid-cols-3 gap-6"
      >
        <div className="rounded-sm border border-[#E6D8C0] bg-white p-5 space-y-2">
          <h2 className="font-serif text-xl font-medium text-[#2C1810]">
            Specifications &amp; Craft
          </h2>
          <p className="text-xs sm:text-sm text-[#261A14] leading-relaxed font-sans">
            {product.description || "Handcrafted devotional piece curated at Kanhaiya Collection."}
          </p>
          <ul className="pt-2 space-y-1 text-xs text-[#261A14]/85 font-sans">
            {product.category?.name && (
              <li>
                <span className="font-semibold text-[#2C1810]">Category:</span>{" "}
                {product.category.name}
              </li>
            )}
            {product.size_label && (
              <li>
                <span className="font-semibold text-[#2C1810]">Sizing:</span>{" "}
                {product.size_label}
              </li>
            )}
            <li>
              <span className="font-semibold text-[#2C1810]">Origin:</span>{" "}
              Handcrafted Indian Artistry (Liluah, Howrah)
            </li>
          </ul>
        </div>

        <div className="rounded-sm border border-[#E6D8C0] bg-white p-5 space-y-2">
          <h2 className="font-serif text-xl font-medium text-[#2C1810]">
            Delivery &amp; Payment
          </h2>
          <p className="text-xs sm:text-sm text-[#261A14] leading-relaxed font-sans">
            Standard dispatch within 24–48 business hours. Delivery takes 2–5 business days across West Bengal and 4–7 business days pan-India.
          </p>
          <p className="text-xs text-[#9E2A47] font-medium font-sans pt-1">
            Prepaid online orders accepted via UPI, Cards, and Net Banking through Razorpay. For orders outside West Bengal, message us directly on WhatsApp (+91 8240262142).
          </p>
        </div>

        <div className="rounded-sm border border-[#E6D8C0] bg-white p-5 space-y-2">
          <h2 className="font-serif text-xl font-medium text-[#2C1810]">
            Returns &amp; Care
          </h2>
          <p className="text-xs sm:text-sm text-[#261A14] leading-relaxed font-sans">
            7-day return &amp; exchange on unused items in original packaging. Items damaged during transit are eligible for replacement when reported within 48 hours of delivery.
          </p>
          <p className="text-xs text-[#261A14]/85 font-sans pt-1">
            Care: Gently wipe delicate zari, stones, and brass surfaces with a dry soft cotton cloth. Store away from moisture.
          </p>
        </div>
      </section>

      <div className="mt-12 border-t border-[#E6D8C0] pt-10">
        <ProductReviewsSection
          productId={product.id}
          productSlug={product.slug}
          reviews={reviews as any}
          userPendingReview={userPendingReview as any}
          summary={reviewSummary}
          canReview={canReview}
          alreadyReviewed={alreadyReviewed}
          reviewIneligibilityReason={reviewIneligibilityReason}
          isAuthenticated={isAuthenticated}
          currentUserId={currentUserId}
        />
      </div>

      {relatedProducts.length > 0 && (
        <section className="mt-16 border-t border-[#E6D8C0] pt-12" aria-label="Related products">
          <div className="mb-6">
            <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#2C1810]">
              {t("pdp.youMayAlsoLike")}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#261A14] font-sans">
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
