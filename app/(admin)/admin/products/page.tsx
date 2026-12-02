import { createClient } from "@/lib/supabase/server";
import { ProductManager } from "@/components/admin/product-manager";
import { getAllActiveCategories } from "@/lib/data/homepage";
import { FALLBACK_PRODUCT_DETAILS, type ProductDetail } from "@/lib/data/products";
import { SEED_PRODUCTS, SEED_CATEGORIES } from "@/lib/mock-data/admin-store";
import { Package, Sparkles } from "lucide-react";
import type { Category } from "@/lib/data/homepage";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Product Catalog Management | Admin Dashboard",
  description:
    "Manage store products, image galleries, variants, pricing, inventory stock, and catalog visibility.",
};

export default async function AdminProductsPage() {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  let products: ProductDetail[] = [];
  let categories: Category[] = [];
  let loadError: string | null = null;

  if (isConfigured) {
    try {
      const supabase = await createClient();
      // 1. Fetch categories
      const { data: dbCats, error: catErr } = await supabase
        .from("categories")
        .select("id, name, slug, parent_id, sort_order, is_active, show_on_homepage")
        .order("sort_order", { ascending: true });

      if (dbCats && dbCats.length > 0) {
        categories = dbCats as unknown as Category[];
      } else {
        categories = await getAllActiveCategories();
      }

      // 2. Fetch all products from products table with images and category details
      const { data: dbProducts, error: prodError } = await supabase
        .from("products")
        .select(`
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
          category:categories!products_category_id_fkey(id, name, slug, parent_id),
          images:product_images(id, product_id, url, storage_path, sort_order, is_primary)
        `)
        .order("created_at", { ascending: false });

      if (prodError) {
        console.error("[AdminProductsPage] Error fetching products from Supabase:", prodError);
        // Fallback query with explicit columns without joins
        const { data: fallbackProds, error: fallbackErr } = await supabase
          .from("products")
          .select("id, category_id, subcategory_id, sub_subcategory_id, name, slug, description, sku, price, stock, is_active, created_at")
          .order("created_at", { ascending: false });

        if (fallbackErr) {
          console.error("[AdminProductsPage] Fallback query error:", fallbackErr);
          loadError = `Database error: ${prodError.message || fallbackErr.message}`;
        } else if (fallbackProds && fallbackProds.length > 0) {
          products = fallbackProds.map((p: any) => ({
            id: p.id,
            category_id: p.category_id,
            subcategory_id: p.subcategory_id || null,
            sub_subcategory_id: p.sub_subcategory_id || null,
            name: p.name,
            slug: p.slug,
            description: p.description,
            brand: "Kanhaiya Collection",
            sku: p.sku,
            base_price: Number(p.price ?? 0),
            compare_at_price: null,
            stock_quantity: Number(p.stock ?? 0),
            sold_count: 0,
            is_active: Boolean(p.is_active),
            is_featured_top_seller: false,
            top_seller_display_order: null,
            image_url: null,
            avg_rating: 0,
            review_count: 0,
            meta_title: null,
            meta_description: null,
            created_at: p.created_at,
            category: categories.find((c) => c.id === p.category_id) || null,
            images: [],
            variants: [],
            batch_number: null,
          }));
        }
      } else if (dbProducts && dbProducts.length > 0) {
        products = dbProducts.map((p: any) => {
          const rawCat = Array.isArray(p.category) ? p.category[0] : p.category;
          const rawImages = Array.isArray(p.images) ? p.images : [];

          // Sort images by sort_order / display_order
          const sortedImages = [...rawImages].sort(
            (a, b) => (a.sort_order ?? a.display_order ?? 0) - (b.sort_order ?? b.display_order ?? 0)
          ).map((img: any) => ({
            id: img.id,
            product_id: img.product_id,
            image_url: img.url || img.image_url,
            alt_text: img.alt_text || null,
            display_order: img.sort_order ?? img.display_order ?? 0,
            is_primary: Boolean(img.is_primary),
          }));

          const effectivePrice = Number(p.price ?? p.base_price ?? 0);
          const effectiveStock = Number(p.stock ?? p.stock_quantity ?? 0);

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
            avg_rating: Number(p.avg_rating ?? 0),
            review_count: Number(p.review_count ?? 0),
            meta_title: p.meta_title || null,
            meta_description: p.meta_description || null,
            created_at: p.created_at,
            category: rawCat || categories.find((c) => c.id === p.category_id) || null,
            image_url: sortedImages.find((img: any) => img.is_primary)?.image_url || sortedImages[0]?.image_url || p.image_url || null,
            images: sortedImages,
            variants: [],
            batch_number: p.batch_no || p.batch_number || null,
          };
        });
      }
    } catch (err: any) {
      console.error("[AdminProductsPage] Exception in product loading:", err);
      loadError = err?.message || "An unexpected error occurred while loading products.";
    }
  }

  // Fallback to local store ONLY if Supabase is unconfigured
  if (products.length === 0 && !isConfigured) {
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

      return {
        ...p,
        base_price: Number(p.base_price ?? p.price ?? 0),
        stock_quantity: Number(p.stock_quantity ?? p.stock ?? 0),
        image_url: primaryImg,
      };
    }) as any[];
    if (categories.length === 0) {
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
