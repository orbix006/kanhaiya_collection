import {
  CHITRAPATT_PRESET_SIZES,
  GOPAL_JI_PRESET_SIZES,
  LENGHA_PATKA_PRESET_SIZES,
  RK_GL_INCH_SIZES,
} from "@/lib/catalog/poshak-sizes";

export type SizedCategoryType =
  | "gopal_ji"
  | "lengha_patka"
  | "radha_krishna"
  | "ganesh_laxmi"
  | "photoframes";

export interface SizingEligibilityInput {
  categoryName?: string | null;
  categorySlug?: string | null;
  subcategoryName?: string | null;
  subcategorySlug?: string | null;
  subSubcategoryName?: string | null;
  subSubcategorySlug?: string | null;
  productName?: string | null;
  productSlug?: string | null;
  deity?: string | null;
}

const EXPLICIT_NON_SIZED_CATEGORY_PATTERN =
  /(bandarwaal|bandarwal|toran|sider|hanging|sringar|shringar|jewel|mukut|bansuri|mala|kangan|mandir|jhula|singhasan|asan|toy|khilona|gift|potli|morchadi|hamper|shagun|envelope)/i;

const PHOTOFRAMES_PATTERN = /(chitrapatt|photo[\s-]*frame|photoframe)/i;
const RADHA_KRISHNA_PATTERN = /(radha[\s-]*krishna|\br\.?\s*k\.?\b)/i;
const GANESH_LAXMI_PATTERN = /(ganesh[\s-]*(laxmi|lakshmi)|\bg\.?\s*l\.?\b)/i;
const LENGHA_PATKA_PATTERN =
  /(lengha|lehenga|patka|durga|mata[\s-]*rani|hanuman|sai[\s-]*baba)/i;
const GOPAL_JI_PATTERN =
  /(poshak|vastra|laddu[\s-]*gopal|gopal[\s-]*ji|gopalji|thakur[\s-]*ji|thakurji|kanha|bal[\s-]*gopal)/i;

/**
 * Determines whether a product/category belongs to one of the 5 standardized
 * Kanhaiya Collection sized categories. Returns `null` for all other categories
 * (e.g. Jhula, Singhasan, Mandir Set, Bandarwaals/Siders, Shringar, Toys, Gifts).
 */
export function getProductSizeType(
  input: SizingEligibilityInput | null | undefined
): SizedCategoryType | null {
  if (!input) return null;

  const categoryHaystack = [
    input.categoryName,
    input.categorySlug,
    input.subcategoryName,
    input.subcategorySlug,
    input.subSubcategoryName,
    input.subSubcategorySlug,
  ]
    .filter(Boolean)
    .join(" ");

  // Check category-level fields first so items like "Jhula for Gopal Ji" stay non-sized
  if (categoryHaystack && EXPLICIT_NON_SIZED_CATEGORY_PATTERN.test(categoryHaystack)) {
    return null;
  }

  const fullHaystack = [
    categoryHaystack,
    input.deity,
    input.productName,
    input.productSlug,
  ]
    .filter(Boolean)
    .join(" ");

  if (!fullHaystack) return null;

  if (PHOTOFRAMES_PATTERN.test(fullHaystack)) return "photoframes";
  if (RADHA_KRISHNA_PATTERN.test(fullHaystack)) return "radha_krishna";
  if (GANESH_LAXMI_PATTERN.test(fullHaystack)) return "ganesh_laxmi";
  if (LENGHA_PATKA_PATTERN.test(fullHaystack)) return "lengha_patka";
  if (GOPAL_JI_PATTERN.test(fullHaystack)) return "gopal_ji";

  return null;
}

export function isSizedCategory(
  input: SizingEligibilityInput | null | undefined
): boolean {
  return getProductSizeType(input) !== null;
}

export function hasStyleCutForType(type: SizedCategoryType | null): boolean {
  return type === "radha_krishna" || type === "ganesh_laxmi";
}

export function getSizeOptionsForType(
  type: SizedCategoryType | null
): readonly string[] {
  switch (type) {
    case "gopal_ji":
      return GOPAL_JI_PRESET_SIZES;
    case "lengha_patka":
      return LENGHA_PATKA_PRESET_SIZES;
    case "radha_krishna":
    case "ganesh_laxmi":
      return RK_GL_INCH_SIZES;
    case "photoframes":
      return CHITRAPATT_PRESET_SIZES;
    default:
      return [];
  }
}
