"use client";

import React, { useEffect, useMemo } from "react";
import Link from "next/link";
import { Heart, ArrowRight } from "lucide-react";
import type { Product, Category } from "@/lib/store";
import { ProductCard } from "@/components/ui/product-card";
import { useLovedProducts } from "@/components/loved/loved-context";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

interface FeaturedItemsSectionProps {
  products: Product[];
  categories: Category[];
}

export function FeaturedItemsSection({
  products = [],
  categories = [],
}: FeaturedItemsSectionProps) {
  const { lovedIds, hydrated, pruneInvalidLovedIds } = useLovedProducts();
  const ambientEnabled = isAmbientBgEnabled();

  const activeProductsMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      if (p?.id && p.is_active !== false) {
        map.set(p.id, p);
      }
    }
    return map;
  }, [products]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  // Clean up deleted or inactive loved IDs cleanly once catalog is loaded
  useEffect(() => {
    if (!hydrated || activeProductsMap.size === 0 || lovedIds.length === 0) return;
    const validIds = new Set(activeProductsMap.keys());
    pruneInvalidLovedIds(validIds);
  }, [hydrated, activeProductsMap, lovedIds.length, pruneInvalidLovedIds]);

  const featuredProducts = useMemo(() => {
    if (!hydrated) return [];
    const list: Product[] = [];
    for (const id of lovedIds) {
      const prod = activeProductsMap.get(id);
      if (prod) {
        list.push(prod);
      }
    }
    return list;
  }, [hydrated, lovedIds, activeProductsMap]);

  return (
    <section
      aria-label="Our Featured Items"
      className={`py-14 sm:py-20 ${
        ambientEnabled ? "ambient-band-saffron" : "bg-[#FFFCF5]"
      } border-b border-[#EAE2D5]/80 transition-colors`}
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 sm:mb-10 gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.18em] text-[#AE8128] font-semibold font-sans mb-1.5">
              <Heart className="h-3.5 w-3.5 fill-[#800020] text-[#800020]" aria-hidden="true" />
              <span>Your Personal Favourites</span>
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#29201D]">
              Our Featured Items
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#776D64] font-sans font-normal max-w-md">
              Offerings saved with your heart across Kanhaiya Collection, curated for your seva.
            </p>
          </div>

          {hydrated && featuredProducts.length > 0 && (
            <Link
              href="/shop"
              className="group inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#800020] hover:text-[#5B1025] transition-colors py-1 font-sans shrink-0"
            >
              <span>Explore More Offerings</span>
              <ArrowRight className="h-4 w-4 text-[#C99A32] transition-transform group-hover:translate-x-1" />
            </Link>
          )}
        </div>

        {/* Dynamic Grid vs Hydration-Safe Empty State */}
        {!hydrated ? (
          <div className="rounded-3xl border border-[#EAE2D5] bg-white/80 px-6 py-12 text-center">
            <div className="mx-auto h-11 w-11 rounded-full bg-[#FFFCF5] border border-[#EAE2D5] flex items-center justify-center text-[#C99A32] mb-3">
              <Heart className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm text-[#776D64] font-sans">
              Your favourite products will appear here.
            </p>
          </div>
        ) : featuredProducts.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6 overflow-visible">
            {featuredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categoryName={
                  product.category_id ? categoryMap.get(product.category_id) : undefined
                }
              />
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-[#EAE2D5] bg-white px-6 py-12 sm:py-14 text-center shadow-[0_6px_24px_rgba(41,32,29,0.03)] max-w-2xl mx-auto">
            <div className="mx-auto h-12 w-12 rounded-full bg-[#FFFCF5] border border-[#C99A32]/40 flex items-center justify-center text-[#800020] mb-4">
              <Heart className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-serif text-xl sm:text-2xl font-medium text-[#29201D]">
              Your favourite products will appear here.
            </p>
            <p className="mt-2 text-xs sm:text-sm text-[#776D64] font-sans max-w-md mx-auto leading-relaxed">
              Tap the heart icon on any poshak, shringar, or accessory to save it instantly to your featured collection.
            </p>
            <Link
              href="/shop"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#800020] px-6 py-3 text-xs sm:text-sm font-semibold text-[#FFFCF5] hover:bg-[#5B1025] transition-colors shadow-xs"
            >
              <span>Explore Products</span>
              <ArrowRight className="h-4 w-4 text-[#E5C77F]" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
