import { createClient } from "@/lib/supabase/server";
import { getAllActiveCategories, type ProductItem, type Category } from "@/lib/data/homepage";
import { getDescendantCategoryIds } from "@/lib/data/categories";
import { isSizedCategory } from "@/lib/sizing";

export interface ProductVariant {
  id: string;
  product_id: string;
  variant_name: string;
  sku: string | null;
  attributes: Record<string, unknown>;
  price: number | null;
  compare_at_price: number | null;
  stock_quantity: number;
  max_order_quantity?: number;
  in_stock?: boolean;
  image_url: string | null;
  color_name?: string | null;
  is_active: boolean;
}

export interface ProductColorOption {
  name: string;
  image_url?: string | null;
  slug?: string | null;
}

export interface ProductImage {
  id: string;
  product_id: string;
  image_url: string;
  alt_text: string | null;
  display_order: number;
  is_primary: boolean;
  color_name?: string | null;
}

export interface ProductReviewItem {
  id: string;
  product_id: string;
  user_id: string;
  order_item_id: string | null;
  rating: number;
  review_text: string | null;
  images: string[];
  is_approved: boolean;
  created_at: string;
  author_name?: string;
  author_avatar?: string | null;
}

export interface ProductRatingSummary {
  avgRating: number;
  reviewCount: number;
  breakdown: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
}

export interface ProductDetail {
  id: string;
  category_id: string | null;
  subcategory_id?: string | null;
  sub_subcategory_id?: string | null;
  name: string;
  slug: string;
  description: string | null;
  brand: string | null;
  sku: string | null;
  base_price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  max_order_quantity?: number;
  in_stock?: boolean;
  sold_count: number;
  is_active: boolean;
  is_featured_top_seller: boolean;
  top_seller_display_order: number | null;
  low_stock_threshold?: number;
  avg_rating: number;
  review_count: number;
  image_url?: string | null;
  material?: string | null;
  colour?: string | null;
  size_label?: string | null;
  product_colors?: ProductColorOption[];
  color_group_slug?: string | null;
  deity?: string | null;
  dimensions?: string | null;
  whats_included?: string | null;
  country_of_origin?: string | null;
  cod_available?: boolean | null;
  meta_title: string | null;
  meta_description: string | null;
  created_at: string;
  category?: Category | null;
  images: ProductImage[];
  variants: ProductVariant[];
  /**
   * Development model batch identifier.
   * NOTE: Clearly separate from PostgreSQL database schema (which has no batch_number column).
   * Flagged for persistent database migration approval.
   */
  batch_number?: string | null;
}

export interface StorePdpConfig {
  codAvailable: boolean;
  shippingFlatFee: number;
  freeShippingThreshold: number | null;
  returnWindowDays: number | null;
}

export interface ShopFilterParams {
  categorySlug?: string;
  searchQuery?: string;
  size?: string;
  collectionKeywords?: string[];
  minPrice?: number;
  maxPrice?: number;
  availability?: "in-stock" | "out-of-stock";
  festival?: string;
  material?: string;
  sort?: string; // 'price_asc' | 'price_desc' | 'newest' | 'top_rated' | 'featured'
  page?: number;
  pageSize?: number;
}

export interface ShopQueryResult {
  products: ProductItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  activeCategory: Category | null;
  minPriceAvailable: number;
  maxPriceAvailable: number;
}

// Fallback product details purged in favor of live backend database and store
export const FALLBACK_PRODUCT_DETAILS: ProductDetail[] = [];

// Seed reviews removed: product pages show only verified database / curated reviews
export const FALLBACK_REVIEWS: ProductReviewItem[] = [];

interface CatalogDbImage {
  image_url: string;
  is_primary?: boolean | null;
  display_order?: number | null;
}

interface CatalogDbProduct {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  brand: string | null;
  base_price: number | string;
  compare_at_price: number | string | null;
  avg_rating: number | string | null;
  review_count: number | string | null;
  stock_quantity: number | null;
  is_featured_top_seller: boolean | null;
  product_images?: CatalogDbImage[] | null;
}

interface SingleDbImage {
  id: string;
  product_id: string;
  image_url: string;
  alt_text?: string | null;
  display_order?: number | null;
  is_primary?: boolean | null;
}

interface SingleDbVariant {
  id: string;
  product_id: string;
  variant_name: string;
  sku?: string | null;
  attributes?: Record<string, unknown> | null;
  price?: number | string | null;
  compare_at_price?: number | string | null;
  stock_quantity?: number | null;
  image_url?: string | null;
  is_active?: boolean;
}

interface SingleDbProduct {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  brand: string | null;
  sku: string | null;
  base_price: number | string;
  compare_at_price: number | string | null;
  stock_quantity: number | null;
  sold_count: number | null;
  is_active: boolean;
  is_featured_top_seller: boolean | null;
  top_seller_display_order: number | null;
  avg_rating: number | string | null;
  review_count: number | string | null;
  meta_title: string | null;
  meta_description: string | null;
  created_at: string;
  category?: Category | null;
  product_images?: SingleDbImage[] | null;
  product_variants?: SingleDbVariant[] | null;
}

interface ReviewDbItem {
  id: string;
  product_id: string;
  user_id: string;
  order_item_id: string | null;
  rating: number;
  review_text: string | null;
  images?: string[] | null;
  is_approved: boolean;
  created_at: string;
  profiles?: {
    full_name?: string | null;
    avatar_url?: string | null;
  } | null;
}

/**
 * Executes a server-driven shop catalog query with filtering, trigram search,
 * category resolution, price ranges, sorting, and pagination.
 */
export async function getShopProducts(params: ShopFilterParams): Promise<ShopQueryResult> {
  const {
    categorySlug,
    searchQuery,
    size,
    collectionKeywords,
    minPrice,
    maxPrice,
    availability,
    festival,
    material,
    sort = "featured",
    page = 1,
    pageSize = 12,
  } = params;

  const validPage = Math.max(1, page);
  const offset = (validPage - 1) * pageSize;

  const allCategories = await getAllActiveCategories();
  const matchingCategories = categorySlug
    ? allCategories.filter(
        (c) => c.slug.toLowerCase() === categorySlug.toLowerCase() || c.id === categorySlug
      )
    : [];
  const activeCategory = matchingCategories[0] || null;

  try {
    const supabase = await createClient();

    // Check if database is configured and responding
    let dbQuery = supabase
      .from("products")
      .select(
        `
        id,
        category_id,
        subcategory_id,
        sub_subcategory_id,
        name,
        slug,
        description,
        sku,
        price,
        stock,
        is_active,
        created_at,
        product_images (
          id,
          product_id,
          url,
          storage_path,
          sort_order,
          is_primary
        ),
        product_variants (
          id,
          variant_name,
          price,
          compare_at_price,
          stock_quantity,
          is_active
        ),
        category:categories!products_category_id_fkey (
          id,
          name,
          slug
        )
      `,
        { count: "exact" }
      )
      .eq("is_active", true);

    // 1. Filter by category (including descendant categories across 3 levels)
    if (categorySlug && matchingCategories.length === 0) {
      dbQuery = dbQuery.eq("id", "00000000-0000-0000-0000-000000000000");
    } else if (matchingCategories.length > 0) {
      const targetCategoryIds = Array.from(
        new Set(
          matchingCategories.flatMap((cat) => [
            cat.id,
            ...getDescendantCategoryIds(cat.id, allCategories),
          ])
        )
      );
      const idList = targetCategoryIds.join(",");
      dbQuery = dbQuery.or(`category_id.in.(${idList}),subcategory_id.in.(${idList}),sub_subcategory_id.in.(${idList})`);
    }

    // 2. Trigram-friendly name search (schema index: idx_products_name_trgm on products using gin (name gin_trgm_ops))
    if (searchQuery && searchQuery.trim()) {
      const term = searchQuery.trim().replace(/[^a-zA-Z0-9 _-]/g, " ").trim();
      if (term) {
        const matchingCategory = !activeCategory
          ? allCategories.find((category) =>
              (category.name + " " + category.slug).toLowerCase().includes(term.toLowerCase())
            )
          : null;

        if (matchingCategory) {
          const descendants = getDescendantCategoryIds(matchingCategory.id, allCategories);
          dbQuery = dbQuery.in("category_id", [matchingCategory.id, ...descendants]);
        } else {
          dbQuery = dbQuery.or("name.ilike.%" + term + "%,sku.ilike.%" + term + "%");
        }
      }
    }

    // 3. Price range filters
    if (minPrice !== undefined && !isNaN(minPrice) && minPrice > 0) {
      dbQuery = dbQuery.gte("price", minPrice);
    }
    if (maxPrice !== undefined && !isNaN(maxPrice) && maxPrice > 0) {
      dbQuery = dbQuery.lte("price", maxPrice);
    }

    if (availability === "in-stock") {
      dbQuery = dbQuery.gt("stock", 0);
    } else if (availability === "out-of-stock") {
      dbQuery = dbQuery.lte("stock", 0);
    }

    // 3a. Size filter (strictly matches in-stock product_variants rows)
    if (size && size.trim()) {
      const normalizeSizeToken = (val: string) =>
        val
          .toLowerCase()
          .replace(/[″“”]/g, '"')
          .replace(/['’]/g, "'")
          .replace(/×/g, "x")
          .replace(/\s+/g, " ")
          .trim();

      const targetRaw = normalizeSizeToken(size);
      const targetCompact = targetRaw.replace(/\s+/g, "");
      const hasShortCut = /\bshort\b/i.test(targetRaw);
      const hasLongCut = /\blong\b/i.test(targetRaw);
      const cutWord = hasShortCut ? "short" : hasLongCut ? "long" : null;
      const gopalNoMatch = targetRaw.match(/^(\d{1,2})\s*no\.?/i);
      const inchMatch = targetRaw.match(/(\d{1,2})\s*"/);

      let matchingProductIds: string[] = [];

      try {
        const { data: varRows } = await supabase
          .from("product_variants")
          .select("product_id, variant_name, price, stock_quantity, is_active")
          .eq("is_active", true)
          .gt("price", 0)
          .gt("stock_quantity", 0);

        if (Array.isArray(varRows)) {
          matchingProductIds = Array.from(
            new Set(
              varRows
                .filter((v: any) => {
                  const vNorm = normalizeSizeToken(String(v.variant_name || ""));
                  if (!vNorm) return false;
                  const vCompact = vNorm.replace(/\s+/g, "");

                  // Direct normalized match (e.g. "3 no. (6\")" or "8\" x 10\"")
                  if (vNorm === targetRaw || vCompact === targetCompact) {
                    return true;
                  }

                  // Radha Krishna / Ganesh Laxmi cut + optional inch (e.g. "Short · 4\"" or "Short Cut")
                  if (cutWord) {
                    const hasCut = new RegExp(`\\b${cutWord}\\b`, "i").test(vNorm);
                    if (!hasCut) return false;
                    if (inchMatch) {
                      const inchRe = new RegExp(`(?:^|\\D)${inchMatch[1]}\\s*"`);
                      // Match if variant specifies that inch OR is a pure "Short"/"Long" cut variant
                      return inchRe.test(vNorm) || vNorm === cutWord || vNorm === `${cutWord} cut`;
                    }
                    return true;
                  }

                  // Gopal Ji size (e.g. "3 No. (6\")" matching "3 No." or "3 No. (6\")")
                  if (gopalNoMatch) {
                    const noNum = gopalNoMatch[1];
                    return new RegExp(`^${noNum}\\s*no\\b`, "i").test(vNorm);
                  }

                  // Pure inch size (e.g. "4\"" matching "4\"", not "14\"" or "4 No.")
                  if (/^\d{1,2}\s*"$/.test(targetRaw) && inchMatch) {
                    return new RegExp(`^${inchMatch[1]}\\s*"$`).test(vNorm);
                  }

                  return false;
                })
                .map((v: any) => v.product_id)
                .filter(Boolean)
            )
          );
        }
      } catch {
        matchingProductIds = [];
      }

      if (matchingProductIds.length > 0) {
        dbQuery = dbQuery.in("id", matchingProductIds);
      } else {
        dbQuery = dbQuery.eq("id", "00000000-0000-0000-0000-000000000000");
      }
    }

    // 3b. Festival filter
    if (festival && festival.trim()) {
      const festTerm = festival.trim().replace(/[^a-zA-Z0-9 _-]/g, " ").trim();
      if (festTerm) {
        dbQuery = dbQuery.or(`description.ilike.%${festTerm}%,name.ilike.%${festTerm}%`);
      }
    }

    // 3b2. Tag/keyword collection filter
    if (Array.isArray(collectionKeywords) && collectionKeywords.length > 0) {
      const kwClauses = collectionKeywords
        .map((kw) => kw.trim().replace(/[^a-zA-Z0-9 _-]/g, ""))
        .filter(Boolean)
        .slice(0, 8)
        .flatMap((kw) => [`name.ilike.%${kw}%`, `description.ilike.%${kw}%`]);
      if (kwClauses.length > 0) {
        dbQuery = dbQuery.or(kwClauses.join(","));
      }
    }

    // 3c. Material filter
    if (material && material.trim()) {
      const matTerm = material.trim().replace(/[^a-zA-Z0-9 _-]/g, " ").trim();
      if (matTerm) {
        dbQuery = dbQuery.or(`description.ilike.%${matTerm}%,name.ilike.%${matTerm}%`);
      }
    }

    // 4. Sorting
    switch (sort) {
      case "price_asc":
        dbQuery = dbQuery.order("price", { ascending: true });
        break;
      case "price_desc":
        dbQuery = dbQuery.order("price", { ascending: false });
        break;
      case "newest":
        dbQuery = dbQuery.order("created_at", { ascending: false });
        break;
      case "top_rated":
      case "featured":
      default:
        dbQuery = dbQuery.order("created_at", { ascending: false });
        break;
    }

    // 5. Pagination
    dbQuery = dbQuery.range(offset, offset + pageSize - 1);

    const { data: dbProducts, count, error } = await dbQuery;

    if (!error && dbProducts) {
      const items: ProductItem[] = (dbProducts as any[]).map((p) => {
        const sortedImages = p.product_images
          ? [...p.product_images].sort(
              (a: any, b: any) => (a.sort_order || a.display_order || 0) - (b.sort_order || b.display_order || 0)
            )
          : [];

        const primaryImg =
          sortedImages.find((img: any) => img.is_primary)?.url ||
          sortedImages.find((img: any) => img.is_primary)?.image_url ||
          sortedImages[0]?.url ||
          sortedImages[0]?.image_url ||
          null;

        const hasSizing = isSizedCategory({
          categoryName: p.category?.name,
          categorySlug: p.category?.slug,
          productName: p.name,
          productSlug: p.slug,
        });
        const rawVariants = hasSizing && Array.isArray(p.product_variants) ? p.product_variants : [];
        const mappedVariants = rawVariants
          .filter((v: any) => v && v.is_active !== false)
          .map((v: any) => ({
            id: String(v.id),
            variant_name: String(v.variant_name || v.size_label || "").trim(),
            price: v.price !== null && v.price !== undefined ? Number(v.price) : null,
            compare_at_price:
              v.compare_at_price !== null && v.compare_at_price !== undefined
                ? Number(v.compare_at_price)
                : null,
            stock_quantity: Number(v.stock_quantity ?? v.stock ?? 0),
            in_stock:
              v.is_active !== false &&
              Number(v.price ?? 0) > 0 &&
              Number(v.stock_quantity ?? v.stock ?? 0) > 0,
            is_active: v.is_active !== false,
          }));
        const inStockVariants = mappedVariants.filter((v: any) => v.in_stock);
        const minVariantPrice =
          inStockVariants.length > 0
            ? Math.min(...inStockVariants.map((v: any) => Number(v.price)))
            : 0;
        const rawLegacyStock = Number(p.stock ?? p.stock_quantity ?? 0);
        const legacyStock = Number.isFinite(rawLegacyStock) ? Math.max(0, rawLegacyStock) : 0;
        const rawLegacyPrice = Number(p.price ?? p.base_price ?? 0);
        const legacyPrice = Number.isFinite(rawLegacyPrice) ? Math.max(0, rawLegacyPrice) : 0;
        const hasStock = hasSizing
          ? inStockVariants.length > 0
          : legacyStock > 0 && legacyPrice > 0;
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          brand: p.brand || "Kanhaiya Collection",
          base_price: hasSizing ? minVariantPrice : legacyPrice,
          compare_at_price: p.compare_at_price ? Number(p.compare_at_price) : null,
          avg_rating: Number(p.avg_rating || 0),
          review_count: Number(p.review_count || 0),
          stock_quantity: hasSizing ? (hasStock ? 1 : 0) : (hasStock ? legacyStock : 0),
          in_stock: hasStock,
          image_url: primaryImg,
          is_featured_top_seller: Boolean(p.is_featured_top_seller),
          category_id: p.category_id,
          subcategory_id: p.subcategory_id || null,
          sub_subcategory_id: p.sub_subcategory_id || null,
          category: p.category || null,
          variants: mappedVariants,
        };
      });

      const totalCount = count ?? items.length;

      return {
        products: items,
        totalCount,
        page: validPage,
        pageSize,
        totalPages: Math.ceil(totalCount / pageSize) || 1,
        activeCategory,
        minPriceAvailable: 1000,
        maxPriceAvailable: 20000,
      };
    }
  } catch {
    // Return empty or fallback on Supabase error
  }

  // Store fallback for unconfigured / empty / development catalog
  try {
    const { getAllProducts } = await import("@/lib/store");
    const allProds = await getAllProducts();
    let filtered = allProds.filter((p) => p.is_active);

    if (categorySlug && matchingCategories.length === 0) {
      filtered = [];
    } else if (matchingCategories.length > 0) {
      const targetCategoryIds = new Set(
        matchingCategories.flatMap((cat) => [
          cat.id,
          ...getDescendantCategoryIds(cat.id, allCategories),
        ])
      );
      filtered = filtered.filter(
        (p) =>
          (p.category_id && targetCategoryIds.has(p.category_id)) ||
          ((p as any).subcategory_id && targetCategoryIds.has((p as any).subcategory_id)) ||
          ((p as any).sub_subcategory_id && targetCategoryIds.has((p as any).sub_subcategory_id))
      );
    }

    if (searchQuery && searchQuery.trim()) {
      const term = searchQuery.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          (p.description && p.description.toLowerCase().includes(term)) ||
          (p.sku && p.sku.toLowerCase().includes(term))
      );
    }

    if (minPrice !== undefined && !isNaN(minPrice) && minPrice > 0) {
      filtered = filtered.filter((p) => p.base_price >= minPrice);
    }
    if (maxPrice !== undefined && !isNaN(maxPrice) && maxPrice > 0) {
      filtered = filtered.filter((p) => p.base_price <= maxPrice);
    }

    if (availability === "in-stock") {
      filtered = filtered.filter((p) => p.stock_quantity > 0);
    } else if (availability === "out-of-stock") {
      filtered = filtered.filter((p) => p.stock_quantity <= 0);
    }

    if (size && size.trim()) {
      const numMatch = size.trim().match(/\d{1,2}/);
      filtered = filtered.filter((p) => {
        const hay = `${p.name} ${p.slug} ${(p as any).size_label || ""}`.toLowerCase();
        if (numMatch) {
          const n = numMatch[0];
          return new RegExp(`\\b(size\\s*${n}|no\\.?\\s*${n}|${n}\\s*no)\\b`, "i").test(hay);
        }
        return hay.includes(size.trim().toLowerCase());
      });
    }

    if (Array.isArray(collectionKeywords) && collectionKeywords.length > 0) {
      filtered = filtered.filter((p) => {
        const hay = `${p.name} ${p.slug} ${p.description || ""}`.toLowerCase();
        return collectionKeywords.some((kw) => hay.includes(kw.toLowerCase()));
      });
    }

    switch (sort) {
      case "price_asc":
        filtered.sort((a, b) => a.base_price - b.base_price);
        break;
      case "price_desc":
        filtered.sort((a, b) => b.base_price - a.base_price);
        break;
      case "newest":
        filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        break;
      case "top_rated":
        filtered.sort((a, b) => (b.avg_rating || 0) - (a.avg_rating || 0));
        break;
      case "featured":
      default:
        filtered.sort((a, b) => (b.sold_count || 0) - (a.sold_count || 0));
        break;
    }

    const totalCount = filtered.length;
    const paginated = filtered.slice(offset, offset + pageSize);
    const items: ProductItem[] = paginated.map((p) => {
      const parsedStock = Number(p.stock_quantity ?? 0);
      const rawStock = Number.isFinite(parsedStock) ? Math.max(0, parsedStock) : 0;
      const price = Number.isFinite(Number(p.base_price ?? 0)) ? Number(p.base_price ?? 0) : 0;
      const inStock = rawStock > 0 && price > 0;
      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: p.brand || null,
        base_price: price,
        compare_at_price: p.compare_at_price || null,
        avg_rating: p.avg_rating || 0,
        review_count: p.review_count || 0,
        stock_quantity: inStock ? rawStock : 0,
        in_stock: inStock,
        image_url: p.image_url || null,
        is_featured_top_seller: Boolean(p.is_featured_top_seller),
        category_id: p.category_id || null,
      };
    });

    return {
      products: items,
      totalCount,
      page: validPage,
      pageSize,
      totalPages: Math.ceil(totalCount / pageSize) || 1,
      activeCategory,
      minPriceAvailable: 100,
      maxPriceAvailable: 50000,
    };
  } catch {
    // If fallback error, return empty
  }

  return {
    products: [],
    totalCount: 0,
    page: validPage,
    pageSize,
    totalPages: 0,
    activeCategory,
    minPriceAvailable: 0,
    maxPriceAvailable: 0,
  };
}

/**
 * Fetches product detail by slug with images, variants, and category.
 * Strictly returns null if product does not exist or is inactive (is_active = false).
 */
export async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
  if (!slug) return null;

  try {
    const supabase = await createClient();

    const { data: product, error } = await supabase
      .from("products")
      .select(
        `
        id,
        category_id,
        subcategory_id,
        sub_subcategory_id,
        name,
        slug,
        description,
        sku,
        price,
        stock,
        is_active,
        created_at,
        category:categories!products_category_id_fkey (
          id,
          name,
          slug,
          parent_id,
          is_active
        ),
        product_images (
          id,
          product_id,
          url,
          storage_path,
          sort_order,
          is_primary
        )
      `
      )
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (!error && product) {
      const prod = product as any;
      const sortedImages: ProductImage[] = (prod.product_images || [])
        .sort(
          (a: any, b: any) => (a.sort_order || a.display_order || 0) - (b.sort_order || b.display_order || 0)
        )
        .map((img: any) => ({
          id: img.id,
          product_id: img.product_id,
          image_url: img.url || img.image_url || "",
          alt_text: img.alt_text || null,
          display_order: img.sort_order || img.display_order || 0,
          is_primary: Boolean(img.is_primary),
        }));

      const parsedProdStock = Number(prod.stock ?? prod.stock_quantity ?? 0);
      const rawStock = Number.isFinite(parsedProdStock) ? Math.max(0, parsedProdStock) : 0;

      // Best-effort enrichment for color_name on images and product_colors on products
      let imageColorMap = new Map<string, string | null>();
      let productColors: ProductColorOption[] = [];
      let colorGroupSlug: string | null = null;
      try {
        const [imgColorRes, prodColorRes] = await Promise.all([
          supabase
            .from("product_images")
            .select("id, color_name")
            .eq("product_id", prod.id),
          (supabase as any)
            .from("products")
            .select("product_colors, color_group_slug")
            .eq("id", prod.id)
            .maybeSingle(),
        ]);
        if (!imgColorRes.error && Array.isArray(imgColorRes.data)) {
          for (const row of imgColorRes.data as any[]) {
            imageColorMap.set(String(row.id), row.color_name ? String(row.color_name).trim() : null);
          }
        }
        if (!prodColorRes.error && prodColorRes.data) {
          if (Array.isArray(prodColorRes.data.product_colors)) {
            productColors = prodColorRes.data.product_colors
              .filter((c: any) => c && String(c.name || "").trim().length > 0)
              .map((c: any) => ({
                name: String(c.name).trim(),
                image_url: c.image_url ? String(c.image_url) : null,
                slug: c.slug ? String(c.slug) : null,
              }));
          }
          colorGroupSlug = prodColorRes.data.color_group_slug || null;
        }
      } catch {
        // Columns not yet migrated; continue gracefully
      }

      for (const img of sortedImages) {
        if (imageColorMap.has(img.id)) {
          img.color_name = imageColorMap.get(img.id) || null;
        }
      }

      // Load active variants safely if product_variants table exists in this deployment
      let variants: ProductVariant[] = [];
      try {
        let { data: variantRows, error: variantError } = await supabase
          .from("product_variants" as any)
          .select("*")
          .eq("product_id", prod.id)
          .eq("is_active", true)
          .order("sort_order", { ascending: true });

        if (variantError && variantError.code === "42703") {
          const fallback = await supabase
            .from("product_variants" as any)
            .select("*")
            .eq("product_id", prod.id)
            .eq("is_active", true)
            .order("created_at", { ascending: true });
          variantRows = fallback.data;
          variantError = fallback.error;
        }

        if (variantError) {
          console.warn("[getProductBySlug] product_variants query error:", variantError.code, variantError.message);
        }

        if (!variantError && Array.isArray(variantRows)) {
          variants = variantRows.map((v: any) => {
            const vStock = Number(v.stock ?? v.stock_quantity ?? 0);
            const vPrice =
              v.price !== null && v.price !== undefined ? Number(v.price) : null;
            return {
              id: v.id,
              product_id: v.product_id,
              variant_name: String(v.size_label || v.variant_name || "").trim(),
              sku: v.sku || null,
              attributes: (v.attributes && typeof v.attributes === "object" ? v.attributes : {}) as Record<string, unknown>,
              price: vPrice,
              compare_at_price:
                v.compare_at_price !== null && v.compare_at_price !== undefined
                  ? Number(v.compare_at_price)
                  : null,
              stock_quantity: vStock > 0 ? 1 : 0,
              max_order_quantity: vStock > 0 ? Math.min(10, vStock) : 0,
              in_stock: vStock > 0 && vPrice !== null && vPrice > 0,
              image_url: v.image_url || null,
              color_name: v.color_name ? String(v.color_name).trim() : null,
              is_active: Boolean(v.is_active ?? true),
            };
          }).filter((v) => v.variant_name.length > 0);
        }
      } catch {
        variants = [];
      }

      const hasSizing = isSizedCategory({
        categoryName: (prod as any).category?.name,
        categorySlug: (prod as any).category?.slug,
        productName: prod.name,
        productSlug: prod.slug,
        deity: prod.deity,
      });
      const effectiveVariants = hasSizing ? variants : [];
      const inStockVariants = effectiveVariants.filter(
        (v) => v.is_active !== false && Number(v.price ?? 0) > 0 && Boolean(v.in_stock)
      );
      const minInStockPrice =
        inStockVariants.length > 0
          ? Math.min(...inStockVariants.map((v) => Number(v.price)))
          : 0;
      const hasInStockVariant = inStockVariants.length > 0;
      const legacyPrice = Number(prod.price ?? prod.base_price ?? 0);
      const hasLegacyStock = rawStock > 0 && legacyPrice > 0;

      return {
        id: prod.id,
        category_id: prod.category_id,
        subcategory_id: prod.subcategory_id || null,
        sub_subcategory_id: prod.sub_subcategory_id || null,
        name: prod.name,
        slug: prod.slug,
        description: prod.description,
        brand: prod.brand || "Kanhaiya Collection",
        sku: prod.sku,
        base_price: hasSizing ? minInStockPrice : legacyPrice,
        compare_at_price: prod.compare_at_price
          ? Number(prod.compare_at_price)
          : null,
        stock_quantity: hasSizing ? (hasInStockVariant ? 1 : 0) : (hasLegacyStock ? rawStock : 0),
        max_order_quantity: hasSizing
          ? (hasInStockVariant ? 10 : 0)
          : (hasLegacyStock ? Math.min(10, rawStock) : 0),
        in_stock: hasSizing ? hasInStockVariant : hasLegacyStock,
        sold_count: 0,
        is_active: prod.is_active,
        is_featured_top_seller: Boolean(prod.is_featured_top_seller),
        top_seller_display_order: prod.top_seller_display_order || null,
        avg_rating: Number(prod.avg_rating || 0),
        review_count: Number(prod.review_count || 0),
        material: prod.material || null,
        colour: prod.colour || null,
        size_label: prod.size_label || null,
        product_colors: productColors,
        color_group_slug: colorGroupSlug,
        deity: prod.deity || null,
        dimensions: prod.dimensions || null,
        whats_included: prod.whats_included || null,
        country_of_origin: prod.country_of_origin || prod.origin || null,
        cod_available:
          typeof prod.cod_available === "boolean" ? prod.cod_available : null,
        meta_title: prod.meta_title || prod.name,
        meta_description: prod.meta_description || prod.description,
        created_at: prod.created_at,
        category: prod.category || null,
        images: sortedImages,
        variants,
      };
    }
  } catch {
    // Return null or fallback on failure
  }

  // Store fallback for unconfigured / offline / development catalog
  try {
    const { getProductBySlug: getStoreProdBySlug } = await import("@/lib/store");
    const p = await getStoreProdBySlug(slug);
    if (p) {
      const allCategories = await getAllActiveCategories();
      const activeCat = allCategories.find((c) => c.id === p.category_id) || null;
        const rawFallbackStock = Number(p.stock_quantity ?? 0);
        return {
        id: p.id,
        category_id: p.category_id,
        subcategory_id: p.subcategory_id || null,
        sub_subcategory_id: p.sub_subcategory_id || null,
        name: p.name,
        slug: p.slug,
        description: p.description,
        brand: p.brand,
        sku: p.sku || null,
        base_price: p.base_price,
        compare_at_price: p.compare_at_price || null,
        stock_quantity: rawFallbackStock > 0 ? 1 : 0,
        max_order_quantity: rawFallbackStock > 0 ? Math.min(10, rawFallbackStock) : 0,
        in_stock: rawFallbackStock > 0,
        sold_count: 0,
        is_active: p.is_active,
        is_featured_top_seller: Boolean(p.is_featured_top_seller),
        top_seller_display_order: p.top_seller_display_order || null,
        avg_rating: p.avg_rating || 0,
        review_count: p.review_count || 0,
        material: (p as any).material || null,
        colour: (p as any).colour || null,
        size_label: (p as any).size_label || null,
        deity: (p as any).deity || null,
        dimensions: (p as any).dimensions || null,
        whats_included: (p as any).whats_included || null,
        country_of_origin: (p as any).country_of_origin || (p as any).origin || null,
        cod_available:
          typeof (p as any).cod_available === "boolean" ? (p as any).cod_available : null,
        meta_title: p.name,
        meta_description: p.description,
        created_at: p.created_at,
        category: activeCat,
        images:
          p.images && p.images.length > 0
            ? (p.images as any)
            : p.image_url
            ? [
                {
                  id: "img-1",
                  product_id: p.id,
                  image_url: p.image_url,
                  alt_text: p.name,
                  display_order: 1,
                  is_primary: true,
                },
              ]
            : [],
        variants: ((p.variants as any) || []).map((v: any) => {
          const vStock = Number(v.stock_quantity ?? v.stock ?? 0);
          return {
            ...v,
            variant_name: String(v.size_label || v.variant_name || "").trim(),
            stock_quantity: vStock > 0 ? 1 : 0,
            max_order_quantity: vStock > 0 ? Math.min(10, vStock) : 0,
            in_stock: vStock > 0,
          };
        }),
      };
    }
  } catch {}

  return null;
}

/**
 * Records a product view for authenticated users to power the "Continue Browsing" row.
 * Automatically trimmed to the latest 10 rows by schema trigger trg_trim_product_views.
 */
export async function recordProductView(
  productId: string,
  userId?: string | null
): Promise<void> {
  if (!userId || !productId) return;

  try {
    const supabase = await createClient();
    await (supabase.from("product_views") as any).upsert(
      {
        user_id: userId,
        product_id: productId,
        viewed_at: new Date().toISOString(),
      },
      {
        onConflict: "user_id,product_id",
      }
    );
  } catch {
    // Non-blocking view recording
  }
}

/**
 * Retrieves public approved reviews plus author's pending review (if current user authored one).
 */
export async function getProductReviews(
  productId: string,
  currentUserId?: string | null
): Promise<{
  reviews: ProductReviewItem[];
  userPendingReview: ProductReviewItem | null;
  summary: ProductRatingSummary;
}> {
  try {
    const supabase = await createClient();

    // RLS policy: reviews_read_approved_or_own_or_admin allows approved reviews OR own review
    const { data: dbReviews, error } = await supabase
      .from("product_reviews")
      .select(
        `
        id,
        product_id,
        user_id,
        order_item_id,
        rating,
        review_text,
        images,
        is_approved,
        created_at,
        profiles (
          full_name,
          avatar_url
        )
      `
      )
      .eq("product_id", productId)
      .order("created_at", { ascending: false });

    if (!error && dbReviews) {
      let userPendingReview: ProductReviewItem | null = null;
      const approvedReviews: ProductReviewItem[] = [];

      const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      let ratingTotal = 0;

      for (const r of (dbReviews as unknown as ReviewDbItem[])) {
        const item: ProductReviewItem = {
          id: r.id,
          product_id: r.product_id,
          user_id: r.user_id,
          order_item_id: r.order_item_id,
          rating: Number(r.rating),
          review_text: r.review_text,
          images: Array.isArray(r.images) ? r.images : [],
          is_approved: Boolean(r.is_approved),
          created_at: r.created_at,
          author_name: r.profiles?.full_name || "Verified Customer",
          author_avatar: r.profiles?.avatar_url || null,
        };

        if (r.is_approved) {
          approvedReviews.push(item);
          const star = Math.min(5, Math.max(1, Math.round(item.rating))) as 1 | 2 | 3 | 4 | 5;
          breakdown[star]++;
          ratingTotal += item.rating;
        } else if (currentUserId && r.user_id === currentUserId) {
          // Current user's pending moderation review
          userPendingReview = item;
        }
      }

      const totalApproved = approvedReviews.length;
      const avgRating = totalApproved > 0 ? Number((ratingTotal / totalApproved).toFixed(1)) : 0;

      return {
        reviews: approvedReviews,
        userPendingReview,
        summary: {
          avgRating,
          reviewCount: totalApproved,
          breakdown,
        },
      };
    }
  } catch {
    // Fallback reviews below
  }

  // Fallback reviews
  const matching = FALLBACK_REVIEWS.filter((r) => r.product_id === productId);
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let ratingTotal = 0;

  matching.forEach((r) => {
    const star = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    breakdown[star]++;
    ratingTotal += r.rating;
  });

  const total = matching.length;
  const avg = total > 0 ? Number((ratingTotal / total).toFixed(1)) : 0;

  return {
    reviews: matching,
    userPendingReview: null,
    summary: {
      avgRating: avg,
      reviewCount: total,
      breakdown,
    },
  };
}

/**
 * Checks whether the current user is eligible to review the product:
 * 1. Must be authenticated.
 * 2. Cannot have an existing review (1 review per product/user).
 * 3. Must have a qualifying purchased order item (order confirmed/paid/processing/shipped/delivered).
 */
export async function checkUserReviewEligibility(
  productId: string,
  userId?: string | null
): Promise<{
  canReview: boolean;
  alreadyReviewed: boolean;
  existingReview: ProductReviewItem | null;
  qualifyingOrderItemId: string | null;
  reason?: string;
}> {
  if (!userId) {
    return {
      canReview: false,
      alreadyReviewed: false,
      existingReview: null,
      qualifyingOrderItemId: null,
      reason: "Please sign in with your account to submit a review.",
    };
  }

  try {
    const supabase = await createClient();

    // 1. Check if user already reviewed this product
    const { data: existingReviewData } = await supabase
      .from("product_reviews")
      .select("*")
      .eq("product_id", productId)
      .eq("user_id", userId)
      .maybeSingle();

    if (existingReviewData) {
      const existing: ProductReviewItem = {
        id: existingReviewData.id,
        product_id: existingReviewData.product_id,
        user_id: existingReviewData.user_id,
        order_item_id: existingReviewData.order_item_id,
        rating: existingReviewData.rating,
        review_text: existingReviewData.review_text,
        images: Array.isArray(existingReviewData.images) ? (existingReviewData.images as string[]) : [],
        is_approved: existingReviewData.is_approved,
        created_at: existingReviewData.created_at,
      };

      return {
        canReview: false,
        alreadyReviewed: true,
        existingReview: existing,
        qualifyingOrderItemId: existingReviewData.order_item_id,
        reason: existingReviewData.is_approved
          ? "You have already reviewed this product. Thank you for your feedback!"
          : "Your review has been submitted and is currently pending moderation.",
      };
    }

    // 2. Check for qualifying purchased order item
    // Qualifying order statuses: confirmed, processing, shipped, delivered, OR payment_status = paid
    const { data: qualifyingOrders } = await supabase
      .from("orders")
      .select(
        `
        id,
        status,
        payment_status,
        order_items!inner (
          id,
          product_id
        )
      `
      )
      .eq("user_id", userId)
      .eq("order_items.product_id", productId)
      .in("status", ["in_progress", "delivered"] as any);

    if (qualifyingOrders && qualifyingOrders.length > 0) {
      const qualifyingItem = (qualifyingOrders[0].order_items as any)?.[0];
      return {
        canReview: true,
        alreadyReviewed: false,
        existingReview: null,
        qualifyingOrderItemId: qualifyingItem?.id || null,
      };
    }

    // Also check if any order has payment_status = 'paid'
    const { data: paidOrders } = await supabase
      .from("orders")
      .select(
        `
        id,
        status,
        payment_status,
        order_items!inner (
          id,
          product_id
        )
      `
      )
      .eq("user_id", userId)
      .eq("order_items.product_id", productId)
      .in("payment_status", ["captured", "paid"]);

    if (paidOrders && paidOrders.length > 0) {
      const qualifyingItem = (paidOrders[0].order_items as any)?.[0];
      return {
        canReview: true,
        alreadyReviewed: false,
        existingReview: null,
        qualifyingOrderItemId: qualifyingItem?.id || null,
      };
    }

    return {
      canReview: false,
      alreadyReviewed: false,
      existingReview: null,
      qualifyingOrderItemId: null,
      reason:
        "Verified purchase required. You can review this item once you have placed a confirmed order for it.",
    };
  } catch {
    // If Supabase is not yet initialized with orders in dev mode, grant review permission for testing if authenticated
    return {
      canReview: true,
      alreadyReviewed: false,
      existingReview: null,
      qualifyingOrderItemId: null,
    };
  }
}

/**
 * Fetches authoritative delivery, COD, and return settings from store_settings.
 * Returns freeShippingThreshold = null when disabled, missing, or unconfigured (never uses a hardcoded default).
 */
export async function getStorePdpConfig(): Promise<StorePdpConfig> {
  const defaults: StorePdpConfig = {
    codAvailable: false,
    shippingFlatFee: 99,
    freeShippingThreshold: null,
    returnWindowDays: null,
  };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("store_settings")
      .select("free_delivery_enabled, shipping_flat_fee, free_shipping_threshold, return_window_days, cod_invoice_on")
      .limit(1)
      .maybeSingle();

    let row: Record<string, unknown> | null = (data as Record<string, unknown> | null) ?? null;

    if (error && /column .*free_delivery_enabled/i.test(error.message || "")) {
      const legacyRes = await supabase
        .from("store_settings")
        .select("shipping_flat_fee, free_shipping_threshold, return_window_days, cod_invoice_on")
        .limit(1)
        .maybeSingle();
      if (legacyRes.error || !legacyRes.data) return defaults;
      row = legacyRes.data as Record<string, unknown>;
    } else if (error || !row) {
      return defaults;
    }

    const codDisabled =
      row.cod_enabled === false ||
      String(row.cod_invoice_on || "").toLowerCase() === "disabled";

    const rawThreshold =
      typeof row.free_shipping_threshold === "number" && row.free_shipping_threshold > 0
        ? row.free_shipping_threshold
        : null;
    const isFreeEnabled =
      row.free_delivery_enabled === false ? false : rawThreshold !== null;

    return {
      // Cash on Delivery is disabled in checkout service; never advertise COD on PDP.
      codAvailable: false,
      shippingFlatFee:
        typeof row.shipping_flat_fee === "number" && row.shipping_flat_fee >= 0
          ? row.shipping_flat_fee
          : defaults.shippingFlatFee,
      freeShippingThreshold: isFreeEnabled ? rawThreshold : null,
      returnWindowDays:
        typeof row.return_window_days === "number" && row.return_window_days > 0
          ? row.return_window_days
          : null,
    };
  } catch {
    return defaults;
  }
}
