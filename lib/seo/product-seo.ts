import type { ProductDetail, ProductRatingSummary } from "@/lib/data/products";

const STORE_SUFFIX = "Kanhaiya Collection";

function cleanSegment(value?: string | null): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

function normalizeText(value?: string | null): string {
  return cleanSegment(value).toLowerCase();
}

function getDistinctVariantSizes(product: ProductDetail): string[] {
  const sizes: string[] = [];
  const seen = new Set<string>();

  if (product.size_label) {
    const clean = cleanSegment(product.size_label);
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      sizes.push(clean);
    }
  }

  for (const variant of product.variants || []) {
    if (variant.is_active === false) continue;
    const rawAttrSize =
      typeof variant.attributes?.size === "string"
        ? variant.attributes.size
        : null;
    const candidate = cleanSegment(rawAttrSize || variant.variant_name);
    if (candidate && !seen.has(candidate.toLowerCase())) {
      seen.add(candidate.toLowerCase());
      sizes.push(candidate);
    }
  }

  return sizes;
}

/**
 * Produces a unique, descriptive human-readable product title suffix/label when
 * catalog items share similar names (combining deity, colour, material, size, or category).
 */
export function buildDescriptiveProductName(product: ProductDetail): string {
  const baseName = cleanSegment(product.name) || "Sacred Devotional Offering";
  const lowerBase = baseName.toLowerCase();

  const qualifiers: string[] = [];
  const deity = cleanSegment(product.deity);
  const colour = cleanSegment(product.colour);
  const material = cleanSegment(product.material);
  const sizes = getDistinctVariantSizes(product);
  const primarySize = sizes[0] || "";

  if (deity && !lowerBase.includes(deity.toLowerCase())) {
    qualifiers.push(deity);
  }
  if (colour && !lowerBase.includes(colour.toLowerCase())) {
    qualifiers.push(colour);
  }
  if (material && !lowerBase.includes(material.toLowerCase()) && qualifiers.length < 2) {
    qualifiers.push(material);
  }
  if (
    primarySize &&
    !lowerBase.includes(primarySize.toLowerCase()) &&
    !/\bsize\b/i.test(lowerBase)
  ) {
    const formattedSize = /^(\d+|no\.?\s*\d+)/i.test(primarySize)
      ? `Size ${primarySize.replace(/^no\.?\s*/i, "")}`
      : primarySize;
    qualifiers.push(formattedSize);
  }

  if (qualifiers.length === 0) return baseName;
  return `${baseName} (${qualifiers.join(", ")})`;
}

/**
 * Builds a descriptive H1 headline combining type, occasion/deity, and fabric/work
 * while cleanly stripping internal SKU noise.
 */
export function buildDescriptiveH1(product: ProductDetail): string {
  const baseName = cleanSegment(product.name) || "Sacred Offering";
  const lower = baseName.toLowerCase();
  const extras: string[] = [];

  const categoryName = cleanSegment(product.category?.name);
  const deity = cleanSegment(product.deity);
  const material = cleanSegment(product.material);

  if (deity && !lower.includes(deity.toLowerCase())) {
    extras.push(`for ${deity}`);
  } else if (categoryName && !lower.includes(categoryName.toLowerCase())) {
    extras.push(categoryName);
  }

  if (material && !lower.includes(material.toLowerCase())) {
    extras.push(`in ${material}`);
  }

  if (extras.length === 0) return baseName;
  return `${baseName} ${extras.join(" ")}`;
}

/**
 * Formats a unique SEO <title> for each product detail page.
 * Ensures duplicate catalog names are differentiated by category/size/variant/SKU.
 */
export function formatSeoProductTitle(product: ProductDetail): string {
  const explicitMeta = cleanSegment(product.meta_title);
  if (explicitMeta) {
    return explicitMeta.toLowerCase().includes("kanhaiya")
      ? explicitMeta
      : `${explicitMeta} | Kanhaiya`;
  }

  const descriptiveName = buildDescriptiveProductName(product);
  const categoryName = cleanSegment(product.category?.name);
  const deityName = cleanSegment(product.deity);
  const sizes = getDistinctVariantSizes(product);
  const lowerCombined = normalizeText(`${descriptiveName} ${categoryName}`);

  const descriptorParts: string[] = [];

  if (
    /poshak|dress|vastra|shringar/.test(lowerCombined) ||
    /laddu gopal|kanha|krishna|thakur/.test(normalizeText(deityName))
  ) {
    const baseCategoryTag = /poshak|dress|vastra/i.test(lowerCombined)
      ? "Laddu Gopal Poshak"
      : categoryName || "Laddu Gopal Shringar";

    if (sizes.length === 1) {
      const s = sizes[0].replace(/^size\s*/i, "").replace(/^no\.?\s*/i, "");
      descriptorParts.push(`${baseCategoryTag} Size ${s}`);
    } else if (sizes.length > 1) {
      const compactSizes = sizes
        .slice(0, 3)
        .map((val) => val.replace(/^size\s*/i, "").replace(/^no\.?\s*/i, ""))
        .join(", ");
      descriptorParts.push(`${baseCategoryTag} Sizes ${compactSizes}`);
    } else {
      descriptorParts.push(baseCategoryTag);
    }
  } else if (categoryName) {
    if (sizes.length === 1) {
      descriptorParts.push(`${categoryName} - ${sizes[0]}`);
    } else {
      descriptorParts.push(categoryName);
    }
  } else if (sizes.length === 1) {
    descriptorParts.push(`Size ${sizes[0].replace(/^size\s*/i, "")}`);
  }

  const skuToken = cleanSegment(product.sku);
  if (skuToken && descriptorParts.length === 0) {
    descriptorParts.push(skuToken);
  }

  const middleSegment =
    descriptorParts.length > 0 ? ` | ${descriptorParts.join(" • ")}` : "";

  return `${descriptiveName}${middleSegment} | Kanhaiya`;
}

/**
 * Generates an accurate meta description grounded only in real product data.
 */
export function buildProductMetaDescription(product: ProductDetail): string {
  const explicit = cleanSegment(product.meta_description);
  if (explicit) return explicit;

  const name = buildDescriptiveProductName(product);
  const desc = cleanSegment(product.description);
  const priceText =
    Number(product.base_price) > 0
      ? `Price ₹${Math.round(Number(product.base_price)).toLocaleString("en-IN")}. `
      : "";
  const categoryPart = product.category?.name ? `${product.category.name} — ` : "";

  if (desc) {
    const snippet = desc.length > 120 ? `${desc.slice(0, 117).trim()}...` : desc;
    return `Shop ${name} (${categoryPart}${priceText.trim()}) at ${STORE_SUFFIX}. ${snippet}`;
  }

  return `Buy authentic ${name} online from ${STORE_SUFFIX}. ${priceText}Carefully crafted devotional offerings delivered across India.`;
}

/**
 * Builds strict Schema.org Product JSON-LD using persisted database fields.
 * Never outputs aggregateRating unless real approved reviews exist (`reviewCount > 0`).
 */
export function buildProductJsonLd(
  product: ProductDetail,
  siteUrl: string,
  reviewSummary?: ProductRatingSummary
): Record<string, unknown> {
  const normalizedBaseUrl = siteUrl.replace(/\/+$/, "");
  const canonicalUrl = `${normalizedBaseUrl}/shop/product/${encodeURIComponent(product.slug)}`;

  const imageUrls = (product.images || [])
    .map((img) => cleanSegment(img.image_url))
    .filter(Boolean)
    .map((url) => (url.startsWith("http") ? url : `${normalizedBaseUrl}${url.startsWith("/") ? "" : "/"}${url}`));

  const activeVariants = (product.variants || []).filter((v) => v.is_active !== false);
  const hasInStockVariant = activeVariants.some((v) => Number(v.stock_quantity || 0) > 0);
  const isAvailable =
    activeVariants.length > 0
      ? hasInStockVariant
      : Number(product.stock_quantity || 0) > 0;

  const prices = activeVariants
    .map((v) => Number(v.price ?? product.base_price))
    .filter((p) => Number.isFinite(p) && p > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : Number(product.base_price || 0);

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: buildDescriptiveProductName(product),
    url: canonicalUrl,
    description: buildProductMetaDescription(product),
    brand: {
      "@type": "Brand",
      name: cleanSegment(product.brand) || STORE_SUFFIX,
    },
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: "INR",
      price: Number.isFinite(minPrice) ? minPrice : 0,
      availability: isAvailable
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  if (imageUrls.length > 0) {
    schema.image = imageUrls;
  }

  if (product.sku && cleanSegment(product.sku)) {
    schema.sku = cleanSegment(product.sku);
  }

  if (product.category?.name) {
    schema.category = cleanSegment(product.category.name);
  }

  if (
    reviewSummary &&
    Number(reviewSummary.reviewCount) > 0 &&
    Number(reviewSummary.avgRating) > 0
  ) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(reviewSummary.avgRating),
      reviewCount: Number(reviewSummary.reviewCount),
      bestRating: 5,
      worstRating: 1,
    };
  }

  return schema;
}
