"use client";

import React, { useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Heart, ShoppingBag, X } from "lucide-react";
import type { Product, Category } from "@/lib/store";
import { useLovedProducts } from "@/components/loved/loved-context";
import { useCart } from "@/components/cart/cart-context";

interface WishlistViewProps {
  products: Product[];
  categories: Category[];
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function WishlistView({
  products = [],
  categories = [],
}: WishlistViewProps) {
  const { lovedIds, hydrated, toggleLove, pruneInvalidLovedIds } =
    useLovedProducts();
  const { incrementItem, isBusy } = useCart();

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

  useEffect(() => {
    if (!hydrated || activeProductsMap.size === 0 || lovedIds.length === 0) return;
    const validIds = new Set(activeProductsMap.keys());
    pruneInvalidLovedIds(validIds);
  }, [hydrated, activeProductsMap, lovedIds.length, pruneInvalidLovedIds]);

  const wishlistedProducts = useMemo(() => {
    if (!hydrated) return [];
    const list: Product[] = [];
    for (const id of lovedIds) {
      const prod = activeProductsMap.get(id);
      if (prod) list.push(prod);
    }
    return list;
  }, [hydrated, lovedIds, activeProductsMap]);

  return (
    <main className="min-h-[70vh] w-full py-12 sm:py-16 bg-[#F8F5EF]">
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 sm:mb-10 gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] text-[#722F37] font-semibold font-sans mb-1.5">
              <Heart className="h-3.5 w-3.5 text-[#722F37]" aria-hidden="true" />
              <span>SAVED FOR LATER</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#172A40]">
              Your Wishlist
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#292929] font-sans font-normal max-w-lg">
              Items you&apos;ve saved across Kanhaiya Collection—ready to add to your bag anytime.
            </p>
          </div>

          {hydrated && wishlistedProducts.length > 0 && (
            <span className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full border border-[#722F37]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#722F37] shrink-0">
              <Heart className="h-3.5 w-3.5 fill-[#172A40] text-[#172A40]" />
              <span>
                {wishlistedProducts.length}{" "}
                {wishlistedProducts.length === 1 ? "Saved Item" : "Saved Items"}
              </span>
            </span>
          )}
        </div>

        {!hydrated ? (
          <div className="rounded-3xl border border-[#E5DDD0]/50 bg-white px-6 py-12 text-center max-w-2xl mx-auto">
            <div className="mx-auto h-11 w-11 rounded-full bg-[#F8F5EF] border border-[#E5DDD0] flex items-center justify-center text-[#172A40] mb-3">
              <Heart className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-serif text-xl font-medium text-[#172A40]">
              Loading your saved wishlist...
            </p>
          </div>
        ) : wishlistedProducts.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {wishlistedProducts.map((product) => {
              const primaryImg =
                product.image_url ||
                product.images?.find((img) => img.is_primary)?.image_url ||
                product.images?.[0]?.image_url ||
                null;
              const categoryName = product.category_id
                ? categoryMap.get(product.category_id)
                : undefined;
              const price = Number(product.base_price ?? 0);
              const outOfStock = Number(product.stock_quantity ?? 0) <= 0;
              const busy = isBusy(product.id);

              return (
                <article
                  key={product.id}
                  className="group relative flex flex-col rounded-2xl border border-[#E5DDD0]/60 bg-white overflow-hidden shadow-2xs transition-all duration-200 hover:-translate-y-1 hover:border-[#722F37]/50 hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => toggleLove(product.id)}
                    aria-label={`Remove ${product.name} from wishlist`}
                    title="Remove from wishlist"
                    className="absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#F8F5EF]/95 border border-[#E5DDD0] text-[#292929] hover:text-[#172A40] hover:border-[#172A40] transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  <Link
                    href={`/shop/product/${product.slug}`}
                    className="relative aspect-[3/4] w-full overflow-hidden bg-[#F8F5EF]/40 block"
                  >
                    {primaryImg ? (
                      <Image
                        src={primaryImg}
                        alt={product.name}
                        fill
                        sizes="(max-width: 768px) 50vw, 25vw"
                        unoptimized={
                          primaryImg.startsWith("http") ||
                          primaryImg.startsWith("blob:") ||
                          primaryImg.startsWith("data:")
                        }
                        className="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center p-4 text-center text-xs font-serif text-[#292929]">
                        {product.name}
                      </div>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col p-3.5 sm:p-4 space-y-2 bg-white">
                    {categoryName ? (
                      <span className="text-[10px] font-sans font-semibold uppercase tracking-[0.15em] text-[#292929] truncate">
                        {categoryName}
                      </span>
                    ) : null}

                    <h2 className="font-serif text-sm sm:text-base font-medium text-[#172A40] group-hover:text-[#172A40] transition-colors line-clamp-2 leading-snug min-h-[2.6em]">
                      <Link href={`/shop/product/${product.slug}`}>
                        {product.name}
                      </Link>
                    </h2>

                    <p className="text-sm sm:text-[15px] font-bold text-[#722F37] tabular-nums">
                      {formatInr(price)}
                    </p>

                    <div className="mt-auto pt-1">
                      <button
                        type="button"
                        disabled={outOfStock || busy}
                        onClick={() =>
                          void incrementItem(
                            product.id,
                            product.name,
                            Number(product.stock_quantity ?? 0)
                          )
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#172A40] hover:bg-[#101E2E] disabled:opacity-50 text-[#F8F5EF] py-2.5 px-3 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>{outOfStock ? "Sold Out" : "Add to Bag"}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl border border-[#E5DDD0]/50 bg-white px-6 py-12 sm:py-14 text-center shadow-[0_6px_24px_rgba(30,46,59,0.04)] max-w-2xl mx-auto">
            <div className="mx-auto h-12 w-12 rounded-full bg-[#F8F5EF] border border-[#E5DDD0] flex items-center justify-center text-[#172A40] mb-4">
              <Heart className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#172A40]">
              Your wishlist is empty.
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#292929] font-sans max-w-md mx-auto">
              Tap the heart icon on any poshak, shringar, or accessory to save it here.
            </p>
            <div className="mt-6">
              <Link
                href="/shop"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#172A40] hover:bg-[#101E2E] text-[#F8F5EF] px-6 py-3 text-xs font-semibold uppercase tracking-wider transition-colors shadow-xs"
              >
                <span>Explore Products</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
