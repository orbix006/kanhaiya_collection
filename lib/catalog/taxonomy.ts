export interface CanonicalCategoryItem {
  name: string;
  nameHi: string;
  slug: string;
  href: string;
}

export interface CollectionDefinition {
  slug: string;
  group: "festival" | "season";
  title: string;
  titleHi: string;
  tag: string;
  banner: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
}

export const CANONICAL_CATEGORIES: CanonicalCategoryItem[] = [
  { name: "Poshak", nameHi: "Poshak", slug: "poshak", href: "/shop?category=poshak" },
  { name: "Mukut & Pagdi", nameHi: "Mukut & Pagdi", slug: "mukut-pagdi", href: "/shop?category=mukut-pagdi" },
  { name: "Jewellery & Mala", nameHi: "Jewellery & Mala", slug: "jewellery-mala", href: "/shop?category=jewellery-mala" },
  { name: "Bansuri & Props", nameHi: "Bansuri & Props", slug: "bansuri-props", href: "/shop?category=bansuri-props" },
  { name: "Singhasan & Decor", nameHi: "Singhasan & Decor", slug: "singhasan-decor", href: "/shop?category=singhasan-decor" },
  { name: "Accessories", nameHi: "Accessories", slug: "accessories", href: "/shop?category=accessories" },
  { name: "Combos", nameHi: "Combos", slug: "combos", href: "/combos" },
];

export const LADDU_GOPAL_SIZES: string[] = [
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14",
];
