import Link from "next/link";
import { ShoppingBag, Search } from "lucide-react";
import { ProductCard } from "@/components/ui/product-card";
import { ShopSidebar } from "@/components/shop/shop-sidebar";
import { ShopMobileFilter } from "@/components/shop/shop-mobile-filter";
import { ShopSortDropdown } from "@/components/shop/shop-sort-dropdown";
import { ShopActiveFilters } from "@/components/shop/shop-active-filters";
import { ShopPagination } from "@/components/shop/shop-pagination";
import { AIEmptyState } from "@/components/ui/ai-empty-state";
import { getAllActiveCategories } from "@/lib/data/homepage";
import { getShopProducts } from "@/lib/data/products";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { getServerI18n } from "@/lib/i18n/server";

type SearchParams = Record<string, string | string[] | undefined>;

interface ShopPageProps {
  searchParams: Promise<SearchParams>;
}

function one(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

export async function generateMetadata({ searchParams }: ShopPageProps) {
  const params = await searchParams;
  const categorySlug = one(params, "category");
  const sizeFilter = one(params, "size")?.trim().slice(0, 20);
  const searchQuery = one(params, "q")?.trim().slice(0, 100);

  let categoryName: string | null = null;
  let categoryDescription: string | null = null;
  if (categorySlug) {
    try {
      const categories = await getAllActiveCategories();
      const matched = categories.find(
        (c) =>
          c.slug.toLowerCase() === categorySlug.toLowerCase() ||
          c.id === categorySlug
      );
      if (matched) {
        categoryName = matched.name;
        categoryDescription = matched.description || null;
      }
    } catch {
      // fallback safely
    }
  }

  const title = searchQuery
    ? `Search: "${searchQuery}" | Shop Offerings`
    : categoryName
      ? `${categoryName} — Laddu Gopal & Mandir Collection`
      : "Shop All Sacred Offerings";

  const description = searchQuery
    ? `Browse search results for "${searchQuery}" at Kanhaiya Collection — handcrafted Laddu Gopal poshak, sringar, and mandir essentials.`
    : categoryDescription ||
      (categoryName
        ? `Shop authentic ${categoryName} at Kanhaiya Collection. Handcrafted Laddu Gopal dresses, jewellery, and devotional essentials delivered across India.`
        : "Explore our curated store for Laddu Gopal poshak, sringar, mukut, bansuri, jhula, singhasan, and sacred temple offerings.");

  const canonical = categorySlug
    ? `/shop?category=${encodeURIComponent(categorySlug)}`
    : "/shop";

  return {
    title,
    description,
    alternates: {
      canonical,
    },
  };
}

function positiveNumber(value?: string): number | undefined {
  if (!value || !/^\d+(\.\d+)?$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

export default async function ShopPage({ searchParams }: ShopPageProps) {
  const { t } = await getServerI18n();
  const params = await searchParams;
  const categorySlug = one(params, "category");
  const sizeFilter = one(params, "size")?.trim().slice(0, 20);
  const searchQuery = one(params, "q")?.trim().slice(0, 100);
  const minPrice = positiveNumber(one(params, "minPrice"));
  const maxPrice = positiveNumber(one(params, "maxPrice"));
  const sort = one(params, "sort");
  const page = Math.max(1, Math.min(10000, Math.floor(positiveNumber(one(params, "page")) || 1)));
  const availabilityValue = one(params, "availability");
  const availability =
    availabilityValue === "in-stock" || availabilityValue === "out-of-stock"
      ? availabilityValue
      : undefined;
  const festival = one(params, "festival")?.trim().slice(0, 50);
  const material = one(params, "material")?.trim().slice(0, 50);

  let categories: any[] = [];
  let result: any = {
    products: [],
    totalCount: 0,
    page: 1,
    pageSize: 12,
    totalPages: 0,
    activeCategory: null,
  };

  try {
    const [cats, prodResult] = await Promise.all([
      getAllActiveCategories(),
      getShopProducts({
        categorySlug,
        size: sizeFilter,
        searchQuery,
        minPrice,
        maxPrice,
        availability,
        festival,
        material,
        sort,
        page,
        pageSize: 12,
      }),
    ]);
    categories = Array.isArray(cats) ? cats : [];
    result = prodResult || result;
  } catch {
    categories = [];
  }

  const safeProducts = Array.isArray(result?.products) ? result.products : [];
  const selectedCategory = result.activeCategory;
  const categoryMap = new Map(categories.map((category) => [category.id, category.name]));
  const activeFilterCount = [
    categorySlug,
    sizeFilter,
    searchQuery,
    minPrice !== undefined || maxPrice !== undefined,
    availability,
    festival,
    material,
  ].filter(Boolean).length;

  return (
    <main
      className={`min-h-screen ${
        isAmbientBgEnabled() ? "bg-transparent" : "bg-transparent"
      } py-10 sm:py-16 font-sans`}
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#E6D8C0] border border-[#E6D8C0] px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#9E2A47] mb-3">
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>{t("shop.badge")}</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-tight text-[#2C1810]">
            {selectedCategory?.name || t("shop.title")}
          </h1>
          <p className="mt-3 text-xs sm:text-sm text-[#261A14] font-normal leading-relaxed">
            {selectedCategory?.description || t("shop.subtitle")}
          </p>
        </div>

        <form action="/shop" className="mx-auto mb-8 flex max-w-xl gap-2">
          <label htmlFor="shop-search" className="sr-only">{t("shop.searchPlaceholder")}</label>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="shop-search"
              type="search"
              name="q"
              defaultValue={searchQuery}
              placeholder={t("shop.searchPlaceholder")}
              className="h-11 w-full rounded-xl border border-border bg-card pl-10 pr-3 text-sm text-foreground outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <button type="submit" className="h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground cursor-pointer hover:bg-primary/90 transition-colors">
            {t("shop.searchButton")}
          </button>
        </form>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <ShopSidebar
              categories={categories}
              currentCategorySlug={categorySlug}
              currentSize={sizeFilter}
              minPriceParam={minPrice}
              maxPriceParam={maxPrice}
              currentAvailability={availability}
              currentFestival={festival}
              currentMaterial={material}
            />
          </aside>

          <section aria-label="Products">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <ShopMobileFilter
                categories={categories}
                currentCategorySlug={categorySlug}
                currentSize={sizeFilter}
                minPriceParam={minPrice}
                maxPriceParam={maxPrice}
                currentAvailability={availability}
                currentFestival={festival}
                currentMaterial={material}
                activeFilterCount={activeFilterCount}
              />
              <ShopSortDropdown currentSort={sort || "featured"} />
              <p className="ml-auto text-xs text-muted-foreground">
                {result.totalCount || 0} {result.totalCount === 1 ? "product" : "products"}
              </p>
            </div>

            <ShopActiveFilters categories={categories} />

            {safeProducts.length === 0 ? (
              <div className="py-4">
                <AIEmptyState
                  hasFilters={activeFilterCount > 0}
                  clearFiltersHref="/shop"
                  actionHref="/categories"
                  actionText="Explore Sacred Categories"
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 overflow-visible">
                  {safeProducts.map((product: any, idx: number) => (
                    <div
                      key={product.id}
                      style={{ animationDelay: `${Math.min(idx, 11) * 38}ms` }}
                      className="luxury-stagger-item"
                    >
                      <ProductCard
                        product={product}
                        selectedSizeFilter={sizeFilter}
                        categoryName={
                          product.sub_subcategory_id
                            ? categoryMap.get(product.sub_subcategory_id)
                            : product.subcategory_id
                            ? categoryMap.get(product.subcategory_id)
                            : product.category_id
                            ? categoryMap.get(product.category_id)
                            : undefined
                        }
                      />
                    </div>
                  ))}
                </div>
                <ShopPagination
                  currentPage={result.page || 1}
                  totalPages={result.totalPages || 1}
                  totalCount={result.totalCount || 0}
                  pageSize={result.pageSize || 12}
                />
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
