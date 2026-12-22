import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Gift, ArrowRight, Sparkles } from "lucide-react";
import { getActiveCategories, getAllProducts } from "@/lib/store";
import { getActiveShringarCombos } from "@/lib/data/shringar-combos";
import { ProductCard } from "@/components/ui/product-card";
import { CONTACT_CONFIG } from "@/lib/constants";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gift Items & Sacred Shringar Sets | Kanhaiya Collection",
  description:
    "Explore handcrafted Laddu Gopal gift sets, complete Shringar combos, Chitrapatt frames, and devotional gifting offerings.",
  alternates: {
    canonical: "/gifts",
  },
};

const GIFT_KEYWORDS = [
  "gift",
  "combo",
  "set",
  "chitrapatt",
  "frame",
  "singhasan",
  "jhula",
  "mandir",
  "box",
  "potli",
  "morchadi",
  "hamper",
  "shagun",
  "envelope",
];

const FALLBACK_GIFT_CATEGORIES = [
  {
    name: "Potlis",
    slug: "potlis",
    description: "Embroidered shagun & prasad potli bags for festive gifting",
    image_url: "/images/default-category.svg",
  },
  {
    name: "Morchadi",
    slug: "morchadi",
    description: "Handcrafted peacock-feather morchadi fans for Thakur Ji & temple gifts",
    image_url: "/images/default-category.svg",
  },
  {
    name: "Pooja Hampers",
    slug: "pooja-hampers",
    description: "Curated brass diya, incense, and festive return-gift boxes",
    image_url: "/images/default-category.svg",
  },
  {
    name: "Shagun Envelopes",
    slug: "shagun-envelopes",
    description: "Zari & silk-finish shagun envelopes for weddings, Griha Pravesh & utsavs",
    image_url: "/images/default-category.svg",
  },
];

export default async function GiftsPage() {
  const [products, categories, combos] = await Promise.all([
    getAllProducts(),
    getActiveCategories(),
    getActiveShringarCombos(),
  ]);

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const giftParent = categories.find((c) => c.slug === "gift-items");
  const dbGiftSubcategories = giftParent
    ? categories.filter((c) => c.parent_id === giftParent.id)
    : categories.filter((c) =>
        ["potlis", "morchadi", "pooja-hampers", "shagun-envelopes"].includes(c.slug)
      );

  const giftCategories =
    dbGiftSubcategories.length > 0 ? dbGiftSubcategories : FALLBACK_GIFT_CATEGORIES;

  const giftCategoryIds = new Set(
    [giftParent?.id, ...dbGiftSubcategories.map((c) => c.id)].filter(Boolean)
  );

  const giftProducts = products.filter((p) => {
    if (p.category_id && giftCategoryIds.has(p.category_id)) return true;
    const catName = (p.category_id ? categoryMap.get(p.category_id) : "") || "";
    const haystack = `${p.name} ${p.slug} ${p.description || ""} ${catName}`.toLowerCase();
    return GIFT_KEYWORDS.some((kw) => haystack.includes(kw));
  });

  const displayProducts =
    giftProducts.length >= 4 ? giftProducts.slice(0, 12) : products.slice(0, 12);

  return (
    <main className="relative z-10 min-h-screen py-10 sm:py-14 bg-transparent text-[#292929]">
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Editorial Header */}
        <header className="rounded-2xl border border-[#C5A46D]/40 bg-[#F8F5EF] p-6 sm:p-10 text-center space-y-3 shadow-xs">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A46D]/60 bg-white px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#722F37]">
            <Gift className="h-3.5 w-3.5 text-[#722F37]" />
            <span>Sacred Gifting Collection</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-[#172A40]">
            Devotional Gift Items &amp; Combos
          </h1>
          <p className="text-xs sm:text-sm text-[#292929]/80 max-w-2xl mx-auto leading-relaxed">
            Thoughtfully curated Thakur Ji Shringar combos, framed Chitrapatts, Singhasans, and festive gift offerings crafted in our Liluah, Howrah studio.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/combos"
              className="inline-flex items-center gap-2 rounded-xl bg-[#172A40] hover:bg-[#172A40]/90 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#F8F5EF] transition-colors"
            >
              <span>Explore Shringar Combos</span>
              <ArrowRight className="h-4 w-4 text-[#C5A46D]" />
            </Link>
            <a
              href={CONTACT_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#C5A46D] bg-white hover:bg-[#F8F5EF] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#722F37] transition-colors"
            >
              <span>Bulk / Custom Gift Inquiry</span>
            </a>
          </div>
        </header>

        {/* Gift Categories Grid (Potlis, Morchadi, Pooja Hampers, Shagun Envelopes) */}
        <section aria-label="Gift Item Categories" className="space-y-5">
          <div className="flex items-end justify-between gap-4 border-b border-[#C5A46D]/35 pb-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#722F37]">
                <Gift className="h-3.5 w-3.5" />
                <span>Curated Gifting Categories</span>
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#172A40] mt-1">
                Shop Gift Items by Category
              </h2>
            </div>
            <Link
              href="/shop?category=gift-items"
              className="text-xs sm:text-sm font-semibold text-[#722F37] hover:text-[#172A40] underline underline-offset-4 decoration-[#C5A46D] shrink-0"
            >
              View All Gifts
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {giftCategories.map((cat) => (
              <Link
                key={cat.slug}
                href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                className="group rounded-2xl border border-[#C5A46D]/40 bg-[#F8F5EF] p-5 flex flex-col justify-between gap-3 shadow-xs hover:shadow-md hover:border-[#722F37]/50 transition-all"
              >
                <div className="space-y-2">
                  <h3 className="font-serif text-xl font-semibold text-[#172A40] group-hover:text-[#722F37] transition-colors">
                    {cat.name}
                  </h3>
                  {cat.description && (
                    <p className="text-xs text-[#292929]/80 leading-relaxed">
                      {cat.description}
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#722F37] pt-1">
                  <span>Explore {cat.name}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Curated Shringar Combos Strip */}
        {combos.length > 0 && (
          <section aria-label="Gift-Ready Shringar Combos" className="space-y-5">
            <div className="flex items-end justify-between gap-4 border-b border-[#C5A46D]/35 pb-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#722F37]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Ready-to-Gift Ensembles</span>
                </span>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#172A40] mt-1">
                  Complete Shringar Combos
                </h2>
              </div>
              <Link
                href="/combos"
                className="text-xs sm:text-sm font-semibold text-[#722F37] hover:text-[#172A40] underline underline-offset-4 decoration-[#C5A46D]"
              >
                View All Combos
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {combos.slice(0, 3).map((combo) => (
                <Link
                  key={combo.id}
                  href={`/combos?highlight=${encodeURIComponent(combo.id)}`}
                  className="group rounded-2xl border border-[#C5A46D]/40 bg-[#F8F5EF] overflow-hidden shadow-xs hover:shadow-md transition-all"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-white">
                    {combo.image_url ? (
                      <img
                        src={combo.image_url}
                        alt={combo.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[#292929]/50">
                        Shringar Combo
                      </div>
                    )}
                  </div>
                  <div className="p-4 space-y-1">
                    <h3 className="font-serif text-lg font-semibold text-[#172A40] group-hover:text-[#722F37] transition-colors">
                      {combo.title}
                    </h3>
                    {combo.subtitle && (
                      <p className="text-xs text-[#292929]/75 line-clamp-2">
                        {combo.subtitle}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Gift-Curated Products Grid */}
        <section aria-label="Gift-Curated Products" className="space-y-5">
          <div className="flex items-end justify-between gap-4 border-b border-[#C5A46D]/35 pb-3">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#172A40]">
                Handpicked Offerings for Gifting
              </h2>
              <p className="text-xs sm:text-sm text-[#292929]/75 mt-1">
                Ideal for Janmashtami, housewarmings, temple seva, and auspicious occasions.
              </p>
            </div>
            <Link
              href="/shop"
              className="text-xs sm:text-sm font-semibold text-[#722F37] hover:text-[#172A40] underline underline-offset-4 decoration-[#C5A46D] shrink-0"
            >
              Browse Full Store
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {displayProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categoryName={
                  product.category_id ? categoryMap.get(product.category_id) : undefined
                }
              />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
