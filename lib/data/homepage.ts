import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export interface HomepageSection {
  key: string;
  is_enabled: boolean;
  display_order: number;
}

export interface Banner {
  id: string;
  image_url: string;
  image_path?: string | null;
  title: string | null;
  link_url?: string | null;
  display_order: number;
  is_active: boolean;
}

export interface Category {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  display_order: number;
  is_active: boolean;
  show_on_homepage: boolean;
}

export interface ProductItem {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  base_price: number;
  compare_at_price: number | null;
  avg_rating: number;
  review_count: number;
  stock_quantity: number;
  in_stock?: boolean;
  image_url: string | null;
  is_featured_top_seller?: boolean;
  category_id?: string | null;
  subcategory_id?: string | null;
  sub_subcategory_id?: string | null;
  category_slug?: string | null;
}

export interface Testimonial {
  id: string;
  customer_name: string;
  designation: string | null;
  avatar_url: string | null;
  content: string;
  rating: number | null;
  display_order: number;
  is_active: boolean;
}

export interface CategoryProductSection {
  category: Category;
  products: ProductItem[];
}

// Fallback seed catalog matching scripts/seed.ts for graceful offline/unseeded fallback
const FALLBACK_SECTIONS: HomepageSection[] = [
  { key: "banner", is_enabled: true, display_order: 1 },
  { key: "shop_by_category", is_enabled: true, display_order: 2 },
  { key: "continue_browsing", is_enabled: true, display_order: 3 },
  { key: "top_sellers", is_enabled: true, display_order: 4 },
  { key: "category_products", is_enabled: true, display_order: 5 },
  { key: "wall_of_love", is_enabled: true, display_order: 6 },
];

const FALLBACK_BANNERS: Banner[] = [];

export const FALLBACK_CATEGORIES: Category[] = [];

// Purged dummy fallback products in favor of live backend database and store
export const FALLBACK_PRODUCTS: ProductItem[] = [];

const FALLBACK_TESTIMONIALS: Testimonial[] = [];

export async function getHomepageSections(): Promise<HomepageSection[]> {
  if (!isSupabaseConfigured()) {
    return FALLBACK_SECTIONS.filter((s) => s.is_enabled);
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("homepage_sections")
      .select("key, is_enabled, display_order")
      .eq("is_enabled", true)
      .order("display_order", { ascending: true });

    if (error || !data || data.length === 0) {
      return FALLBACK_SECTIONS.filter((s) => s.is_enabled);
    }
    return data as HomepageSection[];
  } catch {
    return FALLBACK_SECTIONS.filter((s) => s.is_enabled);
  }
}

export async function getActiveBanners(): Promise<Banner[]> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("hero_banners")
        .select("*")
        .eq("is_active", true)
        .order("display_order", { ascending: true });

      if (!error && data && data.length > 0) {
        return data as unknown as Banner[];
      }
    } catch {
      // Continue to fallback
    }
  }

  try {
    const { loadMockBanners } = await import("@/lib/mock-data/admin-store");
    const banners = loadMockBanners().filter((b) => b.is_active);
    if (banners.length > 0) return banners as Banner[];
  } catch {}

  return [];
}

export async function getHomepageCategories(): Promise<Category[]> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

      if (!error && data && data.length > 0) {
        return data
          .map((c: any) => ({
            id: String(c.id),
            parent_id: c.parent_id || null,
            name: c.name || "Collection",
            slug: c.slug || String(c.id),
            description: c.description || null,
            image_url: c.thumbnail_url || c.image_url || null,
            display_order: Number(c.sort_order ?? c.display_order ?? 0),
            is_active: Boolean(c.is_active ?? true),
            show_on_homepage: Boolean(c.is_visible ?? c.show_on_homepage ?? true),
          }))
          .filter((c) => c.is_active && c.show_on_homepage && c.parent_id === null);
      }
    } catch {
      // Fallback below
    }
  }

  const { loadMockStore } = await import("@/lib/mock-data/admin-store");
  const store = loadMockStore();
  return (store.categories || [])
    .filter((c) => c.is_active && c.show_on_homepage && c.parent_id === null)
    .map((c: any) => ({
      id: String(c.id),
      parent_id: c.parent_id || null,
      name: c.name || "Collection",
      slug: c.slug || String(c.id),
      description: c.description || null,
      image_url: c.thumbnail_url || c.image_url || null,
      display_order: Number(c.sort_order ?? c.display_order ?? 0),
      is_active: Boolean(c.is_active ?? true),
      show_on_homepage: Boolean(c.is_visible ?? c.show_on_homepage ?? true),
    }));
}

export async function getAllActiveCategories(): Promise<Category[]> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map((c: any) => ({
          id: String(c.id),
          parent_id: c.parent_id || null,
          name: c.name || "Collection",
          slug: c.slug || String(c.id),
          description: c.description || null,
          image_url: c.thumbnail_url || c.image_url || null,
          display_order: Number(c.sort_order ?? c.display_order ?? 0),
          is_active: Boolean(c.is_active ?? true),
          show_on_homepage: Boolean(c.is_visible ?? c.show_on_homepage ?? true),
        }));
      }
    } catch {
      // Fallback below
    }
  }

  const { loadMockStore } = await import("@/lib/mock-data/admin-store");
  const store = loadMockStore();
  return (store.categories || [])
    .filter((c) => c.is_active)
    .map((c: any) => ({
      id: String(c.id),
      parent_id: c.parent_id || null,
      name: c.name || "Collection",
      slug: c.slug || String(c.id),
      description: c.description || null,
      image_url: c.thumbnail_url || c.image_url || null,
      display_order: Number(c.sort_order ?? c.display_order ?? 0),
      is_active: Boolean(c.is_active ?? true),
      show_on_homepage: Boolean(c.is_visible ?? c.show_on_homepage ?? true),
    }));
}

export async function getContinueBrowsingProducts(userId?: string | null): Promise<ProductItem[]> {
  if (!isSupabaseConfigured() || !userId) return [];

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("product_views")
      .select(`
        viewed_at,
        product:products (
          id,
          name,
          slug,
          price,
          stock,
          is_active,
          product_images (
            url,
            is_primary
          )
        )
      `)
      .eq("user_id", userId)
      .order("viewed_at", { ascending: false })
      .limit(10);

    if (error || !data || data.length === 0) {
      return [];
    }

    const items: ProductItem[] = [];
    for (const row of data) {
      const p = row.product as any;
      if (!p || p.is_active === false) continue;
      const primaryImg =
        p.product_images?.find((img: any) => img.is_primary)?.url ||
        p.product_images?.[0]?.url ||
        null;

      const rawStock = Number(p.stock ?? 0);
      items.push({
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: "Kanhaiya Collection",
        base_price: Number(p.price ?? 0),
        compare_at_price: null,
        avg_rating: 5,
        review_count: 0,
        stock_quantity: rawStock > 0 ? 1 : 0,
        in_stock: rawStock > 0,
        image_url: primaryImg,
      });
    }

    return items;
  } catch {
    return [];
  }
}

export async function getTopSellers(): Promise<ProductItem[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }
  try {
    const supabase = await createClient();
    const { data: topSellers, error } = await supabase
      .from("v_top_sellers")
      .select("*")
      .limit(8);

    if (error || !topSellers || topSellers.length === 0) {
      return [];
    }

    const productIds = topSellers.map((p) => p.id).filter(Boolean) as string[];
    const { data: images } = await supabase
      .from("product_images")
      .select("product_id, url, is_primary")
      .in("product_id", productIds);

    return topSellers.map((p) => {
      const matchingImg =
        images?.find((img) => img.product_id === p.id && img.is_primary)?.url ||
        images?.find((img) => img.product_id === p.id)?.url ||
        null;

      const rawStock = Number(p.stock_quantity ?? p.stock ?? 0);
      return {
        id: p.id || "",
        name: p.name || "",
        slug: p.slug || "",
        brand: p.brand || "Kanhaiya Collection",
        base_price: Number(p.base_price ?? p.price ?? 0),
        compare_at_price: p.compare_at_price ? Number(p.compare_at_price) : null,
        avg_rating: Number(p.avg_rating || 0),
        review_count: Number(p.review_count || 0),
        stock_quantity: rawStock > 0 ? 1 : 0,
        in_stock: rawStock > 0,
        image_url: matchingImg,
        is_featured_top_seller: Boolean(p.is_featured_top_seller),
        category_id: p.category_id,
      };
    });
  } catch {
    return [];
  }
}

export async function getCategoryProductSections(): Promise<CategoryProductSection[]> {
  if (!isSupabaseConfigured()) {
    const topCats = FALLBACK_CATEGORIES.filter((c) => c.parent_id === null);
    return topCats.map((cat) => ({
      category: cat,
      products: FALLBACK_PRODUCTS.filter((p) => p.category_slug === cat.slug).slice(0, 4),
    }));
  }
  try {
    const supabase = await createClient();
    // Get all categories to establish hierarchy
    const { data: allCategories } = await supabase
      .from("categories")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    const categoriesList = allCategories && allCategories.length > 0 ? (allCategories as unknown as Category[]) : FALLBACK_CATEGORIES;
    const homepageCategories = categoriesList.filter((c) => c.show_on_homepage && (c.parent_id === null || !categoriesList.some(p => p.id === c.parent_id && p.show_on_homepage)));

    // Fetch products
    const { data: productsData } = await supabase
      .from("products")
      .select(`
        id,
        category_id,
        subcategory_id,
        sub_subcategory_id,
        name,
        slug,
        price,
        stock,
        is_active,
        product_images (
          url,
          is_primary,
          sort_order
        )
      `)
      .eq("is_active", true);

    let productItems: (ProductItem & { subcategory_id?: string | null; sub_subcategory_id?: string | null })[] = [];

    if (productsData && productsData.length > 0) {
      productItems = productsData.map((p: any) => {
        const sortedImages = p.product_images
          ? [...p.product_images].sort(
              (a: any, b: any) => (a.sort_order || 0) - (b.sort_order || 0)
            )
          : [];

        const primaryImg =
          sortedImages.find((img: any) => img.is_primary)?.url ||
          sortedImages[0]?.url ||
          null;

        const rawStock = Number(p.stock ?? 0);
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          brand: "Kanhaiya Collection",
          base_price: Number(p.price ?? 0),
          compare_at_price: null,
          avg_rating: 5,
          review_count: 0,
          stock_quantity: rawStock > 0 ? 1 : 0,
          in_stock: rawStock > 0,
          image_url: primaryImg,
          category_id: p.category_id,
          subcategory_id: p.subcategory_id || null,
          sub_subcategory_id: p.sub_subcategory_id || null,
        };
      });
    } else {
      productItems = [];
    }

    const sections: CategoryProductSection[] = [];

    for (const hpCat of homepageCategories) {
      // Find descendant categories belonging to this category
      const subCategoryIds = categoriesList
        .filter((c) => c.parent_id === hpCat.id)
        .map((c) => c.id);
      const subSubCategoryIds = categoriesList
        .filter((c) => subCategoryIds.includes(c.parent_id || ""))
        .map((c) => c.id);
      const targetCategoryIds = [hpCat.id, ...subCategoryIds, ...subSubCategoryIds];

      const matchingProducts = productItems.filter(
        (p) =>
          (p.category_id && targetCategoryIds.includes(p.category_id)) ||
          (p.subcategory_id && targetCategoryIds.includes(p.subcategory_id)) ||
          (p.sub_subcategory_id && targetCategoryIds.includes(p.sub_subcategory_id)) ||
          p.category_slug === hpCat.slug
      );

      if (matchingProducts.length > 0) {
        sections.push({
          category: hpCat,
          products: matchingProducts.slice(0, 4),
        });
      }
    }

    if (sections.length === 0) {
      // Return fallback grouped sections
      const topCats = FALLBACK_CATEGORIES.filter((c) => c.parent_id === null);
      for (const cat of topCats) {
        const prods = FALLBACK_PRODUCTS.filter((p) => p.category_slug === cat.slug);
        if (prods.length > 0) {
          sections.push({ category: cat, products: prods.slice(0, 4) });
        }
      }
    }

    return sections;
  } catch {
    const topCats = FALLBACK_CATEGORIES.filter((c) => c.parent_id === null);
    return topCats.map((cat) => ({
      category: cat,
      products: FALLBACK_PRODUCTS.filter((p) => p.category_slug === cat.slug).slice(0, 4),
    }));
  }
}

export async function getActiveTestimonials(): Promise<Testimonial[]> {
  return FALLBACK_TESTIMONIALS;
}
