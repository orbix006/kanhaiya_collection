import React from "react";
import Link from "next/link";
import { Product, Category } from "@/lib/store";
import { ProductCard } from "@/components/ui/product-card";
import { ArrowRight, Compass } from "lucide-react";
import { getServerI18n } from "@/lib/i18n/server";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

interface ExploreProductsSectionProps {
  products: Product[];
  categories: Category[];
}

export async function ExploreProductsSection({ products, categories }: ExploreProductsSectionProps) {
  if (!products || products.length === 0) return null;

  const { t } = await getServerI18n();
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <section
      aria-label={t("home.exploreProductsHeading")}
      className={`py-14 sm:py-20 ${
        isAmbientBgEnabled() ? "ambient-band-ivory" : "bg-white"
      } border-b border-[#EAE2D5]/80 transition-colors`}
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading & View All Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 sm:mb-10 gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.18em] text-[#AE8128] font-semibold font-sans mb-1.5">
              <Compass className="h-3.5 w-3.5 text-[#C99A32]" />
              <span>{t("home.devotionalGallery")}</span>
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#29201D]">
              {t("home.exploreProductsHeading")}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#776D64] font-sans font-normal max-w-md">
              {t("home.exploreProductsSubtitle")}
            </p>
          </div>

          <Link
            href="/shop"
            className="group inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#800020] hover:text-[#5B1025] transition-colors py-1 font-sans shrink-0"
          >
            <span>{t("home.exploreEntireCollection")}</span>
            <ArrowRight className="h-4 w-4 text-[#C99A32] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Responsive Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6 overflow-visible">
          {products.map((product) => {
            const cardItem = {
              id: product.id,
              name: product.name,
              slug: product.slug,
              brand: product.brand,
              base_price: product.base_price,
              compare_at_price: product.compare_at_price,
              stock_quantity: product.stock_quantity,
              avg_rating: product.avg_rating,
              review_count: product.review_count,
              image_url: product.image_url,
              images: product.images,
              category_id: product.category_id,
            };
            return (
              <ProductCard
                key={product.id}
                product={cardItem}
                categoryName={product.category_id ? categoryMap.get(product.category_id) : undefined}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
