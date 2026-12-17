"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Sparkles, X } from "lucide-react";
import type { Category, Product } from "@/lib/store";

interface ExploreCollectionsSectionProps {
  categories?: Category[];
  products?: Product[];
}

interface SubcategoryItem {
  id: string;
  name: string;
  slug: string;
  href: string;
  imageUrl: string | null;
}

interface ResolvedMainCategoryCard {
  id: string;
  name: string;
  slug: string;
  description: string;
  href: string;
  imageUrl: string;
  fallbackImage: string;
  subcategories: SubcategoryItem[];
}

function isUsableImageUrl(url?: string | null): url is string {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.includes("default-category.svg")) return false;
  return true;
}

function getFallbackCategoryImage(slug?: string, name?: string): string {
  const s = `${slug || ""} ${name || ""}`.toLowerCase();
  if (s.includes("poshak") || s.includes("vastra") || s.includes("dress")) {
    return "/images/mathura-poshak-campaign.jpg";
  }
  if (
    s.includes("sringar") ||
    s.includes("shringar") ||
    s.includes("mukut") ||
    s.includes("bansuri")
  ) {
    return "/images/hero-flute.jpg";
  }
  if (
    s.includes("mandir") ||
    s.includes("thali") ||
    s.includes("pooja") ||
    s.includes("puja")
  ) {
    return "/images/preview-thali.jpg";
  }
  if (s.includes("jhula") || s.includes("singhasan") || s.includes("toy")) {
    return "/images/preview-murti.jpg";
  }
  return "/images/temple-atmosphere.jpg";
}

function buildDynamicCategoryCards(
  categories: Category[],
  products: Product[]
): ResolvedMainCategoryCard[] {
  const activeCategories = (Array.isArray(categories) ? categories : []).filter(
    (c) => c && c.is_active !== false && c.show_on_homepage !== false
  );
  const activeProducts = (Array.isArray(products) ? products : []).filter(
    (p) => p && p.is_active !== false
  );

  const rootCategories = activeCategories
    .filter((c) => !c.parent_id)
    .sort((a, b) => {
      const orderDiff = (a.display_order ?? 0) - (b.display_order ?? 0);
      return orderDiff !== 0 ? orderDiff : a.name.localeCompare(b.name);
    });

  return rootCategories.map((root) => {
    const directSubs = activeCategories
      .filter((c) => c.parent_id === root.id)
      .sort((a, b) => {
        const orderDiff = (a.display_order ?? 0) - (b.display_order ?? 0);
        return orderDiff !== 0 ? orderDiff : a.name.localeCompare(b.name);
      });

    const descendantIds = new Set<string>([root.id]);
    for (const sub of directSubs) {
      descendantIds.add(sub.id);
    }
    for (const child of activeCategories) {
      if (child.parent_id && descendantIds.has(child.parent_id)) {
        descendantIds.add(child.id);
      }
    }

    const fallbackImage = getFallbackCategoryImage(root.slug, root.name);
    const repProduct = activeProducts.find(
      (prod) =>
        isUsableImageUrl(prod.image_url) &&
        ((prod.category_id && descendantIds.has(prod.category_id)) ||
          (prod.subcategory_id && descendantIds.has(prod.subcategory_id)) ||
          (prod.sub_subcategory_id && descendantIds.has(prod.sub_subcategory_id)))
    );

    const imageUrl = isUsableImageUrl(root.image_url)
      ? root.image_url
      : repProduct && isUsableImageUrl(repProduct.image_url)
        ? repProduct.image_url
        : fallbackImage;

    return {
      id: root.id,
      name: root.name,
      slug: root.slug,
      description:
        root.description?.trim() ||
        `Explore our handcrafted ${root.name} pieces curated for Thakur Ji & your home temple.`,
      href: `/shop?category=${encodeURIComponent(root.slug)}`,
      imageUrl,
      fallbackImage,
      subcategories: directSubs.map((sub) => {
        const subRepProduct = activeProducts.find(
          (prod) =>
            isUsableImageUrl(prod.image_url) &&
            (prod.category_id === sub.id ||
              prod.subcategory_id === sub.id ||
              prod.sub_subcategory_id === sub.id)
        );
        const subThumb = isUsableImageUrl(sub.image_url)
          ? sub.image_url
          : subRepProduct && isUsableImageUrl(subRepProduct.image_url)
            ? subRepProduct.image_url
            : null;
        return {
          id: sub.id,
          name: sub.name,
          slug: sub.slug,
          href: `/shop?category=${encodeURIComponent(sub.slug)}`,
          imageUrl: subThumb,
        };
      }),
    };
  });
}

function MandalaWatermark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <g stroke="#B87A24" strokeWidth="1">
        <circle cx="120" cy="120" r="108" strokeDasharray="4 4" />
        <circle cx="120" cy="120" r="88" />
        <circle cx="120" cy="120" r="64" strokeDasharray="3 5" />
        <circle cx="120" cy="120" r="38" />
        <circle cx="120" cy="120" r="16" />
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 120 120)`}>
            <path d="M120 14 Q134 48 120 82 Q106 48 120 14 Z" />
            <path d="M120 82 Q128 100 120 116 Q112 100 120 82 Z" />
            <circle cx="120" cy="10" r="2.2" fill="#B87A24" />
          </g>
        ))}
      </g>
    </svg>
  );
}

function CategoryOvalButton({
  item,
  onSelect,
  isOrphanMobile = false,
}: {
  item: ResolvedMainCategoryCard;
  onSelect: (item: ResolvedMainCategoryCard) => void;
  isOrphanMobile?: boolean;
}) {
  const [imgSrc, setImgSrc] = useState(item.imageUrl);

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      aria-haspopup="dialog"
      aria-label={`Open ${item.name} collection`}
      className={`group flex flex-col items-center w-full max-w-[152px] sm:max-w-none lg:flex-1 lg:min-w-0 lg:max-w-[172px] py-1 cursor-pointer transition-transform duration-300 ease-out hover:-translate-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#805232] rounded-3xl ${
        isOrphanMobile
          ? "col-span-2 justify-self-center sm:col-span-1 sm:justify-self-auto lg:col-span-1 lg:justify-self-auto"
          : ""
      }`}
    >
      <div className="relative w-28 h-36 min-[400px]:w-32 min-[400px]:h-44 lg:w-32 lg:h-44 xl:w-36 xl:h-52 rounded-full border-[5px] border-[#805232]/50 group-hover:border-[#326080] group-hover:ring-4 group-hover:ring-[#B5D2E6]/60 overflow-hidden shadow-md group-hover:shadow-[0_18px_36px_-10px_rgba(50,96,128,0.28)] transition-all duration-300 ease-out bg-[#FFF1E7]">
        <Image
          src={imgSrc}
          alt={item.name}
          fill
          sizes="(max-width: 1024px) 128px, 160px"
          unoptimized={
            imgSrc.startsWith("http") ||
            imgSrc.startsWith("blob:") ||
            imgSrc.startsWith("data:")
          }
          onError={() => {
            if (imgSrc !== item.fallbackImage) {
              setImgSrc(item.fallbackImage);
            }
          }}
          className="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/45"
        />
      </div>

      <h3 className="mt-3 font-serif text-sm min-[400px]:text-base lg:text-base xl:text-[17px] font-medium text-[#1E2E3B] group-hover:text-[#326080] transition-colors duration-200 text-center leading-snug max-w-full px-1 truncate">
        {item.name}
      </h3>
    </button>
  );
}

function CategoryPopupModal({
  category,
  onClose,
}: {
  category: ResolvedMainCategoryCard | null;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [headerImgSrc, setHeaderImgSrc] = useState<string>("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (category) {
      setHeaderImgSrc(category.imageUrl);
    }
  }, [category]);

  useEffect(() => {
    if (!category) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [category, onClose]);

  if (!mounted || !category) {
    return null;
  }

  const hasSubs = category.subcategories.length > 0;
  const displayImg = headerImgSrc || category.imageUrl;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-[#805232]/30 bg-[#FFF1E7] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 slide-in-from-bottom-2 duration-200 ease-out"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-7 py-5 border-b border-[#B5D2E6] bg-[#FFF1E7]/80 shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative h-16 w-12 sm:h-20 sm:w-14 rounded-full border-2 border-[#805232] overflow-hidden bg-white shadow-sm shrink-0">
              <Image
                src={displayImg}
                alt={category.name}
                fill
                sizes="64px"
                unoptimized={
                  displayImg.startsWith("http") ||
                  displayImg.startsWith("blob:") ||
                  displayImg.startsWith("data:")
                }
                onError={() => {
                  if (displayImg !== category.fallbackImage) {
                    setHeaderImgSrc(category.fallbackImage);
                  }
                }}
                className="object-cover object-center"
              />
            </div>

            <div className="min-w-0">
              <p className="text-[10px] font-sans font-semibold uppercase tracking-[0.2em] text-[#805232]">
                Sacred Collection
              </p>
              <h3
                id="category-modal-title"
                className="font-serif text-2xl sm:text-3xl font-medium text-[#1E2E3B] leading-tight truncate"
              >
                {category.name}
              </h3>
              <p className="text-xs sm:text-sm text-[#5A4638] font-sans mt-1 line-clamp-2">
                {category.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${category.name} popup`}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#B5D2E6] bg-[#FFF1E7] text-[#1E2E3B] hover:border-[#326080] hover:text-[#326080] transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#805232]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body: Subcategories Grid or Empty-Subcategory Preview */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 [scrollbar-width:thin] [scrollbar-color:#805232_transparent]">
          {hasSubs ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-sans font-semibold uppercase tracking-[0.18em] text-[#805232]">
                  Browse {category.name} Subcategories ({category.subcategories.length})
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3">
                {category.subcategories.map((sub) => (
                  <Link
                    key={sub.id}
                    href={sub.href}
                    onClick={onClose}
                    className="group/sub flex items-center justify-between gap-2.5 rounded-xl border border-[#B5D2E6] bg-[#FFF1E7]/70 hover:bg-[#B5D2E6] hover:border-[#326080]/50 px-3 py-2.5 transition-all duration-150 hover:-translate-y-0.5 shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {sub.imageUrl ? (
                        <div className="relative h-9 w-9 rounded-full overflow-hidden border border-[#805232]/50 bg-white shrink-0">
                          <Image
                            src={sub.imageUrl}
                            alt={sub.name}
                            fill
                            sizes="36px"
                            unoptimized={
                              sub.imageUrl.startsWith("http") ||
                              sub.imageUrl.startsWith("blob:") ||
                              sub.imageUrl.startsWith("data:")
                            }
                            className="object-cover object-center"
                          />
                        </div>
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF1E7] border border-[#805232]/40 text-[#805232] shrink-0">
                          <Sparkles className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span className="text-xs sm:text-[13px] font-sans font-medium text-[#1E2E3B] group-hover/sub:text-[#326080] transition-colors truncate">
                        {sub.name}
                      </span>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[#805232] opacity-60 group-hover/sub:opacity-100 group-hover/sub:text-[#326080] group-hover/sub:translate-x-0.5 transition-all shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#B5D2E6] bg-[#FFF1E7]/70 p-6 text-center space-y-2">
              <Sparkles className="h-6 w-6 text-[#805232] mx-auto" />
              <p className="font-serif text-lg font-medium text-[#1E2E3B]">
                Curated {category.name} Collection
              </p>
              <p className="text-xs sm:text-sm text-[#5A4638] font-sans max-w-md mx-auto">
                Discover every handcrafted piece in our {category.name} showcase on the collection page.
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer CTA */}
        <div className="px-5 sm:px-7 py-4 border-t border-[#B5D2E6] bg-[#FFF1E7] shrink-0">
          <Link
            href={category.href}
            onClick={onClose}
            className="flex items-center justify-center gap-2 w-full rounded-xl bg-[#326080] hover:bg-[#244861] text-white text-xs sm:text-sm font-sans font-semibold uppercase tracking-wider py-3.5 px-5 transition-colors shadow-sm"
          >
            <span>
              {hasSubs
                ? `View All ${category.name}`
                : `Explore ${category.name} Collection`}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function ExploreCollectionsSection({
  categories = [],
  products = [],
}: ExploreCollectionsSectionProps) {
  const mainCategories = useMemo(
    () => buildDynamicCategoryCards(categories, products),
    [categories, products]
  );

  const [selectedCategory, setSelectedCategory] =
    useState<ResolvedMainCategoryCard | null>(null);

  if (mainCategories.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Explore Our Sacred Collections"
      className="relative w-full overflow-hidden bg-[#B5D2E6]/25 border-y border-[#B5D2E6]/60 py-12 sm:py-16 lg:py-20"
    >
      {/* Decorative Mandala Watermarks */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <MandalaWatermark className="absolute -top-20 -left-20 h-72 w-72 sm:h-96 sm:w-96 opacity-[0.06]" />
        <MandalaWatermark className="absolute -bottom-24 -right-20 h-80 w-80 sm:h-[26rem] sm:w-[26rem] opacity-[0.06]" />
      </div>

      <div className="relative z-10 container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Editorial Heading */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#805232] font-semibold font-sans mb-2">
            Explore Our Collections
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-[2.5rem] font-medium tracking-tight text-[#1E2E3B] leading-tight">
            Explore Our Sacred Collections
          </h2>
          <p className="mt-2.5 text-xs sm:text-sm text-[#5A4638] font-sans">
            Click any collection to explore handcrafted subcategories for Thakur Ji &amp; your home temple.
          </p>
        </div>

        {/* Desktop Single Horizontal Row / Mobile Balanced Responsive Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:flex lg:items-start lg:justify-center gap-4 sm:gap-5 lg:gap-4 xl:gap-6 justify-items-center">
          {mainCategories.map((item, idx) => {
            const isOrphanMobile =
              mainCategories.length % 2 === 1 && idx === mainCategories.length - 1;
            return (
              <CategoryOvalButton
                key={item.id}
                item={item}
                onSelect={setSelectedCategory}
                isOrphanMobile={isOrphanMobile}
              />
            );
          })}
        </div>
      </div>

      {/* Portal Popup Modal */}
      <CategoryPopupModal
        category={selectedCategory}
        onClose={() => setSelectedCategory(null)}
      />
    </section>
  );
}
