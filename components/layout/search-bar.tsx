"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X, Package, Layers, AlertCircle, RotateCw } from "lucide-react";
import { SkeletonImage } from "@/components/ui/skeleton-image";
import { SearchDropdownSkeleton } from "@/components/skeletons/storefront-skeletons";
import { useDelayedLoading } from "@/components/ui/use-delayed-loading";
import { useI18n } from "@/lib/i18n/client";

interface SearchBarProps {
  isMobile?: boolean;
  autoFocus?: boolean;
  onNavigate?: () => void;
}

interface SearchProduct {
  id: string;
  slug: string;
  name: string;
  sku?: string | null;
  base_price: number;
  compare_at_price?: number | null;
  image_url?: string | null;
  category?: { id: string; name: string; slug: string } | null;
}

interface SearchCategory {
  id: string;
  name: string;
  slug: string;
  is_active?: boolean;
}

const PLACEHOLDERS = ["Search sacred idols & diyas", "Search by category or SKU"];

export function SearchBar({ isMobile = false, autoFocus = false, onNavigate }: SearchBarProps) {
  const router = useRouter();
  const { t } = useI18n();
  const placeholders = [t("search.placeholder1"), t("search.placeholder2")];
  const [query, setQuery] = useState("");
  const [isFocused, setIsFocused] = useState(autoFocus);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isFading, setIsFading] = useState(false);
  const [products, setProducts] = useState<SearchProduct[]>([]);
  const [categories, setCategories] = useState<SearchCategory[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const showDelayedSkeleton = useDelayedLoading(isSearching, 120);

  useEffect(() => {
    if (autoFocus) {
      const id = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [autoFocus]);

  // Dynamic rotating placeholder
  useEffect(() => {
    if (isFocused || query) return;

    const interval = setInterval(() => {
      setIsFading(true);
      setTimeout(() => {
        setPlaceholderIndex((prev) => (prev + 1) % 2);
        setIsFading(false);
      }, 250);
    }, 3200);

    return () => clearInterval(interval);
  }, [isFocused, query]);

  // Load active categories once on first focus for instant category matching
  useEffect(() => {
    if (!isFocused || categories.length > 0) return;
    const controller = new AbortController();

    fetch("/api/categories", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((json) => {
        const rows = Array.isArray(json?.categories)
          ? json.categories
          : Array.isArray(json?.data)
            ? json.data
            : Array.isArray(json)
              ? json
              : [];
        setCategories(rows.filter((c: SearchCategory) => c.is_active !== false));
      })
      .catch(() => {
        // Non-fatal fallback: shop route handles category search directly
      });

    return () => controller.abort();
  }, [isFocused, categories.length]);

  const executeProductSearch = useCallback(async (searchText: string, signal?: AbortSignal) => {
    setIsSearching(true);
    setSearchError(null);

    try {
      const params = new URLSearchParams({ q: searchText, pageSize: "6" });
      const res = await fetch(`/api/products?${params.toString()}`, {
        signal,
        headers: { Accept: "application/json" },
      });

      if (!res.ok) {
        throw new Error(`Catalog returned HTTP ${res.status}`);
      }

      const json = await res.json();
      const items = Array.isArray(json?.products)
        ? json.products
        : Array.isArray(json?.data)
          ? json.data
          : [];
      setProducts(items);
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      setProducts([]);
      setSearchError(err?.message || "Unable to search products right now.");
    } finally {
      if (!signal?.aborted) {
        setIsSearching(false);
      }
    }
  }, []);

  // Debounced live product search against Supabase-backed /api/products
  useEffect(() => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void executeProductSearch(trimmedQuery, controller.signal);
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, executeProductSearch]);

  // Click outside listener to close search dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsFocused(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const trimmed = query.trim().toLowerCase();
  const visibleProducts = trimmed ? products : [];

  const matchedCategories = trimmed
    ? categories
        .filter(
          (c) =>
            c.name?.toLowerCase().includes(trimmed) ||
            c.slug?.toLowerCase().includes(trimmed)
        )
        .slice(0, 4)
    : [];

  const hasResults = visibleProducts.length > 0 || matchedCategories.length > 0;
  const showDropdown = isFocused && trimmed.length > 0;

  const handleItemClick = () => {
    setIsFocused(false);
    setQuery("");
    setProducts([]);
    setSearchError(null);
    onNavigate?.();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    const destination = `/shop?q=${encodeURIComponent(query.trim())}`;
    setIsFocused(false);
    onNavigate?.();
    router.push(destination);
  };

  return (
    <div
      ref={containerRef}
      className={`relative z-[60] font-sans ${isMobile ? "w-full" : "w-full"}`}
    >
      {/* Search Input Container */}
      <form
        onSubmit={handleSubmit}
        className={`relative flex items-center w-full h-10 px-3.5 rounded-full border transition-all duration-200 ${
          isFocused
            ? "border-[#9E2A47] bg-white ring-2 ring-[#9E2A47]/15 shadow-sm"
            : "border-[#E6D8C0] bg-white hover:bg-[#FFFFFF] hover:border-[#9E2A47]/40 shadow-2xs"
        }`}
      >
        <Search className="h-4 w-4 text-[#261A14] shrink-0" aria-hidden="true" />

        {/* Text Input with Dynamic Animated Rotating Placeholder */}
        <div className="relative flex-1 h-full mx-2 flex items-center overflow-hidden">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              if (!val.trim()) {
                setProducts([]);
                setSearchError(null);
                setIsSearching(false);
              }
            }}
            onFocus={() => setIsFocused(true)}
            aria-label="Search products and categories"
            className="w-full h-full bg-transparent text-sm text-[#2C1810] placeholder-transparent font-normal focus:outline-none"
          />

          {/* Animated Rotating Placeholder overlay when input is empty */}
          {!query && (
            <span
              className={`pointer-events-none absolute left-0 text-xs sm:text-sm text-[#261A14]/80 font-normal transition-all duration-250 ${
                isFading ? "opacity-0 -translate-y-1.5" : "opacity-100 translate-y-0"
              }`}
            >
              {placeholders[placeholderIndex]}
            </span>
          )}
        </div>

        {/* Clear Button */}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setProducts([]);
              setSearchError(null);
              setIsSearching(false);
            }}
            aria-label="Clear search query"
            className="p-1 rounded-full text-[#261A14] hover:text-[#2C1810] hover:bg-[#E6D8C0]/50 transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </form>

      {/* Live Search Results Dropdown */}
      {showDropdown && (
        <div className="absolute top-full left-0 right-0 mt-2 z-[70] bg-[#FFFDF8] border border-[#E6D8C0] rounded-2xl shadow-xl overflow-hidden p-3 animate-in fade-in-50 slide-in-from-top-1 duration-150 max-h-[75vh] overflow-y-auto font-sans">
          {isSearching ? (
            showDelayedSkeleton ? (
              <SearchDropdownSkeleton />
            ) : (
              <div className="min-h-[120px]" aria-busy="true" aria-label={t("search.searchingCatalog")} />
            )
          ) : searchError ? (
            <div className="py-5 px-4 text-center space-y-2.5">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertCircle className="h-4 w-4" />
              </div>
              <p className="text-xs font-medium text-[#2C1810]">{searchError}</p>
              <button
                type="button"
                onClick={() => void executeProductSearch(query.trim())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6D8C0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#9E2A47] hover:bg-[#E6D8C0] transition-colors cursor-pointer"
              >
                <RotateCw className="h-3 w-3" />
                <span>{t("common.retry")}</span>
              </button>
            </div>
          ) : hasResults ? (
            <div className="space-y-4">
              {/* Category Search Results */}
              {matchedCategories.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium tracking-wider uppercase text-[#9E2A47]">
                    <Layers className="h-3.5 w-3.5" />
                    <span>{t("search.categoriesHeading")}</span>
                  </div>
                  <div className="mt-1 space-y-1">
                    {matchedCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                        onClick={handleItemClick}
                        className="group flex items-center justify-between p-2 rounded-xl text-xs text-[#2C1810] hover:bg-[#E6D8C0] transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[#9E2A47]">→</span>
                          <span className="font-medium text-sm group-hover:text-[#2C1810] transition-colors">
                            {cat.name}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#261A14] bg-[#E6D8C0]/40 px-2 py-0.5 rounded-full font-normal">
                          Browse Collection
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Product Search Results */}
              {visibleProducts.length > 0 && (
                <div>
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium tracking-wider uppercase text-[#9E2A47]">
                    <span className="inline-flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5" />
                      <span>{t("search.productsHeading")} ({visibleProducts.length})</span>
                    </span>
                    <Link
                      href={`/shop?q=${encodeURIComponent(query.trim())}`}
                      onClick={handleItemClick}
                      className="text-[11px] font-semibold underline hover:text-[#9E2A47]"
                    >
                      {t("header.viewAll")}
                    </Link>
                  </div>
                  <div className="mt-1 space-y-1">
                    {visibleProducts.map((prod) => {
                      const primaryImg = prod.image_url || null;
                      const catName = prod.category?.name || null;

                      return (
                        <Link
                          key={prod.id}
                          href={`/shop/product/${prod.slug}`}
                          onClick={handleItemClick}
                          className="group flex items-center justify-between p-2 rounded-xl text-xs text-[#2C1810] hover:bg-[#E6D8C0] transition-colors gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative h-10 w-10 rounded-lg overflow-hidden shrink-0 bg-[#E6D8C0] border border-[#E6D8C0]/60 flex items-center justify-center">
                              {primaryImg ? (
                                <SkeletonImage
                                  src={primaryImg}
                                  alt={prod.name}
                                  fill
                                  className="object-cover"
                                  sizes="40px"
                                />
                              ) : (
                                <Package className="h-4 w-4 text-[#9E2A47]" />
                              )}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="font-medium text-sm text-[#2C1810] group-hover:text-[#2C1810] transition-colors truncate">
                                {prod.name}
                              </span>
                              <div className="flex items-center gap-2 text-[11px] text-[#261A14]">
                                {catName && (
                                  <span className="text-[#9E2A47] font-medium">{catName}</span>
                                )}
                                {prod.sku && (
                                  <>
                                    {catName && <span>•</span>}
                                    <span className="font-mono text-[10px]">{prod.sku}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col items-end shrink-0">
                            <span className="font-semibold text-xs text-[#2C1810]">
                              ₹{Number(prod.base_price || 0).toLocaleString("en-IN")}
                            </span>
                            {prod.compare_at_price && prod.compare_at_price > prod.base_price && (
                              <span className="text-[10px] text-muted-foreground line-through">
                                ₹{Number(prod.compare_at_price).toLocaleString("en-IN")}
                              </span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-6 px-4 text-center">
              <p className="text-sm font-medium text-[#2C1810]">No active products found</p>
              <p className="text-xs text-[#261A14] mt-1 font-normal">
                No items or categories matching &ldquo;{query}&rdquo;
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
