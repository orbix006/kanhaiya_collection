import { getServerOffersConfig } from "@/lib/offers/config.server";
import {
  computeBundlePricing,
  type BundleOfferConfig,
  type BundlePricingSummary,
  type BundleSlotConfig,
} from "@/lib/offers/engine";
import { getAllProducts, type Category, type Product } from "@/lib/store";

export interface ResolvedBundleSlot extends BundleSlotConfig {
  matchedProduct: {
    id: string;
    name: string;
    slug: string;
    price: number;
    image_url: string | null;
    in_stock: boolean;
  } | null;
  displayPrice: number;
}

export interface ResolvedBundleOffer {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  badge: string;
  sizeOptions: string[];
  defaultSize: string;
  slots: ResolvedBundleSlot[];
  pricing: BundlePricingSummary;
  allSlotsInCatalog: boolean;
  matchedProductIds: string[];
}

function scoreProductMatch(
  product: Product,
  keywords: string[],
  categoryMap: Map<string, string>
): number {
  const haystack = `${product.name} ${product.slug} ${product.description || ""} ${
    (product.category_id && categoryMap.get(product.category_id)) || ""
  }`.toLowerCase();

  let score = 0;
  for (const kw of keywords) {
    const clean = kw.trim().toLowerCase();
    if (!clean) continue;
    if (product.name.toLowerCase().includes(clean)) score += 3;
    else if (haystack.includes(clean)) score += 1;
  }
  if (score > 0 && Number(product.stock_quantity || 0) > 0) {
    score += 2;
  }
  return score;
}

/**
 * Resolves configured bundles against live active products in the catalog
 * and computes individual vs bundle pricing ("You save ₹X").
 */
export function resolveBundlesAgainstCatalog(
  bundles: BundleOfferConfig[],
  products: Product[],
  categories: Category[] = []
): ResolvedBundleOffer[] {
  const activeProducts = (products || []).filter((p) => p.is_active !== false);
  const categoryMap = new Map<string, string>(
    (categories || []).map((c) => [c.id, c.name])
  );

  return (bundles || [])
    .filter((bundle) => bundle.active !== false)
    .map((bundle) => {
      const usedProductIds = new Set<string>();
      const slots: ResolvedBundleSlot[] = bundle.slots.map((slot) => {
        let matched: Product | null = null;

        if (slot.productId) {
          matched = activeProducts.find((p) => p.id === slot.productId) || null;
        }

        if (!matched && slot.searchKeywords.length > 0) {
          let bestScore = 0;
          for (const candidate of activeProducts) {
            if (usedProductIds.has(candidate.id)) continue;
            const s = scoreProductMatch(candidate, slot.searchKeywords, categoryMap);
            if (s > bestScore) {
              bestScore = s;
              matched = candidate;
            }
          }
        }

        if (matched) {
          usedProductIds.add(matched.id);
        }

        const price = matched
          ? Math.round(Number(matched.base_price || slot.fallbackPrice))
          : Math.round(Number(slot.fallbackPrice || 0));

        return {
          ...slot,
          matchedProduct: matched
            ? {
                id: matched.id,
                name: matched.name,
                slug: matched.slug,
                price,
                image_url: matched.image_url || null,
                in_stock: Number(matched.stock_quantity || 0) > 0,
              }
            : null,
          displayPrice: price,
        };
      });

      const pricing = computeBundlePricing(
        slots.map((s) => s.displayPrice),
        bundle.bundlePrice
      );

      const matchedProductIds = slots
        .map((s) => s.matchedProduct?.id)
        .filter((id): id is string => Boolean(id));

      return {
        id: bundle.id,
        slug: bundle.slug,
        name: bundle.name,
        subtitle: bundle.subtitle || "",
        badge: bundle.badge || "Value Combo",
        sizeOptions:
          Array.isArray(bundle.sizeOptions) && bundle.sizeOptions.length > 0
            ? bundle.sizeOptions
            : ["0", "1", "2", "3", "4", "5", "6"],
        defaultSize: bundle.defaultSize || "2",
        slots,
        pricing,
        allSlotsInCatalog: slots.every((s) => Boolean(s.matchedProduct)),
        matchedProductIds,
      };
    });
}

export async function getResolvedBundles(): Promise<ResolvedBundleOffer[]> {
  const config = getServerOffersConfig();
  const products = await getAllProducts().catch(() => [] as Product[]);
  return resolveBundlesAgainstCatalog(config.bundles, products);
}

/**
 * Finds complementary accessory products for "Frequently bought together" on PDPs.
 */
export function selectAccessoryRecommendations(
  currentProduct: { id: string; slug: string; category_id?: string | null; name: string },
  allProducts: Product[],
  limit = 3
): Product[] {
  const accessoryRegex = /mukut|bansuri|flute|mala|shringar|haar|morpankh|kangan|payal|tilak|jhula|singhasan|toy|accessor/i;

  const candidates = (allProducts || []).filter(
    (p) =>
      p.is_active !== false &&
      p.id !== currentProduct.id &&
      p.slug !== currentProduct.slug &&
      Number(p.stock_quantity || 0) > 0
  );

  const scored = candidates
    .map((p) => {
      let score = 0;
      if (accessoryRegex.test(`${p.name} ${p.slug} ${p.description || ""}`)) score += 5;
      if (p.category_id && p.category_id !== currentProduct.category_id) score += 2;
      if (p.image_url) score += 1;
      return { product: p, score };
    })
    .filter((entry) => entry.score >= 5)
    .sort((a, b) => b.score - a.score);

  if (scored.length >= limit) {
    return scored.slice(0, limit).map((e) => e.product);
  }

  const chosenIds = new Set(scored.map((e) => e.product.id));
  const fallback = candidates.filter((p) => !chosenIds.has(p.id)).slice(0, limit - scored.length);
  return [...scored.map((e) => e.product), ...fallback];
}
