export const THAKUR_JI_POSHAK_SIZES = [
  "0 No.",
  "1 No.",
  "2 No.",
  "3 No.",
  "4 No.",
  "5 No.",
  "6 No.",
] as const;

export type ThakurJiPoshakSize = (typeof THAKUR_JI_POSHAK_SIZES)[number];

const POSHAK_SIZE_INDEX_MAP: Record<string, number> = {
  "0 no.": 0,
  "1 no.": 1,
  "2 no.": 2,
  "3 no.": 3,
  "4 no.": 4,
  "5 no.": 5,
  "6 no.": 6,
};

export function normalizePoshakSizeLabel(raw?: string | null): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";

  const match =
    trimmed.match(/^([0-6])\s*(?:no\.?|number|size)?$/i) ||
    trimmed.match(/^(?:no\.?|size)\s*([0-6])$/i);

  if (match && match[1]) {
    return `${match[1]} No.`;
  }
  return trimmed;
}

export function isPoshakSizeLabel(raw?: string | null): boolean {
  const normalized = normalizePoshakSizeLabel(raw).toLowerCase();
  return normalized in POSHAK_SIZE_INDEX_MAP;
}

export function getPoshakSizeOrder(raw?: string | null): number {
  const normalized = normalizePoshakSizeLabel(raw).toLowerCase();
  return normalized in POSHAK_SIZE_INDEX_MAP
    ? POSHAK_SIZE_INDEX_MAP[normalized]
    : 999;
}

export function isPoshakCategoryOrProduct(params: {
  categoryName?: string | null;
  categorySlug?: string | null;
  subcategoryName?: string | null;
  productName?: string | null;
  variants?: Array<{ variant_name?: string | null; is_active?: boolean | null }> | null;
}): boolean {
  const haystack = [
    params.categoryName,
    params.categorySlug,
    params.subcategoryName,
    params.productName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (
    haystack.includes("poshak") ||
    haystack.includes("poshaak") ||
    haystack.includes("vastra") ||
    haystack.includes("dress")
  ) {
    return true;
  }

  if (Array.isArray(params.variants)) {
    return params.variants.some(
      (v) => v?.is_active !== false && isPoshakSizeLabel(v?.variant_name)
    );
  }

  return false;
}

export function sortVariantsByPoshakSize<
  T extends { variant_name?: string | null; price?: number | null }
>(variants: T[]): T[] {
  return [...variants].sort((a, b) => {
    const orderA = getPoshakSizeOrder(a.variant_name);
    const orderB = getPoshakSizeOrder(b.variant_name);
    if (orderA !== orderB) return orderA - orderB;
    return Number(a.price ?? 0) - Number(b.price ?? 0);
  });
}
