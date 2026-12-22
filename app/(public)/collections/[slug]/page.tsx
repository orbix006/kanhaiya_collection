import React from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { Sparkles, ArrowRight } from "lucide-react";
import {
  getCollectionBySlug,
  getCollectionsList,
} from "@/lib/catalog/collections.server";
import { LADDU_GOPAL_SIZES } from "@/lib/catalog/taxonomy";
import { getAllActiveCategories } from "@/lib/data/homepage";
import { getShopProducts } from "@/lib/data/products";
import { ProductCard } from "@/components/ui/product-card";
import { ShopSortDropdown } from "@/components/shop/shop-sort-dropdown";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { getServerI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ size?: string; sort?: string; availability?: string }>;
}

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const col = getCollectionBySlug(slug);
  if (!col) {
    return { title: "Collection Not Found" };
  }

  return {
    title: { absolute: col.seoTitle },
    description: col.seoDescription,
    alternates: {
      canonical: `/collections/${col.slug}`,
    },
    openGraph: {
      title: col.seoTitle,
      description: col.seoDescription,
      images: col.banner ? [col.banner] : [],
    },
  };
}

export default async function CollectionPage({
  params,
  searchParams,
}: CollectionPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const col = getCollectionBySlug(slug);

  if (!col) {
    notFound();
  }

  const { lang } = await getServerI18n();
  const activeSize = sp?.size?.trim() || undefined;
  const availability =
    sp?.availability === "in-stock" ? "in-stock" : undefined;
  const sort = sp?.sort || "featured";

  const [categories, shopRes, allCollections] = await Promise.all([
    getAllActiveCategories().catch(() => []),
    getShopProducts({
      collectionKeywords: col.keywords,
      size: activeSize,
      availability,
      sort,
      pageSize: 24,
    }),
    Promise.resolve(getCollectionsList()),
  ]);

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const buildFilterHref = (next: {
    size?: string | null;
    availability?: string | null;
  }) => {
    const q = new URLSearchParams();
    const s = next.size === undefined ? activeSize : next.size;
    const a = next.availability === undefined ? availability : next.availability;
    if (s) q.set("size", s);
    if (a) q.set("availability", a);
    if (sort && sort !== "featured") q.set("sort", sort);
    const qs = q.toString();
    return `/collections/${col.slug}${qs ? `?${qs}` : ""}`;
  };

  return (
    <main
      className={`min-h-screen py-8 sm:py-12 ${
        isAmbientBgEnabled() ? "bg-transparent" : "bg-transparent"
      }`}
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Collection Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-[#E6D8C0] bg-[#2C1810] text-white min-h-[220px] sm:min-h-[260px] flex items-end p-6 sm:p-10">
          {col.banner && (
            <Image
              src={col.banner}
              alt={col.title}
              fill
              priority
              sizes="100vw"
              className="object-cover opacity-55"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1C120C]/90 via-[#1C120C]/55 to-transparent" />
          <div className="relative z-10 max-w-2xl space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-xs border border-white/25 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#FDE68A]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{col.group === "festival" ? "Festival Collection" : "Seasonal Collection"}</span>
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight text-white">
              {lang === "hi" ? col.titleHi : col.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#FAF4E8]/90 leading-relaxed">
              {col.description}
            </p>
          </div>
        </section>

        {/* Quick Collection Switcher Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {allCollections.map((c) => (
            <Link
              key={c.slug}
              href={`/collections/${c.slug}`}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                c.slug === col.slug
                  ? "bg-[#2C1810] text-[#FAF4E8] border-[#2C1810]"
                  : "bg-white text-[#2C1810] border-[#E6D8C0] hover:border-[#9E2A47]"
              }`}
            >
              {lang === "hi" ? c.titleHi : c.title}
            </Link>
          ))}
        </div>

        {/* Size + In-Stock + Sort Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6D8C0] bg-white p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#261A14] mr-1">
              Size:
            </span>
            <Link
              href={buildFilterHref({ size: null })}
              className={`h-8 px-2.5 inline-flex items-center rounded-lg text-xs font-semibold border ${
                !activeSize
                  ? "bg-[#2C1810] text-white border-[#9E2A47]"
                  : "bg-[#FFFFFF] text-[#2C1810] border-[#E6D8C0]"
              }`}
            >
              All
            </Link>
            {LADDU_GOPAL_SIZES.slice(0, 9).map((sz) => (
              <Link
                key={sz}
                href={buildFilterHref({ size: sz })}
                className={`h-8 min-w-[32px] px-2 inline-flex items-center justify-center rounded-lg text-xs font-semibold border ${
                  activeSize === sz
                    ? "bg-[#2C1810] text-white border-[#9E2A47]"
                    : "bg-[#FFFFFF] text-[#2C1810] border-[#E6D8C0] hover:border-[#9E2A47]"
                }`}
              >
                {sz}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <Link
              href={buildFilterHref({
                availability: availability === "in-stock" ? null : "in-stock",
              })}
              className={`h-9 px-3 inline-flex items-center rounded-xl text-xs font-semibold border ${
                availability === "in-stock"
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-[#2C1810] border-[#E6D8C0]"
              }`}
            >
              In Stock Only
            </Link>
            <ShopSortDropdown currentSort={sort} />
          </div>
        </div>

        {/* Products Grid */}
        {shopRes.products.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {shopRes.products.map((product) => (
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
          <div className="rounded-3xl border border-[#E6D8C0] bg-white p-10 text-center space-y-4">
            <p className="font-serif text-xl text-[#2C1810]">
              No matching offerings found in this collection filter right now.
            </p>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-xl bg-[#2C1810] px-6 py-3 text-sm font-bold text-white"
            >
              <span>Browse Full Store</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
