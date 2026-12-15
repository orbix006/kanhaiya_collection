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
  { name: "Poshak", nameHi: "पोशाक", slug: "poshak", href: "/shop?category=poshak" },
  { name: "Mukut & Pagdi", nameHi: "मुकुट एवं पगड़ी", slug: "mukut-pagdi", href: "/shop?category=mukut-pagdi" },
  { name: "Jewellery & Mala", nameHi: "आभूषण एवं माला", slug: "jewellery-mala", href: "/shop?category=jewellery-mala" },
  { name: "Bansuri & Props", nameHi: "बांसुरी एवं प्रॉप्स", slug: "bansuri-props", href: "/shop?category=bansuri-props" },
  { name: "Singhasan & Decor", nameHi: "सिंहासन एवं सज्जा", slug: "singhasan-decor", href: "/shop?category=singhasan-decor" },
  { name: "Accessories", nameHi: "श्रृंगार सामग्री", slug: "accessories", href: "/shop?category=accessories" },
  { name: "Combos", nameHi: "कॉम्बोज़", slug: "combos", href: "/combos" },
];

export const LADDU_GOPAL_SIZES: string[] = [
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14",
];
