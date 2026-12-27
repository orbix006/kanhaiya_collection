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

export const GOPAL_JI_PRESET_SIZES = [
  '0 No. (4")',
  '3 No. (6")',
  '4 No. (8")',
  '5 No. (10")',
  '6 No. (12")',
  '7 No. (14")',
  '8 No. (16")',
  '9 No. (18")',
  '10 No. (20")',
] as const;

export const GOPAL_JI_CONVERSION_ROWS = [
  { numberLabel: "0 No.", inchLabel: '4"' },
  { numberLabel: "3 No.", inchLabel: '6"' },
  { numberLabel: "4 No.", inchLabel: '8"' },
  { numberLabel: "5 No.", inchLabel: '10"' },
  { numberLabel: "6 No.", inchLabel: '12"' },
  { numberLabel: "7 No.", inchLabel: '14"' },
  { numberLabel: "8 No.", inchLabel: '16"' },
  { numberLabel: "9 No.", inchLabel: '18"' },
  { numberLabel: "10 No.", inchLabel: '20"' },
] as const;

export const LENGHA_PATKA_PRESET_SIZES = [
  '2"',
  '3"',
  '4"',
  '5"',
  '6"',
  '7"',
  '8"',
  '9"',
  '10"',
  '11"',
  '12"',
  '13"',
  '14"',
  '15"',
] as const;

export const RK_GL_INCH_SIZES = LENGHA_PATKA_PRESET_SIZES;

export const CHITRAPATT_PRESET_SIZES = [
  '4×5"',
  '5×7"',
  '7×9"',
  '8×10"',
  '10×12"',
  '12×15"',
  '15×17"',
  '18×20"',
  '21×23"',
  '24×26"',
  '27×29"',
] as const;

export type DeityPresetId =
  | "gopal_ji"
  | "lengha_patka"
  | "rk_gl_short"
  | "rk_gl_long"
  | "chitrapatt";

export interface DeitySizePresetConfig {
  id: DeityPresetId;
  label: string;
  shortLabel: string;
  description: string;
  sizes: readonly string[];
  cut?: "Short" | "Long";
}

export const DEITY_SIZE_PRESETS: readonly DeitySizePresetConfig[] = [
  {
    id: "gopal_ji",
    label: 'Gopal Ji (0 No. – 10 No. / 4"–20")',
    shortLabel: "Gopal Ji (0–10 No.)",
    description: "Thakur Ji / Laddu Gopal standard number-to-inch sizes",
    sizes: GOPAL_JI_PRESET_SIZES,
  },
  {
    id: "lengha_patka",
    label: 'Lengha Patka (2" – 15")',
    shortLabel: 'Lengha Patka (2"–15")',
    description: "Durga Ji, Hanuman Ji, Sai Baba",
    sizes: LENGHA_PATKA_PRESET_SIZES,
  },
  {
    id: "rk_gl_short",
    label: 'Radha Krishna / Ganesh Laxmi — Short (2"–15")',
    shortLabel: 'R.K / G.L Short (2"–15")',
    description: "Short cut style across 2\" to 15\"",
    sizes: RK_GL_INCH_SIZES.map((s) => `${s} · Short`),
    cut: "Short",
  },
  {
    id: "rk_gl_long",
    label: 'Radha Krishna / Ganesh Laxmi — Long (2"–15")',
    shortLabel: 'R.K / G.L Long (2"–15")',
    description: "Long cut style across 2\" to 15\"",
    sizes: RK_GL_INCH_SIZES.map((s) => `${s} · Long`),
    cut: "Long",
  },
  {
    id: "chitrapatt",
    label: 'Photoframes / Chitrapatt (4×5" – 27×29")',
    shortLabel: "Photoframes (Chitrapatt)",
    description: "Standard sacred frame dimensions in inches",
    sizes: CHITRAPATT_PRESET_SIZES,
  },
];

const POSHAK_SIZE_INDEX_MAP: Record<string, number> = {
  "0 no.": 0,
  '0 no. (4")': 0,
  "1 no.": 1,
  "2 no.": 2,
  "3 no.": 3,
  '3 no. (6")': 3,
  "4 no.": 4,
  '4 no. (8")': 4,
  "5 no.": 5,
  '5 no. (10")': 5,
  "6 no.": 6,
  '6 no. (12")': 6,
  '7 no. (14")': 7,
  '8 no. (16")': 8,
  '9 no. (18")': 9,
  '10 no. (20")': 10,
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
  if (normalized in POSHAK_SIZE_INDEX_MAP) {
    return POSHAK_SIZE_INDEX_MAP[normalized];
  }

  // Inch sizes (e.g. 2", 10", 2" · Short, 15" · Long)
  const inchMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*"/);
  if (inchMatch && inchMatch[1]) {
    const base = 100 + Number(inchMatch[1]);
    if (normalized.includes("long")) return base + 0.5;
    return base;
  }

  // Frame dimensions (e.g. 4×5", 8x10")
  const frameMatch = normalized.match(/^(\d+)\s*[×x]\s*(\d+)/);
  if (frameMatch && frameMatch[1]) {
    return 1000 + Number(frameMatch[1]) * 100 + Number(frameMatch[2]);
  }

  return 9999;
}

export function parseStyleCutVariant(
  variantName?: string | null,
  attributes?: Record<string, any> | null
): { cut: "Short" | "Long" | null; sizeLabel: string } {
  const rawName = (variantName || "").trim();
  const attrCut = String(attributes?.cut || attributes?.style || "").trim();

  let cut: "Short" | "Long" | null = null;
  if (/^short$/i.test(attrCut) || /\bshort\b/i.test(rawName)) {
    cut = "Short";
  } else if (/^long$/i.test(attrCut) || /\blong\b/i.test(rawName)) {
    cut = "Long";
  }

  const sizeLabel = rawName
    .replace(/\s*[·\-–|()]*\s*\b(short|long)\b\s*[()]*\s*/gi, "")
    .trim();

  return {
    cut,
    sizeLabel: sizeLabel || rawName,
  };
}

export function isPhotoframeCategoryOrProduct(params: {
  categoryName?: string | null;
  categorySlug?: string | null;
  subcategoryName?: string | null;
  productName?: string | null;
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

  return (
    haystack.includes("chitrapatt") ||
    haystack.includes("photoframe") ||
    haystack.includes("photo frame") ||
    haystack.includes("frame")
  );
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
    haystack.includes("dress") ||
    haystack.includes("lengha") ||
    haystack.includes("lehenga") ||
    haystack.includes("patka") ||
    haystack.includes("radha krishna") ||
    haystack.includes("ganesh laxmi") ||
    haystack.includes("gopal")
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

export const CUSTOMIZATION_DISPLAY_LABEL = "Sizes can be Customized";

export function isCustomizationVariantName(label?: string | null): boolean {
  const normalized = String(label || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return (
    normalized === "custom size" ||
    normalized === "sizes can be customized" ||
    normalized === "custom"
  );
}

export function isCustomCartNote(note?: string | null): boolean {
  const normalized = String(note || "")
    .trim()
    .toLowerCase();
  return (
    normalized.startsWith("custom size:") ||
    normalized.startsWith("sizes can be customized:") ||
    normalized.includes("custom size")
  );
}
