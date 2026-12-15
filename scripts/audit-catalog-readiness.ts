/**
 * Catalog Readiness Audit Generator (Part D)
 *
 * Scans active catalog products and categories to produce `docs/CATALOG_TODO.md`:
 *   1. Products with fewer than 3 photos
 *   2. Products missing descriptions
 *   3. Categories with fewer than 6 products
 *
 * Run: npx tsx scripts/audit-catalog-readiness.ts
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { CANONICAL_CATEGORIES } from "../lib/catalog/taxonomy";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

interface AuditProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category_id: string | null;
  imageCount: number;
}

interface AuditCategory {
  id: string;
  name: string;
  slug: string;
}

async function loadData(): Promise<{
  source: string;
  products: AuditProduct[];
  categories: AuditCategory[];
}> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (url && key && !url.includes("placeholder-project")) {
    try {
      const client = createClient(url, key);
      const [{ data: prodData, error: prodErr }, { data: catData, error: catErr }] =
        await Promise.all([
          client
            .from("products")
            .select("id, name, slug, description, category_id, is_active, product_images(id)")
            .eq("is_active", true),
          client
            .from("categories")
            .select("id, name, slug, is_active")
            .eq("is_active", true),
        ]);

      if (!prodErr && Array.isArray(prodData)) {
        return {
          source: "Supabase",
          products: prodData.map((p: any) => ({
            id: p.id,
            name: p.name,
            slug: p.slug,
            description: p.description || null,
            category_id: p.category_id || null,
            imageCount: Array.isArray(p.product_images) ? p.product_images.length : 0,
          })),
          categories: Array.isArray(catData) && !catErr
            ? catData.map((c: any) => ({ id: c.id, name: c.name, slug: c.slug }))
            : [],
        };
      }
    } catch {
      // Fallback below
    }
  }

  const storePath = path.join(process.cwd(), "data", "ecomm_store.json");
  if (fs.existsSync(storePath)) {
    const raw = JSON.parse(fs.readFileSync(storePath, "utf8"));
    return {
      source: "data/ecomm_store.json (offline fallback)",
      products: (Array.isArray(raw.products) ? raw.products : [])
        .filter((p: any) => p.is_active !== false)
        .map((p: any) => ({
          id: p.id,
          name: p.name,
          slug: p.slug,
          description: p.description || null,
          category_id: p.category_id || null,
          imageCount: Array.isArray(p.images)
            ? p.images.length
            : p.image_url
              ? 1
              : 0,
        })),
      categories: (Array.isArray(raw.categories) ? raw.categories : [])
        .filter((c: any) => c.is_active !== false)
        .map((c: any) => ({ id: c.id, name: c.name, slug: c.slug })),
    };
  }

  return { source: "none", products: [], categories: [] };
}

async function main() {
  const { source, products, categories } = await loadData();

  const lowPhotos = products.filter((p) => p.imageCount < 3);
  const missingDescription = products.filter(
    (p) => !p.description || p.description.trim().length < 15
  );

  const countByCat = new Map<string, number>();
  for (const p of products) {
    if (p.category_id) {
      countByCat.set(p.category_id, (countByCat.get(p.category_id) || 0) + 1);
    }
  }

  const thinCategories: Array<{ name: string; slug: string; count: number }> = [];
  if (categories.length > 0) {
    for (const c of categories) {
      const cnt = countByCat.get(c.id) || 0;
      if (cnt < 6) thinCategories.push({ name: c.name, slug: c.slug, count: cnt });
    }
  } else {
    for (const c of CANONICAL_CATEGORIES) {
      thinCategories.push({ name: c.name, slug: c.slug, count: 0 });
    }
  }

  const lines: string[] = [
    "# Catalog Readiness TODO (`docs/CATALOG_TODO.md`)",
    "",
    `> Source scanned: **${source}** | Active products: **${products.length}** | Generated: ${new Date().toISOString()}`,
    "",
    "Run `npx tsx scripts/audit-catalog-readiness.ts` whenever new products or photos are uploaded to refresh this checklist.",
    "",
    `## 1. Products With Fewer Than 3 Photos (${lowPhotos.length})`,
    "",
    ...(lowPhotos.length > 0
      ? lowPhotos.map(
          (p) => `- [ ] **${p.name}** (\`/shop/product/${p.slug}\`) — currently **${p.imageCount}** photo(s)`
        )
      : products.length === 0
        ? ["- [ ] No products scanned in local offline fallback — re-run with Supabase connection to list all live catalog items."]
        : ["- All scanned products have 3+ photos."]),
    "",
    `## 2. Products Missing Descriptions (${missingDescription.length})`,
    "",
    ...(missingDescription.length > 0
      ? missingDescription.map(
          (p) => `- [ ] **${p.name}** (\`/shop/product/${p.slug}\`) — add fabric, work, and sizing description`
        )
      : products.length === 0
        ? ["- [ ] Re-run with Supabase connection to audit live product descriptions."]
        : ["- All scanned products have descriptions."]),
    "",
    `## 3. Categories With Fewer Than 6 Products (${thinCategories.length})`,
    "",
    ...(thinCategories.length > 0
      ? thinCategories.map(
          (c) => `- [ ] **${c.name}** (\`/shop?category=${c.slug}\`) — currently **${c.count}** product(s) (target: >= 6)`
        )
      : ["- All categories have 6 or more active products."]),
    "",
  ];

  fs.writeFileSync(
    path.join(process.cwd(), "docs", "CATALOG_TODO.md"),
    lines.join("\n"),
    "utf8"
  );
  console.log(`Updated docs/CATALOG_TODO.md from ${source} (${products.length} products).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
