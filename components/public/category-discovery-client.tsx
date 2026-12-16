"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Sparkles,
  Compass,
  Search,
  X,
  FolderTree,
  Filter,
  DollarSign,
  FilterX,
  Layers,
  ArrowUpDown,
  ShoppingBag,
} from "lucide-react";
import type { Category } from "@/lib/data/homepage";
import type { Product } from "@/lib/store";
import { ProductCard } from "@/components/ui/product-card";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

interface CategoryDiscoveryClientProps {
  categories: Category[];
  products: Product[];
}

const PRICE_PRESETS = [
  { label: "Under ₹1,000", min: 0, max: 1000 },
  { label: "₹1,000 – ₹3,000", min: 1000, max: 3000 },
  { label: "₹3,000 – ₹5,000", min: 3000, max: 5000 },
  { label: "Above ₹5,000", min: 5000, max: 50000 },
];

export function CategoryDiscoveryClient({
  categories = [],
  products = [],
}: CategoryDiscoveryClientProps) {
  const router = useRouter();

  // Top Tabs: all, main, sub
  const [activeTab, setActiveTab] = useState<"all" | "main" | "sub">("all");

  // Filter & Search states
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "in-stock" | "out-of-stock">("all");
  const [pricePreset, setPricePreset] = useState<string | null>(null);
  const [minPrice, setMinPrice] = useState<number | null>(null);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc" | "newest">("featured");

  // Expandable Category Sidebar state
  const [sidebarExpanded, setSidebarExpanded] = useState<Record<string, boolean>>({});
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Group root & subcategories
  const rootCategories = useMemo(
    () => categories.filter((c) => !c.parent_id && c.is_active),
    [categories]
  );
  const subCategories = useMemo(
    () => categories.filter((c) => Boolean(c.parent_id) && c.is_active),
    [categories]
  );

  const getSubcategories = (parentId: string) =>
    categories.filter((c) => c.parent_id === parentId && c.is_active);

  const toggleSidebarExpand = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSidebarExpanded((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Map category IDs to names for ProductCard labels
  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  // Handle category selection
  const handleSelectCategory = (slug: string | null) => {
    setSelectedCategorySlug(slug);
    setMobileFilterOpen(false);
  };

  // Clear all filters
  const handleClearFilters = () => {
    setSelectedCategorySlug(null);
    setSearchQuery("");
    setStockFilter("all");
    setPricePreset(null);
    setMinPrice(null);
    setMaxPrice(null);
    setSortBy("featured");
    setActiveTab("all");
  };

  const hasActiveFilters = Boolean(
    selectedCategorySlug ||
    searchQuery ||
    stockFilter !== "all" ||
    minPrice !== null ||
    maxPrice !== null ||
    activeTab !== "all"
  );

  // Dynamic Product Filtering & Sorting
  const filteredProducts = useMemo(() => {
    let result = [...products];

    // 1. Category Tab / Hierarchy Filtering
    if (selectedCategorySlug) {
      const selectedCat = categories.find((c) => c.slug === selectedCategorySlug);
      if (selectedCat) {
        // Collect selected category ID and all its child subcategory IDs
        const childIds = new Set<string>();
        childIds.add(selectedCat.id);
        const findDescendants = (parentId: string) => {
          categories.filter((c) => c.parent_id === parentId).forEach((child) => {
            childIds.add(child.id);
            findDescendants(child.id);
          });
        };
        findDescendants(selectedCat.id);

        result = result.filter(
          (p) =>
            (p.category_id && childIds.has(p.category_id)) ||
            ((p as any).subcategory_id && childIds.has((p as any).subcategory_id)) ||
            ((p as any).sub_subcategory_id && childIds.has((p as any).sub_subcategory_id))
        );
      }
    } else if (activeTab === "main") {
      // Products belonging to root categories or their children
      const rootIds = new Set(rootCategories.map((r) => r.id));
      result = result.filter((p) => p.category_id && rootIds.has(p.category_id));
    } else if (activeTab === "sub") {
      // Products belonging directly to subcategories or their child sub-subcategories
      const subIds = new Set(subCategories.map((s) => s.id));
      result = result.filter(
        (p) =>
          ((p as any).subcategory_id && subIds.has((p as any).subcategory_id)) ||
          ((p as any).sub_subcategory_id && subIds.has((p as any).sub_subcategory_id)) ||
          (p.category_id && subIds.has(p.category_id))
      );
    }

    // 2. Search Query Filtering
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q)
      );
    }

    // 3. Stock Availability Filtering
    if (stockFilter === "in-stock") {
      result = result.filter((p) => p.stock_quantity > 0);
    } else if (stockFilter === "out-of-stock") {
      result = result.filter((p) => p.stock_quantity <= 0);
    }

    // 4. Price Range Filtering
    if (minPrice !== null) {
      result = result.filter((p) => p.base_price >= minPrice);
    }
    if (maxPrice !== null) {
      result = result.filter((p) => p.base_price <= maxPrice);
    }

    // 5. Sorting
    if (sortBy === "price-asc") {
      result.sort((a, b) => a.base_price - b.base_price);
    } else if (sortBy === "price-desc") {
      result.sort((a, b) => b.base_price - a.base_price);
    } else if (sortBy === "newest") {
      result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } else {
      // Featured: bestsellers first
      result.sort((a, b) => {
        if (a.is_featured_top_seller !== b.is_featured_top_seller) {
          return a.is_featured_top_seller ? -1 : 1;
        }
        return b.sold_count - a.sold_count;
      });
    }

    return result;
  }, [
    products,
    categories,
    selectedCategorySlug,
    activeTab,
    rootCategories,
    subCategories,
    searchQuery,
    stockFilter,
    minPrice,
    maxPrice,
    sortBy,
  ]);

  return (
    <div
      className={`min-h-screen ${
        isAmbientBgEnabled() ? "bg-transparent" : "bg-[#FFFFFF]"
      } py-8 sm:py-12 font-sans`}
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* HEADER AREA */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F8F3E9] border border-[#EAE2D5] px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#C99A32] mb-3">
            <Compass className="h-3.5 w-3.5" />
            <span>SACRED COLLECTIONS</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-tight text-[#29201D]">
            Sacred Categories & Offerings
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#776D64] font-normal leading-relaxed">
            Browse our complete sacred collection of handcrafted deity poshak, sringar, mandir decor, and spiritual essentials.
          </p>

          {/* 2. TOP CATEGORY TABS */}
          <div className="mt-6 inline-flex p-1 rounded-2xl bg-white border border-[#EAE2D5] shadow-xs">
            <button
              type="button"
              onClick={() => {
                setActiveTab("all");
                setSelectedCategorySlug(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "all" && !selectedCategorySlug
                  ? "bg-[#800020] text-white shadow-xs"
                  : "text-[#29201D]/80 hover:text-[#29201D] hover:bg-[#F8F3E9]"
              }`}
            >
              All Categories ({categories.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("main");
                setSelectedCategorySlug(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "main" && !selectedCategorySlug
                  ? "bg-[#800020] text-white shadow-xs"
                  : "text-[#29201D]/80 hover:text-[#29201D] hover:bg-[#F8F3E9]"
              }`}
            >
              Main Collections ({rootCategories.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("sub");
                setSelectedCategorySlug(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "sub" && !selectedCategorySlug
                  ? "bg-[#800020] text-white shadow-xs"
                  : "text-[#29201D]/80 hover:text-[#29201D] hover:bg-[#F8F3E9]"
              }`}
            >
              Subcategories ({subCategories.length})
            </button>
          </div>
        </div>

        {/* MOBILE FILTER TOGGLE BUTTON */}
        <div className="lg:hidden mb-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="flex-1 flex items-center justify-center gap-2 h-11 rounded-2xl bg-white border border-[#EAE2D5] text-xs font-bold text-[#29201D] shadow-2xs"
          >
            <Filter className="h-4 w-4 text-[#C99A32]" />
            <span>Filter Categories & Price</span>
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="h-11 px-4 rounded-2xl bg-[#F8F3E9] border border-[#EAE2D5] text-xs font-semibold text-[#B91C1C] flex items-center gap-1"
            >
              <FilterX className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* 1. TWO-COLUMN LAYOUT: Left (~28%) + Right (~72%) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* 3. LEFT SIDEBAR (Category Hierarchy & Product Filters) */}
          <aside className="hidden lg:block lg:col-span-3 space-y-6 sticky top-24">
            {/* Category Hierarchy Box */}
            <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#EAE2D5]">
                <div className="flex items-center gap-2">
                  <FolderTree className="h-4 w-4 text-[#C99A32]" />
                  <h3 className="font-serif text-base font-bold text-[#29201D]">
                    Category Hierarchy
                  </h3>
                </div>
                {selectedCategorySlug && (
                  <button
                    type="button"
                    onClick={() => handleSelectCategory(null)}
                    className="text-[11px] font-semibold text-[#C99A32] hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                )}
              </div>

              <div className="flex flex-col space-y-1 max-h-[340px] overflow-y-auto pr-1">
                {/* All Sacred Offerings button */}
                <button
                  type="button"
                  onClick={() => handleSelectCategory(null)}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                    selectedCategorySlug === null
                      ? "bg-[#800020] text-white shadow-2xs"
                      : "text-[#29201D] hover:bg-[#F8F3E9]"
                  }`}
                >
                  <span>All Sacred Offerings</span>
                  <span className="text-[11px] opacity-80">{products.length}</span>
                </button>

                {/* Root categories with expandable subcategories */}
                {rootCategories.map((cat) => {
                  const subcats = getSubcategories(cat.id);
                  const hasSubs = subcats.length > 0;
                  const isSelected = selectedCategorySlug === cat.slug;
                  const isExpanded = Boolean(sidebarExpanded[cat.id]);

                  return (
                    <div key={cat.id} className="flex flex-col pt-0.5">
                      <div
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                          isSelected
                            ? "bg-[#F8F3E9] text-[#C99A32] font-bold border border-[#EAE2D5]"
                            : "text-[#29201D] hover:bg-[#FFFFFF]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectCategory(cat.slug)}
                          className="flex-1 text-left truncate cursor-pointer hover:text-[#800020]"
                        >
                          {cat.name}
                        </button>

                        {hasSubs && (
                          <button
                            type="button"
                            onClick={(e) => toggleSidebarExpand(cat.id, e)}
                            className="p-1 rounded text-[#776D64] hover:text-[#800020] cursor-pointer ml-1"
                            aria-label={isExpanded ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                          >
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                isExpanded ? "rotate-180 text-[#C99A32]" : ""
                              }`}
                            />
                          </button>
                        )}
                      </div>

                      {/* Subcategories & Sub-subcategories */}
                      {hasSubs && isExpanded && (
                        <div className="pl-3.5 py-1 flex flex-col space-y-0.5 border-l-2 border-[#EAE2D5] ml-3 my-0.5">
                          {subcats.map((sub) => {
                            const isSubSelected = selectedCategorySlug === sub.slug;
                            const subSubcats = getSubcategories(sub.id);
                            const hasSubSubs = subSubcats.length > 0;
                            const isSubExpanded = Boolean(sidebarExpanded[sub.id]);

                            return (
                              <div key={sub.id} className="flex flex-col">
                                <div className="flex items-center justify-between">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectCategory(sub.slug)}
                                    className={`text-left py-1 px-2 rounded-lg text-[11px] font-medium transition-colors truncate cursor-pointer flex-1 ${
                                      isSubSelected
                                        ? "bg-[#800020] text-white font-semibold"
                                        : "text-[#776D64] hover:text-[#800020] hover:bg-[#F8F3E9]"
                                    }`}
                                  >
                                    {sub.name}
                                  </button>
                                  {hasSubSubs && (
                                    <button
                                      type="button"
                                      onClick={(e) => toggleSidebarExpand(sub.id, e)}
                                      className="p-1 rounded text-[#776D64] hover:text-[#800020] cursor-pointer"
                                      aria-label={isSubExpanded ? `Collapse ${sub.name}` : `Expand ${sub.name}`}
                                    >
                                      <ChevronDown
                                        className={`h-3 w-3 transition-transform duration-200 ${
                                          isSubExpanded ? "rotate-180 text-[#C99A32]" : ""
                                        }`}
                                      />
                                    </button>
                                  )}
                                </div>
                                {hasSubSubs && isSubExpanded && (
                                  <div className="pl-3 py-0.5 flex flex-col space-y-0.5 border-l-2 border-[#EAE2D5]/70 ml-2 my-0.5">
                                    {subSubcats.map((ssc) => {
                                      const isSscSelected = selectedCategorySlug === ssc.slug;
                                      return (
                                        <button
                                          key={ssc.id}
                                          type="button"
                                          onClick={() => handleSelectCategory(ssc.slug)}
                                          className={`text-left py-1 px-2 rounded-lg text-[10px] font-medium transition-colors truncate cursor-pointer ${
                                            isSscSelected
                                              ? "bg-[#800020] text-white font-semibold"
                                              : "text-[#776D64] hover:text-[#800020] hover:bg-[#F8F3E9]"
                                          }`}
                                        >
                                          • {ssc.name}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Additional Product Filters: Availability & Price Range */}
            <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 shadow-xs space-y-5">
              {/* Reset All Filters */}
              <div className="flex items-center justify-between pb-3 border-b border-[#EAE2D5]">
                <h3 className="font-serif text-base font-bold text-[#29201D]">
                  Filter Products
                </h3>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <FilterX className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Stock Availability */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-[#776D64]">
                  Availability
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStockFilter("all")}
                    className={`py-1.5 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      stockFilter === "all"
                        ? "bg-[#800020] text-white"
                        : "bg-[#FFFFFF] border border-[#EAE2D5] text-[#29201D] hover:bg-[#F8F3E9]"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter("in-stock")}
                    className={`py-1.5 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      stockFilter === "in-stock"
                        ? "bg-[#800020] text-white"
                        : "bg-[#FFFFFF] border border-[#EAE2D5] text-[#29201D] hover:bg-[#F8F3E9]"
                    }`}
                  >
                    In Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter("out-of-stock")}
                    className={`py-1.5 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      stockFilter === "out-of-stock"
                        ? "bg-[#800020] text-white"
                        : "bg-[#FFFFFF] border border-[#EAE2D5] text-[#29201D] hover:bg-[#F8F3E9]"
                    }`}
                  >
                    Sold Out
                  </button>
                </div>
              </div>

              {/* Price Range Presets */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#776D64]">
                    Price Range (₹)
                  </label>
                  {(minPrice !== null || maxPrice !== null) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMinPrice(null);
                        setMaxPrice(null);
                        setPricePreset(null);
                      }}
                      className="text-[11px] text-[#B91C1C] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {PRICE_PRESETS.map((preset) => {
                    const isActive = pricePreset === preset.label;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          if (isActive) {
                            setPricePreset(null);
                            setMinPrice(null);
                            setMaxPrice(null);
                          } else {
                            setPricePreset(preset.label);
                            setMinPrice(preset.min);
                            setMaxPrice(preset.max);
                          }
                        }}
                        className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold border text-center transition-all cursor-pointer truncate ${
                          isActive
                            ? "bg-[#800020] text-white border-[#C99A32] shadow-2xs"
                            : "border-[#EAE2D5] bg-[#FFFFFF] text-[#29201D] hover:bg-[#F8F3E9]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </aside>

          {/* 4. RIGHT SECTION: PRODUCT SEARCH, SORT & PRODUCT GRID (~72%) */}
          <main className="lg:col-span-9 w-full">
            {/* Top Toolbar: Search, Product Count & Sort Dropdown */}
            <div className="bg-white rounded-3xl border border-[#EAE2D5] p-4 sm:p-5 shadow-xs mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {/* Product Search Input */}
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#776D64] pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products by title, sku or tags..."
                  className="w-full h-10 pl-10 pr-9 rounded-2xl border border-[#EAE2D5] bg-[#FFFFFF] text-xs sm:text-sm text-[#29201D] placeholder:text-[#776D64]/80 focus:outline-hidden focus:border-[#C99A32] focus:bg-white shadow-2xs transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#776D64] hover:text-[#29201D] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Right: Product Count & Sort Dropdown */}
              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                <span className="text-xs font-bold text-[#776D64]">
                  {filteredProducts.length} {filteredProducts.length === 1 ? "Product" : "Products"}
                </span>

                <div className="flex items-center gap-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-[#776D64]" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="h-10 px-3 rounded-xl border border-[#EAE2D5] bg-[#FFFFFF] text-xs font-semibold text-[#29201D] focus:border-[#C99A32] focus:outline-hidden cursor-pointer"
                  >
                    <option value="featured">Featured & Best Sellers</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="newest">Newest Arrivals</option>
                  </select>
                </div>
              </div>
            </div>

            {/* PRODUCT GRID: 3-4 columns on desktop, 2-3 on tablet, 2 on mobile */}
            {filteredProducts.length === 0 ? (
              <div className="rounded-3xl border border-[#EAE2D5] bg-white p-12 text-center shadow-xs">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#F8F3E9] text-[#C99A32]">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="font-serif text-xl font-medium text-[#29201D]">
                  No Sacred Products Found
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-[#776D64] max-w-sm mx-auto">
                  We couldn&apos;t find any offerings matching your current filter criteria. Try resetting your search or filters.
                </p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-6 inline-flex items-center justify-center h-10 px-5 rounded-xl bg-[#800020] text-xs font-semibold text-white hover:bg-[#5B1025] transition-colors shadow-sm cursor-pointer"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
                {filteredProducts.map((product) => {
                  const catName = product.sub_subcategory_id
                    ? categoryMap.get(product.sub_subcategory_id)
                    : product.subcategory_id
                    ? categoryMap.get(product.subcategory_id)
                    : product.category_id
                    ? categoryMap.get(product.category_id)
                    : undefined;
                  return (
                    <ProductCard
                      key={product.id}
                      product={{
                        id: product.id,
                        slug: product.slug,
                        name: product.name,
                        base_price: product.base_price,
                        compare_at_price: product.compare_at_price,
                        image_url: product.image_url,
                        stock_quantity: product.stock_quantity,
                      }}
                      categoryName={catName}
                      className="bg-white rounded-2xl border border-[#EAE2D5] shadow-xs hover:border-[#C99A32]/60 hover:shadow-md transition-all duration-300"
                    />
                  );
                })}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* MOBILE FILTER MODAL DRAWER */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="ml-auto w-full max-w-xs h-full bg-white p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-[#EAE2D5]">
                <h3 className="font-serif text-lg font-bold text-[#29201D]">
                  Filter Catalog
                </h3>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="p-1 rounded-full text-[#776D64]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Categories */}
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#776D64] block mb-2">
                  Categories
                </span>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => handleSelectCategory(null)}
                    className={`w-full text-left py-1.5 px-2 rounded-lg text-xs font-semibold ${
                      selectedCategorySlug === null
                        ? "bg-[#800020] text-white"
                        : "text-[#29201D] hover:bg-[#F8F3E9]"
                    }`}
                  >
                    All Sacred Offerings
                  </button>
                  {rootCategories.map((c) => {
                    const subcats = getSubcategories(c.id);
                    return (
                      <div key={c.id} className="flex flex-col space-y-0.5">
                        <button
                          type="button"
                          onClick={() => handleSelectCategory(c.slug)}
                          className={`w-full text-left py-1.5 px-2 rounded-lg text-xs font-semibold ${
                            selectedCategorySlug === c.slug
                              ? "bg-[#800020] text-white"
                              : "text-[#29201D] hover:bg-[#F8F3E9]"
                          }`}
                        >
                          {c.name}
                        </button>
                        {subcats.length > 0 && (
                          <div className="pl-3 flex flex-col space-y-0.5 border-l border-[#EAE2D5] ml-2">
                            {subcats.map((sub) => {
                              const subSubs = getSubcategories(sub.id);
                              return (
                                <div key={sub.id} className="flex flex-col space-y-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectCategory(sub.slug)}
                                    className={`w-full text-left py-1 px-2 rounded-lg text-[11px] font-medium ${
                                      selectedCategorySlug === sub.slug
                                        ? "bg-[#800020] text-white"
                                        : "text-[#776D64] hover:bg-[#F8F3E9]"
                                    }`}
                                  >
                                    {sub.name}
                                  </button>
                                  {subSubs.length > 0 && (
                                    <div className="pl-2.5 flex flex-col space-y-0.5 border-l border-[#EAE2D5]/60 ml-2">
                                      {subSubs.map((ssc) => (
                                        <button
                                          key={ssc.id}
                                          type="button"
                                          onClick={() => handleSelectCategory(ssc.slug)}
                                          className={`w-full text-left py-0.5 px-2 rounded-lg text-[10px] ${
                                            selectedCategorySlug === ssc.slug
                                              ? "bg-[#800020] text-white"
                                              : "text-[#776D64]/90 hover:bg-[#F8F3E9]"
                                          }`}
                                        >
                                          • {ssc.name}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Stock */}
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#776D64] block mb-2">
                  Availability
                </span>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => setStockFilter("all")}
                    className={`py-1 text-xs rounded-lg font-semibold ${
                      stockFilter === "all" ? "bg-[#800020] text-white" : "border border-[#EAE2D5]"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter("in-stock")}
                    className={`py-1 text-xs rounded-lg font-semibold ${
                      stockFilter === "in-stock" ? "bg-[#800020] text-white" : "border border-[#EAE2D5]"
                    }`}
                  >
                    In Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter("out-of-stock")}
                    className={`py-1 text-xs rounded-lg font-semibold ${
                      stockFilter === "out-of-stock" ? "bg-[#800020] text-white" : "border border-[#EAE2D5]"
                    }`}
                  >
                    Sold Out
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#EAE2D5] space-y-2">
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="w-full h-10 rounded-xl bg-[#800020] text-white font-bold text-xs"
              >
                Apply Filters
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="w-full h-10 rounded-xl border border-[#EAE2D5] text-[#B91C1C] font-semibold text-xs"
                >
                  Reset All
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
