/**
 * Size-Wise Product Consolidation Script (DRY-RUN by default)
 *
 * Groups separate size-wise Laddu Gopal products (Sizes 0..14 and "Free size")
 * by normalized base name into a single parent product + `product_variants` rows,
 * records 301 redirect mappings (`data/product-redirects.json` and `product_slug_redirects`),
 * and reports products needing additional photography in `docs/PRODUCTS_NEEDING_MORE_PHOTOS.md`.
 *
 * Usage:
 *   DRY RUN (default, zero writes): npx tsx scripts/migrate-size-variants.ts
 *   APPLY CHANGES (after review):  npx tsx scripts/migrate-size-variants.ts --apply
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

interface RawProductRow {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  price?: number;
  base_price?: number;
  compare_at_price?: number | null;
  stock?: number;
  stock_quantity?: number;
  category_id: string | null;
  size_label?: string | null;
  is_active: boolean;
  images?: Array<{ image_url?: string; url?: string }>;
  product_images?: Array<{ image_url?: string; url?: string }>;
}

interface ProposedVariant {
  oldId: string;
  oldSlug: string;
  size: string;
  sortOrder: number;
  sku: string | null;
  price: number;
  mrp: number | null;
  stock: number;
}

interface ProposedGroup {
  normalizedBase: string;
  parentTitle: string;
  parentSlug: string;
  parentId: string;
  categoryId: string | null;
  variants: ProposedVariant[];
  redirects: Array<{ oldSlug: string; parentSlug: string; size: string }>;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function parseSizeAndBaseName(rawName: string, explicitSize?: string | null): {
  baseName: string;
  size: string;
  sortOrder: number;
} {
  const cleanName = (rawName || "").replace(/\s+/g, " ").trim();

  // Check "Free size"
  if (/\bfree\s*size\b/i.test(cleanName) || /\bfree\s*size\b/i.test(explicitSize || "")) {
    return {
      baseName: cleanName.replace(/[\(\[-]*\s*\bfree\s*size\b\s*[\)\]]*/gi, "").trim(),
      size: "Free size",
      sortOrder: 99,
    };
  }

  // Match patterns like "Size 3", "No. 3", "3 No.", "(Size-3)", "- 3 Number"
  const sizePatterns = [
    /[\(\[-]*\s*\bsize[\s:\-]*(\d{1,2})\b\s*[\)\]]*/i,
    /[\(\[-]*\s*\bno\.?[\s:\-]*(\d{1,2})\b\s*[\)\]]*/i,
    /[\(\[-]*\s*\b(\d{1,2})\s*(?:no\.?|number)\b\s*[\)\]]*/i,
  ];

  for (const regex of sizePatterns) {
    const match = cleanName.match(regex);
    if (match && match[1]) {
      const sizeNum = Number(match[1]);
      if (sizeNum >= 0 && sizeNum <= 14) {
        const stripped = cleanName
          .replace(regex, " ")
          .replace(/\s*[-–|]+\s*$/, "")
          .replace(/\s+/g, " ")
          .trim();
        return {
          baseName: stripped || cleanName,
          size: `Size ${sizeNum}`,
          sortOrder: sizeNum,
        };
      }
    }
  }

  if (explicitSize && explicitSize.trim()) {
    const numMatch = explicitSize.match(/\d{1,2}/);
    const sortOrder = numMatch ? Number(numMatch[0]) : 50;
    return {
      baseName: cleanName,
      size: numMatch ? `Size ${sortOrder}` : explicitSize.trim(),
      sortOrder,
    };
  }

  return {
    baseName: cleanName,
    size: "Free size",
    sortOrder: 99,
  };
}

export function buildProposedVariantGroups(rows: RawProductRow[]): {
  groups: ProposedGroup[];
  lowPhotoProducts: Array<{ id: string; name: string; slug: string; imageCount: number }>;
} {
  const buckets = new Map<string, Array<{ row: RawProductRow; parsed: ReturnType<typeof parseSizeAndBaseName> }>>();
  const lowPhotoProducts: Array<{ id: string; name: string; slug: string; imageCount: number }> = [];

  for (const row of rows) {
    if (row.is_active === false) continue;
    const imgs = row.product_images || row.images || [];
    if (imgs.length < 2) {
      lowPhotoProducts.push({
        id: row.id,
        name: row.name,
        slug: row.slug,
        imageCount: imgs.length,
      });
    }

    const parsed = parseSizeAndBaseName(row.name, row.size_label);
    const key = `${row.category_id || "root"}::${parsed.baseName.toLowerCase()}`;
    const list = buckets.get(key) || [];
    list.push({ row, parsed });
    buckets.set(key, list);
  }

  const groups: ProposedGroup[] = [];

  for (const [, entries] of buckets.entries()) {
    if (entries.length <= 1) continue;

    entries.sort((a, b) => a.parsed.sortOrder - b.parsed.sortOrder);
    const primary = entries[0];
    const parentSlug = slugify(primary.parsed.baseName) || primary.row.slug;

    const variants: ProposedVariant[] = entries.map(({ row, parsed }) => ({
      oldId: row.id,
      oldSlug: row.slug,
      size: parsed.size,
      sortOrder: parsed.sortOrder,
      sku: row.sku || null,
      price: Number(row.price ?? row.base_price ?? 0),
      mrp: row.compare_at_price ? Number(row.compare_at_price) : null,
      stock: Number(row.stock ?? row.stock_quantity ?? 0),
    }));

    const redirects = variants
      .filter((v) => v.oldSlug !== parentSlug)
      .map((v) => ({
        oldSlug: v.oldSlug,
        parentSlug,
        size: v.size,
      }));

    groups.push({
      normalizedBase: primary.parsed.baseName.toLowerCase(),
      parentTitle: primary.parsed.baseName,
      parentSlug,
      parentId: primary.row.id,
      categoryId: primary.row.category_id,
      variants,
      redirects,
    });
  }

  return { groups, lowPhotoProducts };
}

async function fetchCatalogRows(): Promise<{ source: string; rows: RawProductRow[] }> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (
    supabaseUrl &&
    serviceKey &&
    !supabaseUrl.includes("placeholder-project")
  ) {
    try {
      const client = createClient(supabaseUrl, serviceKey);
      const { data, error } = await client
        .from("products")
        .select("id, name, slug, sku, price, stock, category_id, size_label, is_active, product_images(url)")
        .eq("is_active", true);

      if (!error && Array.isArray(data)) {
        return { source: "supabase", rows: data as unknown as RawProductRow[] };
      }
    } catch {
      // fallback to local file store below
    }
  }

  const storePath = path.join(process.cwd(), "data", "ecomm_store.json");
  if (fs.existsSync(storePath)) {
    const parsed = JSON.parse(fs.readFileSync(storePath, "utf8"));
    return {
      source: "data/ecomm_store.json",
      rows: Array.isArray(parsed?.products) ? parsed.products : [],
    };
  }

  return { source: "empty", rows: [] };
}

async function main() {
  const applyMode = process.argv.includes("--apply");
  const { source, rows } = await fetchCatalogRows();
  const { groups, lowPhotoProducts } = buildProposedVariantGroups(rows);

  console.log(`\n=== Size-Variant Migration (${applyMode ? "APPLY MODE" : "DRY-RUN PREVIEW"}) ===`);
  console.log(`Source: ${source} | Active products inspected: ${rows.length}`);
  console.log(`Proposed consolidated parent groups: ${groups.length}`);
  console.log(`Products needing >=2 photos: ${lowPhotoProducts.length}\n`);

  for (const g of groups) {
    console.log(`• Parent: "${g.parentTitle}" -> /shop/product/${g.parentSlug}`);
    for (const v of g.variants) {
      console.log(
        `    - ${v.size.padEnd(10)} | ₹${v.price} | stock=${v.stock} | sku=${v.sku || "-"} | from /shop/product/${v.oldSlug}`
      );
    }
  }

  if (!applyMode) {
    console.log("\nDRY-RUN complete. No database records or files were modified.");
    console.log("Review the proposed groups above, then re-run with `--apply` to persist variants and 301 redirects.\n");
    return;
  }

  // Write local redirects map
  const redirectsMap: Record<string, { parentSlug: string; size: string }> = {};
  for (const g of groups) {
    for (const r of g.redirects) {
      redirectsMap[r.oldSlug] = { parentSlug: r.parentSlug, size: r.size };
    }
  }
  fs.writeFileSync(
    path.join(process.cwd(), "data", "product-redirects.json"),
    JSON.stringify(redirectsMap, null, 2),
    "utf8"
  );

  // Update Supabase when configured with service role key
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (supabaseUrl && serviceKey && source === "supabase") {
    const client = createClient(supabaseUrl, serviceKey);
    for (const g of groups) {
      await client
        .from("products")
        .update({ name: g.parentTitle, slug: g.parentSlug })
        .eq("id", g.parentId);

      for (const v of g.variants) {
        await client.from("product_variants").upsert(
          {
            product_id: g.parentId,
            size_label: v.size,
            price: v.price,
            compare_at_price: v.mrp,
            stock: v.stock,
            sku: v.sku,
            sort_order: v.sortOrder,
            is_active: true,
          },
          { onConflict: "product_id,size_label" }
        );

        if (v.oldId !== g.parentId) {
          await client.from("product_slug_redirects").upsert(
            {
              old_slug: v.oldSlug,
              parent_product_id: g.parentId,
              parent_slug: g.parentSlug,
              size_label: v.size,
            },
            { onConflict: "old_slug" }
          );
          await client.from("products").update({ is_active: false }).eq("id", v.oldId);
        }
      }
    }
    console.log("Applied variant consolidations and redirects to Supabase.");
  }

  // Update TODO photo checklist
  const todoLines = [
    "# Products Needing More Photos (TODO)",
    "",
    `Generated: ${new Date().toISOString()} (${lowPhotoProducts.length} items with < 2 photos)`,
    "",
    ...lowPhotoProducts.map(
      (p) => `- [ ] ${p.name} (\`/shop/product/${p.slug}\`) — currently ${p.imageCount} image(s)`
    ),
  ];
  fs.writeFileSync(
    path.join(process.cwd(), "docs", "PRODUCTS_NEEDING_MORE_PHOTOS.md"),
    todoLines.join("\n") + "\n",
    "utf8"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
