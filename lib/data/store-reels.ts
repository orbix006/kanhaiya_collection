import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { getAllProducts, type Product } from "@/lib/store";

export interface StoreReel {
  id: string;
  title: string;
  video_url: string;
  thumbnail_url: string | null;
  instagram_url: string | null;
  linked_product_id: string | null;
  product_slug: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  linked_product: {
    id: string;
    name: string;
    slug: string;
    price: number;
    image_url: string | null;
  } | null;
}

export interface StoreReelQueryError {
  code?: string;
  message: string;
  details?: string;
}

function isReelsTableMissingError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || "");
  const msg = String(error.message || "").toLowerCase();
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    (msg.includes("relation") && msg.includes("does not exist")) ||
    (msg.includes("could not find the table") && msg.includes("store_reels"))
  );
}

function mapReelRow(
  row: any,
  productMap: Map<string, Product>,
  productBySlug?: Map<string, Product>
): StoreReel {
  const linkedProd =
    (row.linked_product_id ? productMap.get(String(row.linked_product_id)) : null) ||
    (row.product_slug && productBySlug
      ? productBySlug.get(String(row.product_slug))
      : null) ||
    null;

  return {
    id: String(row.id),
    title: row.title || "",
    video_url: row.video_url || "",
    thumbnail_url: row.thumbnail_url || null,
    instagram_url: row.instagram_url || null,
    linked_product_id: row.linked_product_id ? String(row.linked_product_id) : null,
    product_slug: row.product_slug ? String(row.product_slug) : linkedProd?.slug || null,
    sort_order: Number(row.sort_order ?? 0),
    is_active: row.is_active !== false,
    created_at: row.created_at || new Date().toISOString(),
    linked_product: linkedProd
      ? {
          id: linkedProd.id,
          name: linkedProd.name,
          slug: linkedProd.slug,
          price: Number(linkedProd.base_price ?? 0),
          image_url: linkedProd.image_url || null,
        }
      : null,
  };
}

export async function getActiveStoreReels(): Promise<StoreReel[]> {
  if (!isSupabaseConfigured()) return [];

  try {
    const [supabase, products] = await Promise.all([
      createClient(),
      getAllProducts(),
    ]);
    const productMap = new Map(products.map((p) => [p.id, p]));
    const productBySlug = new Map(products.map((p) => [p.slug, p]));

    const { data, error } = await (supabase as any)
      .from("store_reels")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[getActiveStoreReels] Supabase query error:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      return [];
    }

    if (!Array.isArray(data) || data.length === 0) {
      return [];
    }

    return data
      .map((row: any) => mapReelRow(row, productMap, productBySlug))
      .filter((r) => Boolean(r.video_url || r.instagram_url));
  } catch (err) {
    console.warn("[getActiveStoreReels] Unexpected error:", err);
    return [];
  }
}

export async function getAllStoreReelsAdmin(): Promise<{
  reels: StoreReel[];
  tableMissing: boolean;
  queryError: StoreReelQueryError | null;
}> {
  if (!isSupabaseConfigured()) {
    return { reels: [], tableMissing: false, queryError: null };
  }

  try {
    const client = isSupabaseServiceConfigured()
      ? createServiceClient()
      : await createClient();
    const [reelsRes, products] = await Promise.all([
      (client as any)
        .from("store_reels")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
      getAllProducts(),
    ]);

    if (reelsRes.error) {
      console.error("[getAllStoreReelsAdmin] Supabase query error:", {
        code: reelsRes.error.code,
        message: reelsRes.error.message,
        details: reelsRes.error.details,
        hint: reelsRes.error.hint,
      });
      const tableMissing = isReelsTableMissingError(reelsRes.error);
      return {
        reels: [],
        tableMissing,
        queryError: {
          code: reelsRes.error.code ? String(reelsRes.error.code) : undefined,
          message: String(reelsRes.error.message || "Unknown Supabase error"),
          details: reelsRes.error.details ? String(reelsRes.error.details) : undefined,
        },
      };
    }

    const productMap = new Map(products.map((p) => [p.id, p]));
    const productBySlug = new Map(products.map((p) => [p.slug, p]));
    const reels = Array.isArray(reelsRes.data)
      ? reelsRes.data.map((row: any) => mapReelRow(row, productMap, productBySlug))
      : [];

    return { reels, tableMissing: false, queryError: null };
  } catch (err: any) {
    console.error("[getAllStoreReelsAdmin] Unexpected error:", err);
    return {
      reels: [],
      tableMissing: false,
      queryError: {
        message: err?.message || "Unexpected error querying store_reels.",
      },
    };
  }
}
