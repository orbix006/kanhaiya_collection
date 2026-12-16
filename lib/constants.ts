const rawBusinessPhone =
  process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() ||
  process.env.NEXT_PUBLIC_BUSINESS_PHONE?.trim() ||
  "+91 8240262142";
const cleanBusinessPhone = rawBusinessPhone.replace(/[\s\-()]/g, "");
const rawWhatsAppNumber =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() ||
  process.env.NEXT_PUBLIC_BUSINESS_WHATSAPP?.trim() ||
  cleanBusinessPhone;
const whatsappDigits =
  rawWhatsAppNumber.replace(/\D/g, "") || cleanBusinessPhone.replace(/^\+/, "");

export const OUTSIDE_WB_WHATSAPP_MESSAGE =
  "Hi Kanhaiya Collection, I am ordering from outside West Bengal and would like to inquire about these products:";

export const SUPPORT_WHATSAPP_MESSAGE =
  "Namaste Kanhaiya Collection, I have an inquiry regarding Thakur Ji Poshak sizing, Shringar sets, Chitrapatt frames, or placing an order:";

export function getWhatsAppOrderUrl(message: string = OUTSIDE_WB_WHATSAPP_MESSAGE): string {
  return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(message)}`;
}

export const MAX_LOVED_PRODUCTS = 8;
export const MIN_LOVED_SECTION_PRODUCTS = 3;
export const LOVED_PRODUCTS_CACHE_TAG = "loved-products";

export function isLovedSectionEnabled(): boolean {
  return process.env.NEXT_PUBLIC_LOVED_SECTION === "true";
}

export function isHeroResponsiveEnabled(): boolean {
  return process.env.NEXT_PUBLIC_HERO_RESPONSIVE === "true";
}

export const CONTACT_CONFIG = {
  // Centralized brand contact channels (Kanhaiya Collection official details)
  instagramUrl:
    process.env.NEXT_PUBLIC_INSTAGRAM_URL?.trim() ||
    "https://www.instagram.com/kanhaiyacollection_/",
  instagramHandle: "@kanhaiyacollection_",
  googleMapsUrl:
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_URL?.trim() ||
    "https://maps.app.goo.gl/nVrrRFisJ8Kw3mE87",
  whatsappNumber: whatsappDigits,
  whatsappUrl: `https://wa.me/${whatsappDigits}`,
  supportWhatsappUrl: getWhatsAppOrderUrl(SUPPORT_WHATSAPP_MESSAGE),
  outsideWbWhatsappUrl: getWhatsAppOrderUrl(OUTSIDE_WB_WHATSAPP_MESSAGE),
  phoneUrl: `tel:${cleanBusinessPhone}`,
  phoneDisplay: rawBusinessPhone,
  address:
    process.env.NEXT_PUBLIC_STORE_ADDRESS?.trim() ||
    process.env.NEXT_PUBLIC_BUSINESS_ADDRESS?.trim() ||
    "RD ENCLAVE, 269, GT Rd, Belur Math, Belur, Liluah, Howrah, West Bengal 711204",
  businessHours:
    process.env.NEXT_PUBLIC_BUSINESS_HOURS?.trim() ||
    "Monday – Saturday: 10:00 AM – 8:00 PM IST",
  email:
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() ||
    process.env.NEXT_PUBLIC_BUSINESS_EMAIL?.trim() ||
    "",
};

export function isPlaceholderContactEmail(email?: string | null): boolean {
  const normalized = (email || "").trim().toLowerCase();
  return (
    !normalized ||
    normalized === "care@kanhaiyacollection.com" ||
    normalized === "privacy@kanhaiyacollection.com"
  );
}

export function isPlaceholderBusinessAddress(address?: string | null): boolean {
  const normalized = (address || "").trim().toLowerCase();
  return (
    !normalized ||
    normalized.includes("heritage boulevard") ||
    normalized.includes("kanhaiya bhavan")
  );
}

export interface SearchProduct {
  id: string;
  name: string;
  category: string;
  description: string;
  price?: string;
  slug: string;
}

export interface SearchCategory {
  id: string;
  name: string;
  slug: string;
  itemCount?: string;
}

export const SEARCH_CATALOG = {
  products: [
    {
      id: "prod-1",
      name: "Krishna Idol",
      category: "Idols & Murtis",
      description: "Handcrafted antique brass Krishna idol with intricate flute details",
      price: "₹3,499",
      slug: "krishna-idol",
    },
    {
      id: "prod-2",
      name: "Brass Diya",
      category: "Pooja Essentials",
      description: "Traditional engraved akhand diya with steady flame holder",
      price: "₹899",
      slug: "brass-diya",
    },
    {
      id: "prod-3",
      name: "Radha Krishna Frame",
      category: "Decorative & Frames",
      description: "Gold embossed Tanjore style divine portrait frame",
      price: "₹2,199",
      slug: "radha-krishna-frame",
    },
    {
      id: "prod-4",
      name: "Radha Krishna Murti",
      category: "Idols & Murtis",
      description: "Panchaloha brass sacred divine couple murti",
      price: "₹5,999",
      slug: "radha-krishna-murti",
    },
    {
      id: "prod-5",
      name: "Artisan Puja Thali",
      category: "Pooja Essentials",
      description: "Pure brass puja thali with ghanti bell and kumkum bowls",
      price: "₹1,899",
      slug: "artisan-puja-thali",
    },
    {
      id: "prod-6",
      name: "Pure Chandan Dhoop",
      category: "Sacred Aromas",
      description: "Natural temple sandalwood incense sticks and dhoop cones",
      price: "₹450",
      slug: "pure-chandan-dhoop",
    },
    {
      id: "prod-7",
      name: "Laddu Gopal Murti",
      category: "Idols & Murtis",
      description: "Ashtadhatu brass Bal Gopal idol for daily seva",
      price: "₹1,499",
      slug: "laddu-gopal-murti",
    },
    {
      id: "prod-8",
      name: "Mandir Silk Aasan",
      category: "Decorative & Frames",
      description: "Pure handwoven raw silk prayer rug and deity altar cloth",
      price: "₹1,199",
      slug: "mandir-silk-aasan",
    },
  ] as SearchProduct[],

  categories: [
    {
      id: "cat-1",
      name: "Idols",
      slug: "idols",
      itemCount: "Brass & Stone Murtis",
    },
    {
      id: "cat-2",
      name: "Pooja Essentials",
      slug: "pooja-essentials",
      itemCount: "Thalis, Diyas & Bells",
    },
    {
      id: "cat-3",
      name: "Decorative",
      slug: "decorative",
      itemCount: "Frames, Torans & Aasans",
    },
    {
      id: "cat-4",
      name: "Sacred Aromas",
      slug: "sacred-aromas",
      itemCount: "Dhoop, Chandan & Camphor",
    },
    {
      id: "cat-5",
      name: "Temple Brassware",
      slug: "temple-brassware",
      itemCount: "Artisan Castings",
    },
  ] as SearchCategory[],
};
