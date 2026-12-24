"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { X, Tag, Search, DollarSign, ArrowUpDown, Ruler } from "lucide-react";
import type { Category } from "@/lib/data/homepage";

interface ShopActiveFiltersProps {
  categories?: Category[];
}

export function ShopActiveFilters({ categories = [] }: ShopActiveFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const categorySlug = searchParams.get("category");
  const sizeFilter = searchParams.get("size");
  const searchQuery = searchParams.get("q");
  const minPrice = searchParams.get("minPrice");
  const maxPrice = searchParams.get("maxPrice");
  const sort = searchParams.get("sort");
  const availability = searchParams.get("availability");
  const festival = searchParams.get("festival");
  const material = searchParams.get("material");

  const safeCategories = Array.isArray(categories) ? categories : [];
  const currentCategory = categorySlug
    ? safeCategories.find((c) => c && c.slug === categorySlug)
    : null;

  const removeFilter = (key: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete(key);
    params.delete("page");
    const queryStr = params.toString();
    router.push(`/shop${queryStr ? `?${queryStr}` : ""}`);
  };

  const removePriceFilter = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("minPrice");
    params.delete("maxPrice");
    params.delete("page");
    const queryStr = params.toString();
    router.push(`/shop${queryStr ? `?${queryStr}` : ""}`);
  };

  const clearAllFilters = () => {
    router.push("/shop");
  };

  const hasAnyFilter = Boolean(
    categorySlug || sizeFilter || searchQuery || minPrice || maxPrice || sort || availability || festival || material
  );

  if (!hasAnyFilter) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 py-3">
      <span className="text-xs font-semibold text-muted-foreground mr-1">
        Active Filters:
      </span>

      {/* Category Filter Chip */}
      {categorySlug && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-medium text-primary animate-in fade-in">
          <Tag className="h-3 w-3" />
          <span>Category: {currentCategory?.name || categorySlug}</span>
          <button
            type="button"
            onClick={() => removeFilter("category")}
            className="p-0.5 rounded-full hover:bg-primary/20 transition-colors cursor-pointer"
            aria-label="Remove category filter"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {/* Size Filter Chip */}
      {sizeFilter && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-medium text-primary animate-in fade-in">
          <Ruler className="h-3 w-3" />
          <span>Size: {sizeFilter}</span>
          <button
            type="button"
            onClick={() => removeFilter("size")}
            className="p-0.5 rounded-full hover:bg-primary/20 transition-colors cursor-pointer"
            aria-label="Remove size filter"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {/* Search Filter Chip */}
      {searchQuery && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-medium text-primary animate-in fade-in">
          <Search className="h-3 w-3" />
          <span>Search: &ldquo;{searchQuery}&rdquo;</span>
          <button
            type="button"
            onClick={() => removeFilter("q")}
            className="p-0.5 rounded-full hover:bg-primary/20 transition-colors cursor-pointer"
            aria-label="Remove search query"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {/* Price Range Filter Chip */}
      {(minPrice || maxPrice) && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-medium text-primary animate-in fade-in">
          <DollarSign className="h-3 w-3" />
          <span>
            Price: {minPrice ? `₹${minPrice}` : "₹0"} –{" "}
            {maxPrice ? `₹${maxPrice}` : "Any"}
          </span>
          <button
            type="button"
            onClick={removePriceFilter}
            className="p-0.5 rounded-full hover:bg-primary/20 transition-colors cursor-pointer"
            aria-label="Remove price filter"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {availability && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-medium text-primary animate-in fade-in">
          <Tag className="h-3 w-3" />
          <span>Availability: {availability === "in-stock" ? "In stock" : "Out of stock"}</span>
          <button
            type="button"
            onClick={() => removeFilter("availability")}
            className="p-0.5 rounded-full hover:bg-primary/20 transition-colors cursor-pointer"
            aria-label="Remove availability filter"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {/* Festival Filter Chip */}
      {festival && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs font-medium text-amber-800 dark:text-amber-300 animate-in fade-in">
          <Tag className="h-3 w-3" />
          <span>Festival: {festival}</span>
          <button
            type="button"
            onClick={() => removeFilter("festival")}
            className="p-0.5 rounded-full hover:bg-amber-500/20 transition-colors cursor-pointer"
            aria-label="Remove festival filter"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {/* Material Filter Chip */}
      {material && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-500/10 border border-stone-500/20 text-xs font-medium text-stone-800 dark:text-stone-300 animate-in fade-in">
          <Tag className="h-3 w-3" />
          <span>Material: {material}</span>
          <button
            type="button"
            onClick={() => removeFilter("material")}
            className="p-0.5 rounded-full hover:bg-stone-500/20 transition-colors cursor-pointer"
            aria-label="Remove material filter"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {/* Sort Chip */}
      {sort && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted border border-border text-xs font-medium text-foreground animate-in fade-in">
          <ArrowUpDown className="h-3 w-3" />
          <span>
            Sort:{" "}
            {sort === "price_asc"
              ? "Price: Low to High"
              : sort === "price_desc"
              ? "Price: High to Low"
              : sort === "newest"
              ? "Newest Arrivals"
              : sort === "top_rated"
              ? "Top Rated"
              : sort}
          </span>
          <button
            type="button"
            onClick={() => removeFilter("sort")}
            className="p-0.5 rounded-full hover:bg-background transition-colors cursor-pointer"
            aria-label="Reset sort"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      {/* Clear All button */}
      <button
        type="button"
        onClick={clearAllFilters}
        className="text-xs font-bold text-destructive hover:underline ml-2 cursor-pointer"
      >
        Clear All
      </button>
    </div>
  );
}
