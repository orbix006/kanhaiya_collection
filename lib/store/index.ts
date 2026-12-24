import fs from "fs";
import path from "path";
import { unstable_cache } from "next/cache";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { LOVED_PRODUCTS_CACHE_TAG, MAX_LOVED_PRODUCTS } from "@/lib/constants";

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_link: string;
  link_url?: string | null;
  image_url: string;
  image_path?: string | null;
  mobile_image_url?: string | null;
  mobile_image_path?: string | null;
  focal_x?: number | null;
  focal_y?: number | null;
  desktop_width?: number | null;
  desktop_height?: number | null;
  mobile_width?: number | null;
  mobile_height?: number | null;
  is_active: boolean;
  display_order: number;
  start_date?: string | null;
  end_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  parent_id?: string | null;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  display_order: number;
  is_active: boolean;
  show_on_homepage: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  category_id: string | null;
  subcategory_id?: string | null;
  sub_subcategory_id?: string | null;
  name: string;
  slug: string;
  description: string | null;
  brand: string | null;
  base_price: number;
  compare_at_price?: number | null;
  stock_quantity: number;
  low_stock_threshold?: number;
  sold_count: number;
  is_active: boolean;
  is_featured_top_seller: boolean;
  top_seller_display_order?: number | null;
  has_sizes?: boolean;
  size_label?: string | null;
  image_url: string;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
  sku?: string | null;
  batch_number?: string;
  avg_rating?: number;
  review_count?: number;
  images?: Array<{
    id?: string;
    image_url: string;
    alt_text?: string | null;
    display_order: number;
    is_primary: boolean;
  }>;
  variants?: Array<any>;
  category?: any;
}

export interface FestiveOffer {
  enabled: boolean;
  title: string;
  subtitle: string;
  product_ids: string[];
  updated_at: string;
}

export interface StoreData {
  banners: Banner[];
  categories: Category[];
  products: Product[];
  festive_offer: FestiveOffer;
}

import { sortVariantsByPoshakSize } from "@/lib/catalog/poshak-sizes";
import { isSizedCategory } from "@/lib/sizing";

// Initial seed data empty
const INITIAL_STORE_DATA: StoreData = {
  banners: [],
  categories: [],
  products: [],
  festive_offer: {
    enabled: false,
    title: "",
    subtitle: "",
    product_ids: [],
    updated_at: new Date().toISOString(),
  },
};

const DATA_FILE_PATH = path.join(process.cwd(), "data", "ecomm_store.json");

function ensureDirectoryExists(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function getLocalStoreData(): StoreData {
  try {
    if (fs.existsSync(DATA_FILE_PATH)) {
      const raw = fs.readFileSync(DATA_FILE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      return {
        banners: parsed.banners || INITIAL_STORE_DATA.banners,
        categories: parsed.categories || INITIAL_STORE_DATA.categories,
        products: parsed.products || INITIAL_STORE_DATA.products,
        festive_offer: parsed.festive_offer || INITIAL_STORE_DATA.festive_offer,
      };
    }
  } catch (err) {
    console.warn("[Local Store Warning] Error reading store file:", err);
  }

  // Write default if not found
  try {
    ensureDirectoryExists(DATA_FILE_PATH);
    fs.writeFileSync(DATA_FILE_PATH, JSON.stringify(INITIAL_STORE_DATA, null, 2), "utf-8");
  } catch {
    // Non-fatal
  }

  return INITIAL_STORE_DATA;
}

export function saveLocalStoreData(data: StoreData): void {
  try {
    ensureDirectoryExists(DATA_FILE_PATH);
    fs.writeFileSync(DATA_FILE_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("[Local Store Error] Failed to write data file:", err);
  }
}

// -----------------------------------------------------------------------------
// PUBLIC ASYNC ACCESSORS (Compatible with Supabase and Fallback Store)
// -----------------------------------------------------------------------------

export async function getActiveBanners(): Promise<Banner[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (supabaseUrl && supabaseUrl !== "https://placeholder-project.supabase.co") {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("hero_banners")
        .select("*")
        .eq("is_active", true)
        .order("display_order", { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map((b: any) => ({
          id: String(b.id),
          title: b.title || null,
          subtitle: b.description || b.subtitle || null,
          cta_text: b.cta_text || null,
          cta_link: b.link_url || null,
          link_url: b.link_url || null,
          image_url: b.image_url || "",
          mobile_image_url: b.mobile_image_url || null,
          mobile_image_path: b.mobile_image_path || null,
          image_path: b.image_path || null,
          focal_x:
            b.focal_x !== null && b.focal_x !== undefined ? Number(b.focal_x) : 50,
          focal_y:
            b.focal_y !== null && b.focal_y !== undefined ? Number(b.focal_y) : 50,
          desktop_width:
            b.desktop_width !== null && b.desktop_width !== undefined
              ? Number(b.desktop_width)
              : null,
          desktop_height:
            b.desktop_height !== null && b.desktop_height !== undefined
              ? Number(b.desktop_height)
              : null,
          mobile_width:
            b.mobile_width !== null && b.mobile_width !== undefined
              ? Number(b.mobile_width)
              : null,
          mobile_height:
            b.mobile_height !== null && b.mobile_height !== undefined
              ? Number(b.mobile_height)
              : null,
          is_active: Boolean(b.is_active),
          display_order: Number(b.display_order) || 0,
          created_at: b.created_at,
          updated_at: b.updated_at,
        }));
      }
    } catch (err) {
      console.warn("[getActiveBanners] Error fetching hero_banners from Supabase:", err);
    }
  }

  // Fallback 1: load from mock-data admin store
  try {
    const { loadMockBanners } = await import("@/lib/mock-data/admin-store");
    const mockBanners = loadMockBanners().filter((b) => b.is_active);
    if (mockBanners.length > 0) {
      return mockBanners.map((b: any) => ({
        id: String(b.id),
        title: b.title || null,
        subtitle: b.subtitle || null,
        cta_text: b.cta_text || null,
        cta_link: b.link_url || null,
        link_url: b.link_url || null,
        image_url: b.image_url || "",
        mobile_image_url: b.mobile_image_url || null,
        mobile_image_path: b.mobile_image_path || null,
        image_path: b.image_path || null,
        focal_x:
          b.focal_x !== null && b.focal_x !== undefined ? Number(b.focal_x) : 50,
        focal_y:
          b.focal_y !== null && b.focal_y !== undefined ? Number(b.focal_y) : 50,
        desktop_width: b.desktop_width ?? null,
        desktop_height: b.desktop_height ?? null,
        mobile_width: b.mobile_width ?? null,
        mobile_height: b.mobile_height ?? null,
        is_active: Boolean(b.is_active),
        display_order: Number(b.display_order) || 0,
        created_at: b.created_at,
        updated_at: b.updated_at,
      }));
    }
  } catch { }

  // Fallback 2: raw local store
  const store = getLocalStoreData();
  const rawList = store.banners || (store as any).hero_banners || [];
  return rawList
    .filter((b: any) => b.is_active)
    .sort((a: any, b: any) => (a.display_order || 0) - (b.display_order || 0))
    .map((b: any) => ({
      id: String(b.id),
      title: b.title || null,
      subtitle: b.subtitle || null,
      cta_text: b.cta_text || null,
      cta_link: b.link_url || null,
      link_url: b.link_url || null,
      image_url: b.image_url || "",
      mobile_image_url: b.mobile_image_url || null,
      mobile_image_path: b.mobile_image_path || null,
      image_path: b.image_path || null,
      focal_x:
        b.focal_x !== null && b.focal_x !== undefined ? Number(b.focal_x) : 50,
      focal_y:
        b.focal_y !== null && b.focal_y !== undefined ? Number(b.focal_y) : 50,
      desktop_width: b.desktop_width ?? null,
      desktop_height: b.desktop_height ?? null,
      mobile_width: b.mobile_width ?? null,
      mobile_height: b.mobile_height ?? null,
      is_active: Boolean(b.is_active),
      display_order: Number(b.display_order) || 0,
      created_at: b.created_at,
      updated_at: b.updated_at,
    }));
}

export async function getAllBanners(): Promise<Banner[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl && supabaseUrl !== "https://placeholder-project.supabase.co") {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("hero_banners")
        .select("*")
        .order("display_order", { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map((b: any) => ({
          id: String(b.id),
          title: b.title || null,
          subtitle: b.description || b.subtitle || null,
          cta_text: b.cta_text || null,
          cta_link: b.link_url || null,
          link_url: b.link_url || null,
          image_url: b.image_url || "",
          mobile_image_url: b.mobile_image_url || null,
          mobile_image_path: b.mobile_image_path || null,
          image_path: b.image_path || null,
          focal_x:
            b.focal_x !== null && b.focal_x !== undefined ? Number(b.focal_x) : 50,
          focal_y:
            b.focal_y !== null && b.focal_y !== undefined ? Number(b.focal_y) : 50,
          desktop_width:
            b.desktop_width !== null && b.desktop_width !== undefined
              ? Number(b.desktop_width)
              : null,
          desktop_height:
            b.desktop_height !== null && b.desktop_height !== undefined
              ? Number(b.desktop_height)
              : null,
          mobile_width:
            b.mobile_width !== null && b.mobile_width !== undefined
              ? Number(b.mobile_width)
              : null,
          mobile_height:
            b.mobile_height !== null && b.mobile_height !== undefined
              ? Number(b.mobile_height)
              : null,
          is_active: Boolean(b.is_active),
          display_order: Number(b.display_order) || 0,
          created_at: b.created_at,
          updated_at: b.updated_at,
        }));
      }
    } catch { }
  }

  try {
    const { loadMockBanners } = await import("@/lib/mock-data/admin-store");
    const mockBanners = loadMockBanners();
    if (mockBanners.length > 0) return mockBanners as any;
  } catch { }

  const store = getLocalStoreData();
  const rawList = store.banners || (store as any).hero_banners || [];
  return rawList.sort((a: any, b: any) => (a.display_order || 0) - (b.display_order || 0));
}

export function normalizeCategoryRow(row: any): Category {
  const name = row.category_name || row.name || "Sacred Collection";
  const rawThumb = row.thumbnail_url || row.image_url;
  const usableThumb =
    typeof rawThumb === "string" &&
    rawThumb.trim() &&
    !rawThumb.includes("default-category.svg")
      ? rawThumb.trim()
      : null;

  return {
    id: String(row.id),
    parent_id: row.parent_id || null,
    name,
    slug: row.slug || String(row.id),
    description: row.description || "",
    image_url: usableThumb || getCategoryDefaultImage(row.slug, name),
    display_order: Number(row.sort_order ?? row.display_order ?? 0),
    is_active: Boolean(row.is_active ?? true),
    show_on_homepage: Boolean(row.is_visible ?? row.show_on_homepage ?? true),
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
  };
}

export function getCategoryDefaultImage(slug?: string, name?: string): string {
  const s = (slug || name || "").toLowerCase();
  if (s.includes("poshak") || s.includes("dress") || s.includes("vastra")) {
    return "/images/preview-murti.jpg";
  }
  if (s.includes("sringar") || s.includes("jewelry") || s.includes("ornament") || s.includes("mukut") || s.includes("flute")) {
    return "/images/hero-flute.jpg";
  }
  if (s.includes("mandir") || s.includes("thali") || s.includes("pooja") || s.includes("puja") || s.includes("aasan")) {
    return "/images/preview-thali.jpg";
  }
  if (s.includes("jhula") || s.includes("swing")) {
    return "/images/hero-flute.jpg";
  }
  if (s.includes("singhasan") || s.includes("throne") || s.includes("seat")) {
    return "/images/preview-murti.jpg";
  }
  if (s.includes("toy") || s.includes("gopal")) {
    return "/images/preview-murti.jpg";
  }
  if (s.includes("bandarwaal") || s.includes("toran") || s.includes("decor")) {
    return "/images/preview-thali.jpg";
  }
  return "/images/temple-atmosphere.jpg";
}

export async function getActiveCategories(): Promise<Category[]> {
  const supabase = await createClient();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (supabaseUrl && supabaseUrl !== "https://placeholder-project.supabase.co") {
    try {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map(normalizeCategoryRow);
      }
      if (error) {
        console.error("[lib/store:getActiveCategories] Supabase query error:", error);
      }
    } catch (err) {
      console.error("[lib/store:getActiveCategories] Unexpected error:", err);
    }
  }

  const store = getLocalStoreData();
  return (store.categories || [])
    .filter((c) => c.is_active)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map(normalizeCategoryRow);
}

export async function getAllCategories(): Promise<Category[]> {
  const supabase = await createClient();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (supabaseUrl && supabaseUrl !== "https://placeholder-project.supabase.co") {
    try {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map(normalizeCategoryRow);
      }
      if (error) {
        console.error("[lib/store:getAllCategories] Supabase query error:", error);
      }
    } catch (err) {
      console.error("[lib/store:getAllCategories] Unexpected error:", err);
    }
  }

  const store = getLocalStoreData();
  return (store.categories || [])
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map(normalizeCategoryRow);
}

function normalizeStoreProduct(p: any): Product {
  const rawImages = Array.isArray(p.images)
    ? p.images
    : Array.isArray(p.product_images)
      ? p.product_images
      : [];

  const images = rawImages.map((img: any, idx: number) => ({
    id: img.id ? String(img.id) : undefined,
    image_url: img.url || img.image_url || "",
    url: img.url || img.image_url || "",
    storage_path: img.storage_path || null,
    alt_text: img.alt_text || null,
    display_order: Number(img.sort_order ?? img.display_order ?? idx + 1),
    sort_order: Number(img.sort_order ?? img.display_order ?? idx + 1),
    is_primary: Boolean(img.is_primary),
  }));

  const primaryImg =
    images.find((img: any) => img.is_primary)?.image_url ||
    images[0]?.image_url ||
    p.image_url ||
    "";

  const hasSizing = isSizedCategory({
    categoryName: p.category?.name,
    categorySlug: p.category?.slug,
    productName: p.name || p.product_name,
    productSlug: p.slug,
  });

  const mappedVariants = hasSizing
    ? sortVariantsByPoshakSize(
        (Array.isArray(p.variants) ? p.variants : Array.isArray(p.product_variants) ? p.product_variants : [])
          .filter((v: any) => v && v.is_active !== false)
          .map((v: any) => ({
            id: String(v.id),
            product_id: String(v.product_id || p.id),
            variant_name: v.variant_name || v.size_label || "Standard",
            sku: v.sku || null,
            attributes:
              typeof v.attributes === "object" && v.attributes !== null
                ? v.attributes
                : v.size_label
                ? { size: v.size_label }
                : {},
            price: v.price !== null && v.price !== undefined ? Number(v.price) : null,
            compare_at_price:
              v.compare_at_price !== null && v.compare_at_price !== undefined
                ? Number(v.compare_at_price)
                : null,
            stock_quantity: Number(v.stock_quantity ?? v.stock ?? 0),
            image_url: v.image_url || null,
            is_active: v.is_active !== false,
          }))
      )
    : [];

  const inStockVariants = (mappedVariants as any[]).filter(
    (v: any) => v.is_active !== false && Number(v.price ?? 0) > 0 && Number(v.stock_quantity ?? 0) > 0
  );
  const rawBasePrice = hasSizing
    ? inStockVariants.length > 0
      ? Math.min(...inStockVariants.map((v: any) => Number(v.price)))
      : 0
    : Number(p.price ?? p.base_price ?? 0);
  const effectiveBasePrice = Number.isFinite(rawBasePrice) ? Math.max(0, rawBasePrice) : 0;
  const rawNonSizedStock = Number(p.stock ?? p.stock_quantity ?? 0);
  const nonSizedStock = Number.isFinite(rawNonSizedStock) ? Math.max(0, rawNonSizedStock) : 0;
  const effectiveStockQty = hasSizing
    ? inStockVariants.reduce(
        (sum: number, v: any) => sum + Math.max(0, Number(v.stock_quantity ?? 0)),
        0
      )
    : effectiveBasePrice > 0
      ? nonSizedStock
      : 0;

  return {
    id: String(p.id),
    category_id: p.category_id || null,
    subcategory_id: p.subcategory_id || null,
    sub_subcategory_id: p.sub_subcategory_id || null,
    name: p.name || p.product_name || "Sacred Item",
    slug: p.slug || String(p.id),
    description: p.description || null,
    brand: p.brand || "Kanhaiya Collection",
    base_price: effectiveBasePrice,
    compare_at_price: p.compare_at_price || p.mrp ? Number(p.compare_at_price || p.mrp) : null,
    stock_quantity: effectiveStockQty,
    low_stock_threshold:
      p.low_stock_threshold !== undefined && p.low_stock_threshold !== null
        ? Number(p.low_stock_threshold)
        : 5,
    sold_count: Number(p.sold_count || 0),
    is_active: Boolean(p.is_active ?? true),
    is_featured_top_seller: Boolean(p.is_featured_top_seller ?? false),
    top_seller_display_order: p.top_seller_display_order ?? null,
    has_sizes: Boolean(p.has_sizes ?? false),
    size_label: p.size_label || null,
    image_url: primaryImg,
    deleted_at: p.deleted_at || null,
    created_at: p.created_at || new Date().toISOString(),
    updated_at: p.updated_at || new Date().toISOString(),
    sku: p.sku || null,
    batch_number: p.batch_number || p.batch_no || null,
    avg_rating: Number(p.avg_rating || 0),
    review_count: Number(p.review_count || 0),
    images: images,
    variants: mappedVariants,
    category: p.category || null,
  };
}

const PRODUCT_SELECT_MINIMAL = `
  id,
  category_id,
  subcategory_id,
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
  )
`;

const PRODUCT_SELECT_BASE = `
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
  )
`;

const PRODUCT_SELECT_WITH_VARIANTS = `
  ${PRODUCT_SELECT_BASE},
  product_variants (
    id,
    product_id,
    variant_name,
    sku,
    attributes,
    price,
    compare_at_price,
    stock_quantity,
    image_url,
    is_active
  )
`;

function isRecoverableSchemaError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || "");
  const msg = String(error.message || "").toLowerCase();
  return (
    code === "PGRST200" ||
    code === "42703" ||
    code === "42P01" ||
    msg.includes("product_variants") ||
    msg.includes("sub_subcategory_id") ||
    msg.includes("relationship")
  );
}

async function runProductSelectWithFallback<T>(
  contextLabel: string,
  runSelect: (selectClause: string) => Promise<{ data: T | null; error: any }>
): Promise<{ data: T | null; error: any }> {
  const first = await runSelect(PRODUCT_SELECT_WITH_VARIANTS);
  if (!first.error) return first;

  console.error(`[lib/store:${contextLabel}] Primary query failed:`, first.error);
  if (!isRecoverableSchemaError(first.error)) return first;

  const second = await runSelect(PRODUCT_SELECT_BASE);
  if (!second.error) return second;

  console.error(`[lib/store:${contextLabel}] Fallback base query failed:`, second.error);
  if (!isRecoverableSchemaError(second.error)) return second;

  const third = await runSelect(PRODUCT_SELECT_MINIMAL);
  if (third.error) {
    console.error(`[lib/store:${contextLabel}] Minimal fallback query failed:`, third.error);
  }
  return third;
}

export async function getAllProducts(): Promise<Product[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (supabaseUrl && supabaseUrl !== "https://placeholder-project.supabase.co") {
    try {
      const supabase = await createClient();
      const { data, error } = await runProductSelectWithFallback<any[]>(
        "getAllProducts",
        async (selectClause) =>
          await supabase
            .from("products")
            .select(selectClause)
            .order("created_at", { ascending: false })
      );

      if (!error && Array.isArray(data)) {
        return data.map(normalizeStoreProduct);
      }
      if (error) {
        console.error("[lib/store:getAllProducts] Returning fallback due to error:", error);
      }
    } catch (err) {
      console.error("[lib/store:getAllProducts] Unexpected exception:", err);
    }
  }

  // Fallback 1: load from mock-data admin store
  try {
    const { loadMockStore } = await import("@/lib/mock-data/admin-store");
    const mockStore = loadMockStore();
    if (mockStore?.products && mockStore.products.length > 0) {
      return mockStore.products.filter((p: any) => !p.deleted_at).map(normalizeStoreProduct);
    }
  } catch { }

  const store = getLocalStoreData();
  return (store.products || []).filter((p: any) => !p.deleted_at).map(normalizeStoreProduct);
}

export async function getProductById(id: string): Promise<Product | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (supabaseUrl && supabaseUrl !== "https://placeholder-project.supabase.co") {
    try {
      const supabase = await createClient();
      const { data, error } = await runProductSelectWithFallback<any>(
        "getProductById",
        async (selectClause) =>
          await supabase
            .from("products")
            .select(selectClause)
            .eq("id", id)
            .maybeSingle()
      );

      if (!error && data) {
        return normalizeStoreProduct(data);
      }
    } catch (err) {
      console.error("[lib/store:getProductById] Unexpected exception:", err);
    }
  }

  const store = getLocalStoreData();
  let prods: any[] = Array.isArray(store?.products) ? store.products : [];
  if (prods.length === 0) {
    try {
      const { loadMockStore } = await import("@/lib/mock-data/admin-store");
      const mockStore = loadMockStore();
      if (mockStore?.products) prods = mockStore.products;
    } catch { }
  }
  const p = prods.find((p) => p.id === id);
  if (!p) return null;
  return normalizeStoreProduct(p);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (supabaseUrl && supabaseUrl !== "https://placeholder-project.supabase.co") {
    try {
      const supabase = await createClient();
      const { data, error } = await runProductSelectWithFallback<any>(
        "getProductBySlug",
        async (selectClause) =>
          await supabase
            .from("products")
            .select(selectClause)
            .eq("slug", slug)
            .maybeSingle()
      );

      if (!error && data) {
        return normalizeStoreProduct(data);
      }
    } catch (err) {
      console.error("[lib/store:getProductBySlug] Unexpected exception:", err);
    }
  }

  const store = getLocalStoreData();
  let prods: any[] = Array.isArray(store?.products) ? store.products : [];
  if (prods.length === 0) {
    try {
      const { loadMockStore } = await import("@/lib/mock-data/admin-store");
      const mockStore = loadMockStore();
      if (mockStore?.products) prods = mockStore.products;
    } catch { }
  }
  const p = prods.find((p) => p.slug === slug && p.is_active);
  if (!p) return null;
  return normalizeStoreProduct(p);
}

export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  const store = getLocalStoreData();
  const prods = Array.isArray(store?.products) ? store.products : [];
  const map = new Map(prods.map((p) => [p.id, p]));
  const result: Product[] = [];
  for (const id of ids) {
    const item = map.get(id);
    if (item && item.is_active) {
      result.push(item);
    }
  }
  return result;
}

export async function getBestsellerProducts(limit = 10): Promise<Product[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      const supabase = await createClient();
      const { data: orderItems, error: itemsError } = await (supabase
        .from("order_items")
        .select(`product_id, quantity, orders!inner(order_status, payment_status)`) as any)
        .not("product_id", "is", null)
        .not("orders.order_status", "in", `("cancelled","rejected")`)
        .in("orders.payment_status", ["paid"]);

      if (!itemsError && orderItems && orderItems.length > 0) {
        const salesMap = new Map<string, number>();
        for (const item of orderItems as any[]) {
          if (item.product_id) {
            const current = salesMap.get(item.product_id) || 0;
            salesMap.set(item.product_id, current + (Number(item.quantity) || 1));
          }
        }
        const sortedProductIds = Array.from(salesMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, limit)
          .map(([id]) => id);

        if (sortedProductIds.length > 0) {
          const allProds = await getAllProducts();
          const prodMap = new Map(allProds.map((p) => [p.id, p]));
          const result: Product[] = [];
          for (const id of sortedProductIds) {
            const found = prodMap.get(id);
            if (found && found.is_active) {
              result.push(found);
            }
          }
          if (result.length > 0) return result;
        }
      }
    } catch { }
  }

  const store = getLocalStoreData();
  const orders = Array.isArray((store as any)?.orders) ? (store as any).orders : [];
  const salesMap = new Map<string, number>();
  for (const order of orders) {
    const isPaid = ["paid", "succeeded", "completed"].includes(String(order.payment_status).toLowerCase());
    const isNotCancelled = !["cancelled", "rejected"].includes(String(order.order_status).toLowerCase());
    if (isPaid && isNotCancelled && Array.isArray(order.items)) {
      for (const item of order.items) {
        if (item.product_id) {
          const current = salesMap.get(item.product_id) || 0;
          salesMap.set(item.product_id, current + (Number(item.quantity) || 1));
        }
      }
    }
  }

  if (salesMap.size > 0) {
    const sortedProductIds = Array.from(salesMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id);
    const allProds = await getAllProducts();
    const prodMap = new Map(allProds.map((p) => [p.id, p]));
    const result: Product[] = [];
    for (const id of sortedProductIds) {
      const found = prodMap.get(id);
      if (found && found.is_active) result.push(found);
    }
    return result;
  }
  return [];
}

export async function getNewlyAddedProducts(limit = 20): Promise<Product[]> {
  const allProds = await getAllProducts();
  const sorted = [...allProds]
    .filter((p) => p.is_active)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return sorted.slice(0, limit);
}

export async function getExploreProducts(limit = 12): Promise<Product[]> {
  const allProds = await getAllProducts();
  return allProds.filter((p) => p.is_active).slice(0, limit);
}

export async function getFestiveOffer(): Promise<{
  offer: FestiveOffer;
  products: Product[];
}> {
  return {
    offer: {
      enabled: false,
      title: "",
      subtitle: "",
      product_ids: [],
      updated_at: new Date().toISOString(),
    },
    products: [],
  };
}

/**
 * Storefront Loved Products are persisted cleanly client-side via localStorage
 * without querying nonexistent products.is_loved columns in Supabase.
 */
export async function getLovedProducts(
  limit = MAX_LOVED_PRODUCTS
): Promise<Product[]> {
  void limit;
  return [];
}
