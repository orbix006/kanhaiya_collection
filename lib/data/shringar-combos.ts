import fs from "node:fs";
import path from "node:path";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { getAllProducts, type Product } from "@/lib/store";

export interface ShringarComboItem {
  id: string;
  combo_id: string;
  product_id: string;
  custom_label: string | null;
  size_info: string | null;
  hotspot_x: number;
  hotspot_y: number;
  display_order: number;
  // Hydrated live product fields from DB / Store
  product_name: string;
  product_slug: string;
  product_price: number;
  product_compare_at_price: number | null;
  product_image_url: string | null;
  product_stock: number;
  product_is_active: boolean;
  product_size_label: string | null;
}

export interface ShringarCombo {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  image_path?: string | null;
  display_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  items: ShringarComboItem[];
  total_price: number;
}

export interface SaveShringarComboItemInput {
  id?: string;
  product_id: string;
  custom_label?: string | null;
  size_info?: string | null;
  hotspot_x: number;
  hotspot_y: number;
  display_order?: number;
}

export interface SaveShringarComboInput {
  id?: string;
  title: string;
  subtitle?: string | null;
  image_url: string;
  image_path?: string | null;
  display_order?: number;
  is_active: boolean;
  items: SaveShringarComboItemInput[];
}

export interface LocalComboRecord {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  image_path?: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  items: Array<{
    id: string;
    combo_id: string;
    product_id: string;
    custom_label: string | null;
    size_info: string | null;
    hotspot_x: number;
    hotspot_y: number;
    display_order: number;
  }>;
}

const LOCAL_COMBOS_PATH = path.join(process.cwd(), "data", "shringar_combos.json");

export function clampCoordinate(val: unknown, fallback = 50): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(96, Math.max(4, n)) * 100) / 100;
}

export function isCombosTableMissingError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || "");
  const msg = (err.message || "").toLowerCase();
  if (code === "42P01" || code === "PGRST205") return true;
  return (
    msg.includes("shringar_combos") &&
    (msg.includes("does not exist") || msg.includes("could not find the table"))
  );
}

export function readLocalShringarCombos(): LocalComboRecord[] {
  try {
    if (!fs.existsSync(LOCAL_COMBOS_PATH)) {
      return [];
    }
    const raw = fs.readFileSync(LOCAL_COMBOS_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalComboRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalShringarCombos(combos: LocalComboRecord[]): void {
  const dir = path.dirname(LOCAL_COMBOS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(LOCAL_COMBOS_PATH, JSON.stringify(combos, null, 2), "utf8");
}

function resolveProductPrimaryImage(product: Product): string | null {
  if (product.image_url) return product.image_url;
  const imgs = Array.isArray(product.images) ? product.images : [];
  const primary = imgs.find((i) => i.is_primary) || imgs[0];
  return primary?.image_url || null;
}

function hydrateComboItems(
  rawItems: any[],
  productMap: Map<string, Product>,
  options: { includeInactiveProducts?: boolean } = {}
): ShringarComboItem[] {
  const sorted = [...(Array.isArray(rawItems) ? rawItems : [])].sort(
    (a, b) => Number(a?.display_order ?? 0) - Number(b?.display_order ?? 0)
  );

  const hydrated: ShringarComboItem[] = [];

  for (const row of sorted) {
    const product = productMap.get(String(row.product_id));
    if (!product) continue;
    if (!options.includeInactiveProducts && product.is_active === false) {
      continue;
    }

    const livePrice = Number(product.base_price ?? (product as any).price ?? 0);
    const liveCompare =
      product.compare_at_price !== undefined && product.compare_at_price !== null
        ? Number(product.compare_at_price)
        : null;
    const liveStock = Number(product.stock_quantity ?? (product as any).stock ?? 0);

    hydrated.push({
      id: String(row.id),
      combo_id: String(row.combo_id),
      product_id: String(row.product_id),
      custom_label: row.custom_label ? String(row.custom_label) : null,
      size_info: row.size_info ? String(row.size_info) : null,
      hotspot_x: clampCoordinate(row.hotspot_x, 50),
      hotspot_y: clampCoordinate(row.hotspot_y, 50),
      display_order: Number(row.display_order ?? 0),
      product_name: product.name,
      product_slug: product.slug,
      product_price: livePrice,
      product_compare_at_price: liveCompare,
      product_image_url: resolveProductPrimaryImage(product),
      product_stock: liveStock,
      product_is_active: Boolean(product.is_active !== false),
      product_size_label: product.size_label || null,
    });
  }

  return hydrated;
}

function buildComboObject(
  comboRow: any,
  productMap: Map<string, Product>,
  options: { includeInactiveProducts?: boolean } = {}
): ShringarCombo {
  const rawItems = Array.isArray(comboRow.shringar_combo_items)
    ? comboRow.shringar_combo_items
    : Array.isArray(comboRow.items)
      ? comboRow.items
      : [];

  const items = hydrateComboItems(rawItems, productMap, options);
  const totalPrice = items.reduce((sum, item) => sum + item.product_price, 0);

  return {
    id: String(comboRow.id),
    title: String(comboRow.title || ""),
    subtitle: comboRow.subtitle ? String(comboRow.subtitle) : null,
    image_url: String(comboRow.image_url || ""),
    image_path: comboRow.image_path ? String(comboRow.image_path) : null,
    display_order: Number(comboRow.display_order ?? 0),
    is_active: Boolean(comboRow.is_active !== false),
    created_at: comboRow.created_at,
    updated_at: comboRow.updated_at,
    items,
    total_price: Math.round(totalPrice * 100) / 100,
  };
}

/**
 * Fetches active "Shop the Combo" lookbook ensembles from Supabase (or local
 * persisted store in dev without Supabase), hydrated with live product prices & stock.
 * Never returns hardcoded/mock items.
 */
export async function getActiveShringarCombos(): Promise<ShringarCombo[]> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const [products, combosRes] = await Promise.all([
        getAllProducts(),
        (supabase as any)
          .from("shringar_combos")
          .select(`
            id,
            title,
            subtitle,
            image_url,
            image_path,
            display_order,
            is_active,
            created_at,
            updated_at,
            shringar_combo_items (
              id,
              combo_id,
              product_id,
              custom_label,
              size_info,
              hotspot_x,
              hotspot_y,
              display_order
            )
          `)
          .eq("is_active", true)
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: true }),
      ]);

      const productMap = new Map(products.map((p) => [p.id, p]));
      const { data, error } = combosRes;

      if (!error && Array.isArray(data)) {
        return data
          .map((row: any) => buildComboObject(row, productMap))
          .filter((combo: ShringarCombo) => combo.image_url && combo.items.length > 0);
      }

      if (error && !isCombosTableMissingError(error)) {
        console.warn("[getActiveShringarCombos] Supabase query error:", error.message);
      }

      const localRecords = readLocalShringarCombos();
      return localRecords
        .filter((c) => c.is_active)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
        .map((row) => buildComboObject(row, productMap))
        .filter((combo) => combo.image_url && combo.items.length > 0);
    } catch {
      // Fall through if Supabase query failed unexpectedly
    }
  }

  const products = await getAllProducts();
  const productMap = new Map(products.map((p) => [p.id, p]));

  // Local file persistence fallback ONLY when Supabase is unconfigured or table not migrated yet
  const localRecords = readLocalShringarCombos();
  return localRecords
    .filter((c) => c.is_active)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map((row) => buildComboObject(row, productMap))
    .filter((combo) => combo.image_url && combo.items.length > 0);
}

export interface ShringarComboQueryError {
  code?: string;
  message: string;
  hint?: string;
}

/**
 * Fetches all combos (active & inactive) for the Admin Panel Combo Builder.
 */
export async function getAllShringarCombosAdmin(): Promise<{
  combos: ShringarCombo[];
  storageMode: "supabase" | "local";
  tableMissing: boolean;
  queryError?: ShringarComboQueryError | null;
}> {
  const products = await getAllProducts();
  const productMap = new Map(products.map((p) => [p.id, p]));

  if (isSupabaseConfigured()) {
    const selectClause = `
      id,
      title,
      subtitle,
      image_url,
      image_path,
      display_order,
      is_active,
      created_at,
      updated_at,
      shringar_combo_items (
        id,
        combo_id,
        product_id,
        custom_label,
        size_info,
        hotspot_x,
        hotspot_y,
        display_order
      )
    `;

    try {
      const useService = isSupabaseServiceConfigured();
      let db: any = useService ? createServiceClient() : await createClient();

      let { data, error } = await db
        .from("shringar_combos")
        .select(selectClause)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: true });

      // If service_role key is invalid/misconfigured, fall back to authenticated session client
      if (
        error &&
        useService &&
        String(error.message || "").toLowerCase().includes("invalid api key")
      ) {
        console.warn(
          "[getAllShringarCombosAdmin] SUPABASE_SERVICE_ROLE_KEY rejected (Invalid API key); falling back to authenticated session client."
        );
        db = await createClient();
        const retry = await db
          .from("shringar_combos")
          .select(selectClause)
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: true });
        data = retry.data;
        error = retry.error;
      }

      if (!error && Array.isArray(data)) {
        return {
          combos: data.map((row: any) =>
            buildComboObject(row, productMap, { includeInactiveProducts: true })
          ),
          storageMode: "supabase",
          tableMissing: false,
          queryError: null,
        };
      }

      if (isCombosTableMissingError(error)) {
        const localRecords = readLocalShringarCombos();
        return {
          combos: localRecords
            .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
            .map((row) => buildComboObject(row, productMap, { includeInactiveProducts: true })),
          storageMode: "local",
          tableMissing: true,
          queryError: null,
        };
      }

      if (error) {
        console.error("[getAllShringarCombosAdmin] Supabase query error:", {
          code: error.code,
          message: error.message,
          hint: error.hint,
        });
        const localRecords = readLocalShringarCombos();
        return {
          combos: localRecords
            .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
            .map((row) => buildComboObject(row, productMap, { includeInactiveProducts: true })),
          storageMode: "local",
          tableMissing: false,
          queryError: {
            code: error.code ? String(error.code) : undefined,
            message: String(error.message || "Supabase query failed"),
            hint: error.hint ? String(error.hint) : undefined,
          },
        };
      }
    } catch (err: any) {
      console.error("[getAllShringarCombosAdmin] Unexpected error:", err);
      const localRecords = readLocalShringarCombos();
      return {
        combos: localRecords
          .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
          .map((row) => buildComboObject(row, productMap, { includeInactiveProducts: true })),
        storageMode: "local",
        tableMissing: false,
        queryError: {
          message: err?.message || "Unexpected error querying shringar_combos",
        },
      };
    }
  }

  const localRecords = readLocalShringarCombos();
  return {
    combos: localRecords
      .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
      .map((row) => buildComboObject(row, productMap, { includeInactiveProducts: true })),
    storageMode: "local",
    tableMissing: false,
    queryError: null,
  };
}
