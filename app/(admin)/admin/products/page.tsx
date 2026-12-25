import { verifyAdminCaller } from "@/lib/auth/admin";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { ProductManager } from "@/components/admin/product-manager";
import { getAllActiveCategories } from "@/lib/data/homepage";
import { type ProductDetail, type ProductVariant } from "@/lib/data/products";
import { sortVariantsByPoshakSize } from "@/lib/catalog/poshak-sizes";
import { isSizedCategory } from "@/lib/sizing";
import { Package, Sparkles } from "lucide-react";
import type { Category } from "@/lib/data/homepage";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Product Catalog Management | Admin Dashboard",
  description:
    "Manage store products, image galleries, variants, pricing, inventory stock, and catalog visibility.",
};

function mapDbProductToAdminDetail(p: any): ProductDetail {
  const rawCat = Array.isArray(p.category) ? p.category[0] : p.category;
  const rawImages = Array.isArray(p.images) ? p.images : [];

  const sortedImages = [...rawImages]
    .sort(
      (a, b) =>
        (a.sort_order ?? a.display_order ?? 0) -
        (b.sort_order ?? b.display_order ?? 0)
    )
    .map((img: any) => ({
      id: img.id,
      product_id: img.product_id,
      image_url: img.url || img.image_url,
      storage_path: img.storage_path || null,
      alt_text: img.alt_text || null,
      display_order: img.sort_order ?? img.display_order ?? 0,
      is_primary: Boolean(img.is_primary),
      color_name: img.color_name ? String(img.color_name).trim() : null,
    }));

  const hasSizing = isSizedCategory({
    categoryName: rawCat?.name,
    categorySlug: rawCat?.slug,
    productName: p.name,
    productSlug: p.slug,
  });

  const rawVariants = hasSizing && Array.isArray(p.variants) ? p.variants : [];
  const sortedRawVariants = [...rawVariants].sort((a: any, b: any) => {
    const aOrder = Number(a?.sort_order ?? Number.MAX_SAFE_INTEGER);
    const bOrder = Number(b?.sort_order ?? Number.MAX_SAFE_INTEGER);
    return aOrder - bOrder;
  });
  const mappedVariants: ProductVariant[] = sortVariantsByPoshakSize(
    sortedRawVariants.map((v: any) => ({
      id: v.id,
      product_id: v.product_id || p.id,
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
      color_name: v.color_name ? String(v.color_name).trim() : null,
      is_active: v.is_active !== false,
    }))
  );

  const inStockVariants = mappedVariants.filter(
    (v) => v.is_active !== false && Number(v.price ?? 0) > 0 && Number(v.stock_quantity ?? 0) > 0
  );
  const effectivePrice = hasSizing
    ? inStockVariants.length > 0
      ? Math.min(...inStockVariants.map((v) => Number(v.price)))
      : 0
    : Number(p.price ?? p.base_price ?? 0);
  const effectiveStock = hasSizing
    ? inStockVariants.reduce(
        (sum, v) => sum + Math.max(0, Number(v.stock_quantity ?? 0)),
        0
      )
    : Number(p.stock ?? p.stock_quantity ?? 0);

  return {
    id: p.id,
    category_id: p.category_id,
    subcategory_id: p.subcategory_id || null,
    sub_subcategory_id: p.sub_subcategory_id || null,
    name: p.name,
    slug: p.slug,
    description: p.description,
    brand: p.brand || "Kanhaiya Collection",
    sku: p.sku,
    base_price: effectivePrice,
    compare_at_price: p.compare_at_price ? Number(p.compare_at_price) : null,
    stock_quantity: effectiveStock,
    sold_count: Number(p.sold_count ?? 0),
    is_active: Boolean(p.is_active),
    is_featured_top_seller: Boolean(p.is_featured_top_seller),
    top_seller_display_order: p.top_seller_display_order
      ? Number(p.top_seller_display_order)
      : null,
    low_stock_threshold:
      p.low_stock_threshold !== null && p.low_stock_threshold !== undefined
        ? Number(p.low_stock_threshold)
        : 5,
    avg_rating: Number(p.avg_rating ?? 0),
    review_count: Number(p.review_count ?? 0),
    meta_title: p.meta_title || null,
    meta_description: p.meta_description || null,
    created_at: p.created_at,
    category: rawCat || null,
    image_url:
      sortedImages.find((img: any) => img.is_primary)?.image_url ||
      sortedImages[0]?.image_url ||
      p.image_url ||
      null,
    images: sortedImages,
    variants: mappedVariants,
    product_colors: Array.isArray(p.product_colors)
      ? p.product_colors
      : Array.isArray(p.colors)
      ? p.colors
      : [],
    color_group_slug: p.color_group_slug || null,
    batch_number: p.batch_no || p.batch_number || null,
  } as ProductDetail;
}

export default async function AdminProductsPage() {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  let products: ProductDetail[] = [];
  let categories: Category[] = [];
  let loadError: string | null = null;

  if (isConfigured) {
    try {
      const auth = await verifyAdminCaller();
      const supabase = auth.supabase;

      if (auth.authorized && !auth.isDemo) {
        // Admin-only full catalog query (bypasses column revocation on batch_no/hsn_code/low_stock_threshold)
        const queryClient = isSupabaseServiceConfigured()
          ? createServiceClient()
          : supabase;

        // Fetch categories and products in parallel instead of sequentially
        const [catsRes, prodResInitial] = await Promise.all([
          (queryClient as any)
            .from("categories")
            .select("*")
            .order("sort_order", { ascending: true }),
          isSupabaseServiceConfigured()
            ? (queryClient as any)
                .from("products")
                .select(`
                  id, name, slug, description, category_id, subcategory_id, sub_subcategory_id,
                  sku, batch_no, hsn_code, price, stock, low_stock_threshold, is_active, created_at,
                  category:categories!products_category_id_fkey(id, name, slug, parent_id),
                  images:product_images(id, product_id, url, storage_path, sort_order, is_primary),
                  variants:product_variants(id, product_id, variant_name, sku, attributes, price, compare_at_price, stock_quantity, sort_order, image_url, is_active)
                `)
                .order("created_at", { ascending: false })
            : (supabase as any)
                .from("products")
                .select(`
                  id, name, slug, description, category_id, subcategory_id, sku, price, stock, is_active, created_at,
                  category:categories!products_category_id_fkey(id, name, slug, parent_id),
                  images:product_images(id, product_id, url, storage_path, sort_order, is_primary),
                  variants:product_variants(id, product_id, variant_name, sku, attributes, price, compare_at_price, stock_quantity, sort_order, image_url, is_active)
                `)
                .order("created_at", { ascending: false }),
        ]);

        const dbCats = catsRes?.data;
        if (dbCats && dbCats.length > 0) {
          categories = dbCats.map((c: any) => ({
            id: c.id,
            parent_id: c.parent_id || null,
            name: c.name,
            slug: c.slug,
            description: c.description || null,
            image_url: c.thumbnail_url || c.image_url || null,
            display_order: Number(c.sort_order ?? c.display_order ?? 0),
            is_active: Boolean(c.is_active ?? true),
            show_on_homepage: Boolean(c.is_visible ?? c.show_on_homepage ?? true),
          })) as Category[];
        } else {
          categories = await getAllActiveCategories();
        }

        let dbProducts: any[] | null = prodResInitial?.data ?? null;
        let prodError: any = prodResInitial?.error ?? null;

        // Graceful fallback if product_variants or sub_subcategory_id is not yet in Supabase schema cache
        if (!prodError && Array.isArray(dbProducts) && dbProducts.length > 0) {
          // Best-effort enrichment for product_colors and product_images.color_name
          try {
            const [prodColRes, imgColRes] = await Promise.all([
              (queryClient as any)
                .from("products")
                .select("id, product_colors, color_group_slug"),
              (queryClient as any)
                .from("product_images")
                .select("id, color_name"),
            ]);
            const prodColorMap = new Map<string, any>();
            if (!prodColRes.error && Array.isArray(prodColRes.data)) {
              for (const row of prodColRes.data) {
                prodColorMap.set(String(row.id), row);
              }
            }
            const imgColorMap = new Map<string, string | null>();
            if (!imgColRes.error && Array.isArray(imgColRes.data)) {
              for (const row of imgColRes.data) {
                imgColorMap.set(String(row.id), row.color_name ? String(row.color_name).trim() : null);
              }
            }
            for (const p of dbProducts) {
              const extra = prodColorMap.get(String(p.id));
              if (extra) {
                p.product_colors = Array.isArray(extra.product_colors) ? extra.product_colors : [];
                p.color_group_slug = extra.color_group_slug || null;
              }
              if (Array.isArray(p.images)) {
                for (const img of p.images) {
                  if (imgColorMap.has(String(img.id))) {
                    img.color_name = imgColorMap.get(String(img.id)) || null;
                  }
                }
              }
            }
          } catch {
            // Optional columns not migrated yet; continue cleanly
          }
        }

        if (prodError) {
          console.error("[AdminProductsPage] Initial products query error:", prodError);
          const msg = String(prodError.message || "").toLowerCase();
          const code = String(prodError.code || "");
          if (
            code === "PGRST200" ||
            code === "42703" ||
            code === "42P01" ||
            msg.includes("product_variants") ||
            msg.includes("sub_subcategory_id") ||
            msg.includes("relationship")
          ) {
            const fallbackClient = isSupabaseServiceConfigured() ? queryClient : supabase;
            // First try keeping variants:product_variants in case only sub_subcategory_id is missing (42703)
            const retryWithVariants = await (fallbackClient as any)
              .from("products")
              .select(`
                id, name, slug, description, category_id, subcategory_id,
                sku, batch_no, hsn_code, price, stock, low_stock_threshold, is_active, created_at,
                category:categories!products_category_id_fkey(id, name, slug, parent_id),
                images:product_images(id, product_id, url, storage_path, sort_order, is_primary),
                variants:product_variants(id, product_id, variant_name, sku, attributes, price, compare_at_price, stock_quantity, image_url, is_active)
              `)
              .order("created_at", { ascending: false });

            if (!retryWithVariants.error) {
              dbProducts = retryWithVariants.data;
              prodError = null;
            } else {
              const retryNoVariants = await (fallbackClient as any)
                .from("products")
                .select(`
                  id, name, slug, description, category_id, subcategory_id,
                  sku, batch_no, hsn_code, price, stock, low_stock_threshold, is_active, created_at,
                  category:categories!products_category_id_fkey(id, name, slug, parent_id),
                  images:product_images(id, product_id, url, storage_path, sort_order, is_primary)
                `)
                .order("created_at", { ascending: false });
              dbProducts = retryNoVariants.data;
              prodError = retryNoVariants.error;
              if (!prodError && Array.isArray(dbProducts) && dbProducts.length > 0) {
          // Best-effort enrichment for product_colors and product_images.color_name
          try {
            const [prodColRes, imgColRes] = await Promise.all([
              (queryClient as any)
                .from("products")
                .select("id, product_colors, color_group_slug"),
              (queryClient as any)
                .from("product_images")
                .select("id, color_name"),
            ]);
            const prodColorMap = new Map<string, any>();
            if (!prodColRes.error && Array.isArray(prodColRes.data)) {
              for (const row of prodColRes.data) {
                prodColorMap.set(String(row.id), row);
              }
            }
            const imgColorMap = new Map<string, string | null>();
            if (!imgColRes.error && Array.isArray(imgColRes.data)) {
              for (const row of imgColRes.data) {
                imgColorMap.set(String(row.id), row.color_name ? String(row.color_name).trim() : null);
              }
            }
            for (const p of dbProducts) {
              const extra = prodColorMap.get(String(p.id));
              if (extra) {
                p.product_colors = Array.isArray(extra.product_colors) ? extra.product_colors : [];
                p.color_group_slug = extra.color_group_slug || null;
              }
              if (Array.isArray(p.images)) {
                for (const img of p.images) {
                  if (imgColorMap.has(String(img.id))) {
                    img.color_name = imgColorMap.get(String(img.id)) || null;
                  }
                }
              }
            }
          } catch {
            // Optional columns not migrated yet; continue cleanly
          }
        }

        if (prodError) {
                console.error("[AdminProductsPage] Fallback products query error:", prodError);
              }
            }
          }
        }

        if (!prodError && Array.isArray(dbProducts)) {
          products = dbProducts.map(mapDbProductToAdminDetail);
        } else if (prodError) {
          console.error("[AdminProductsPage] Failed to fetch products:", prodError);
          loadError = prodError.message || "Failed to load products from database.";
        }
      }
    } catch (err) {
      console.error("[AdminProductsPage] Unexpected error:", err);
      categories = [];
      products = [];
    }
  } else {
    // Offline local demo mode only (when Supabase URL is unconfigured)
    const { loadMockStore } = await import("@/lib/mock-data/admin-store");
    const store = loadMockStore();
    products = (store.products || []).map((p: any) => {
      const pImages = Array.isArray(p.images) ? p.images : [];
      const primaryImg =
        pImages.find((img: any) => img.is_primary)?.image_url ||
        pImages.find((img: any) => img.is_primary)?.url ||
        pImages[0]?.image_url ||
        pImages[0]?.url ||
        p.image_url ||
        null;

      const rawVariants = Array.isArray(p.variants) ? p.variants : [];
  const mappedVariants: ProductVariant[] = sortVariantsByPoshakSize(
    rawVariants.map((v: any) => ({
      id: v.id,
      product_id: v.product_id || p.id,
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
      color_name: v.color_name ? String(v.color_name).trim() : null,
      is_active: v.is_active !== false,
    }))
  );

  return {
        ...p,
        base_price: Number(p.base_price ?? p.price ?? 0),
        stock_quantity: Number(p.stock_quantity ?? p.stock ?? 0),
        image_url: primaryImg,
      };
    }) as any[];
    categories = (store.categories || []).map((c: any) => ({
      id: String(c.id),
      parent_id: c.parent_id || null,
      name: c.name,
      slug: c.slug,
      description: c.description || null,
      image_url: c.image_url || null,
      display_order: Number(c.display_order ?? 0),
      is_active: Boolean(c.is_active ?? true),
      show_on_homepage: Boolean(c.show_on_homepage ?? true),
    })) as Category[];
  }

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/60">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold tracking-wide uppercase mb-2">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Storefront Catalog</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Products & Inventory
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl">
            Create, edit, and organize catalog items. Manage primary and gallery images, custom product variants, pricing, stock levels, and SEO metadata.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/60 px-3 py-1.5 rounded-xl border border-border shrink-0">
          <Package className="h-4 w-4 text-primary" />
          <span>{products.length} products loaded</span>
        </div>
      </div>

      <ProductManager initialProducts={products} categories={categories} loadError={loadError} />
    </div>
  );
}
