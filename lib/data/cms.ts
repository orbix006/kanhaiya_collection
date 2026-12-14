import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { isUserAdmin } from "@/lib/auth/role-check";

export interface HomepageSection {
  key: string;
  is_enabled: boolean;
  display_order: number;
  updated_at?: string;
}

export interface Banner {
  id: string;
  image_url: string;
  image_path?: string | null;
  title: string | null;
  link_url?: string | null;
  display_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Announcement {
  id: string;
  text: string;
  is_active: boolean;
  display_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface FestiveCampaign {
  id: string;
  name: string;
  description?: string;
  image_url: string | null;
  banner_image_url?: string | null;
  banner_path?: string | null;
  product_ids: string[];
  discount_tag?: string | null;
  discount_percent?: number | null;
  coupon_id?: string | null;
  coupon_code?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  is_active: boolean;
  display_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface Testimonial {
  id: string;
  customer_name: string;
  designation: string | null;
  avatar_url: string | null;
  content: string;
  rating: number | null;
  display_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AboutSection {
  id: string;
  heading: string | null;
  subheading: string | null;
  body: string | null;
  image_url: string | null;
  display_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  display_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export type PolicyType = "terms" | "privacy" | "cancellation" | "refund" | "shipping" | "return";

export type DatabasePolicyType =
  | "terms_of_service"
  | "privacy_policy"
  | "shipping_delivery"
  | "return_refund"
  | "cancellation";

export const SUPPORTED_DB_POLICY_TYPES: readonly DatabasePolicyType[] = [
  "terms_of_service",
  "privacy_policy",
  "shipping_delivery",
  "return_refund",
  "cancellation",
] as const;

export function isSupportedDatabasePolicyType(type: string): type is DatabasePolicyType {
  return SUPPORTED_DB_POLICY_TYPES.includes(type as DatabasePolicyType);
}

/**
 * Maps an application policy type to its corresponding Supabase enum value:
 * terms -> terms_of_service
 * privacy -> privacy_policy
 * shipping -> shipping_delivery
 * return / refund -> return_refund
 * cancellation -> cancellation
 */
export function mapPolicyTypeToDatabase(type: PolicyType | string): DatabasePolicyType | null {
  if (type === "refund" || type === "return" || type === "return_refund") {
    return "return_refund";
  }
  if (type === "terms" || type === "terms_of_service") {
    return "terms_of_service";
  }
  if (type === "privacy" || type === "privacy_policy") {
    return "privacy_policy";
  }
  if (type === "shipping" || type === "shipping_delivery") {
    return "shipping_delivery";
  }
  if (type === "cancellation") {
    return "cancellation";
  }
  return null;
}

/**
 * Maps a database policy type enum back to canonical frontend policy type
 */
export function mapDatabaseToPolicyType(dbType: DatabasePolicyType | string): PolicyType {
  switch (dbType) {
    case "terms_of_service":
      return "terms";
    case "privacy_policy":
      return "privacy";
    case "shipping_delivery":
      return "shipping";
    case "return_refund":
      return "return";
    case "cancellation":
      return "cancellation";
    default:
      return (dbType as PolicyType) || "terms";
  }
}

export interface SitePolicy {
  id: string;
  type: PolicyType;
  title: string;
  content: string;
  display_order: number;
  updated_at?: string;
}

export interface FooterSettings {
  brand_name: string;
  tagline: string;
  logo_url?: string;
  phone: string;
  email: string;
  address: string;
  business_hours?: string;
  social: {
    instagram?: string;
    facebook?: string;
    twitter?: string;
    youtube?: string;
  };
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  status: "new" | "in_progress" | "resolved";
  created_at: string;
  updated_at?: string;
}

export interface Lead {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  source: string | null;
  message: string | null;
  status: "unread" | "read" | "responded" | "new" | "contacted" | "converted" | "closed";
  is_read?: boolean;
  received_at?: string;
  responded_at?: string | null;
  responded_by?: string | null;
  created_at: string;
  updated_at?: string;
}

// -----------------------------------------------------------------------------
// Fallback Seed Datasets
// -----------------------------------------------------------------------------

export const FALLBACK_HOMEPAGE_SECTIONS: HomepageSection[] = [
  { key: "banner", is_enabled: true, display_order: 1 },
  { key: "shop_by_category", is_enabled: true, display_order: 2 },
  { key: "continue_browsing", is_enabled: true, display_order: 3 },
  { key: "top_sellers", is_enabled: true, display_order: 4 },
  { key: "category_products", is_enabled: true, display_order: 5 },
  { key: "wall_of_love", is_enabled: true, display_order: 6 },
];

export const FALLBACK_BANNERS: Banner[] = [
  {
    id: "banner-1",
    image_url: "https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=1600&q=80",
    title: "Summer Festive Collection 2026",
    link_url: "/shop?category=menswear",
    display_order: 1,
    is_active: true,
  },
  {
    id: "banner-2",
    image_url: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1600&q=80",
    title: "Handcrafted Heritage Sarees & Kurtas",
    link_url: "/shop?category=womenswear",
    display_order: 2,
    is_active: true,
  },
  {
    id: "banner-3",
    image_url: "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1600&q=80",
    title: "Artisanal Accessories & Fine Footwear",
    link_url: "/shop?category=accessories",
    display_order: 3,
    is_active: true,
  },
];

export const FALLBACK_TESTIMONIALS: Testimonial[] = [
  {
    id: "test-1",
    customer_name: "Priya Sharma",
    designation: "Fashion Blogger, Mumbai",
    avatar_url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
    content: "The quality of pure Kanjeevaram silk and handloom craftsmanship is outstanding. It feels regal and authentic in every weave.",
    rating: 5,
    display_order: 1,
    is_active: true,
  },
  {
    id: "test-2",
    customer_name: "Rahul Verma",
    designation: "Verified Buyer, New Delhi",
    avatar_url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
    content: "Perfect fitting tailored chinos and linen shirts. Fast delivery and premium eco-friendly packaging exceeded my expectations.",
    rating: 5,
    display_order: 2,
    is_active: true,
  },
  {
    id: "test-3",
    customer_name: "Ananya Mehta",
    designation: "Design Consultant, Bangalore",
    avatar_url: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&q=80",
    content: "Exquisite Kundan jewelry and festive ensembles. Truly timeless pieces that draw compliments at every celebration!",
    rating: 5,
    display_order: 3,
    is_active: true,
  },
  {
    id: "test-4",
    customer_name: "Vikram Singh",
    designation: "Corporate Executive, Jaipur",
    avatar_url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80",
    content: "Great luxury linen collection. Kanhaiya Heritage never disappoints in fabric quality, stitch perfection, and refined styling.",
    rating: 5,
    display_order: 4,
    is_active: true,
  },
];

export const FALLBACK_ABOUT_SECTIONS: AboutSection[] = [
  {
    id: "about-1",
    heading: "Our Rich Heritage",
    subheading: "Crafting Timeless Indian Elegance Since 1998",
    body: "Founded over two decades ago in the historic heart of Rajasthan, Kanhaiya Collection began with a singular mission: to preserve and elevate India's finest handloom and artisanal traditions for modern connoisseurs. What started as a bespoke atelier has flourished into a nationally celebrated luxury label.",
    image_url: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=80",
    display_order: 1,
    is_active: true,
  },
  {
    id: "about-2",
    heading: "Master Craftsmanship",
    subheading: "Uncompromising Attention to Fabric, Fit, and Detail",
    body: "Every Kanhaiya garment passes through the hands of master artisans whose lineages represent generations of weaving, embroidery, and tailoring mastery. From the delicate threads of authentic Varanasi Zari to hand-stitched leather mojris, every seam embodies enduring luxury.",
    image_url: "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?auto=format&fit=crop&w=1000&q=80",
    display_order: 2,
    is_active: true,
  },
  {
    id: "about-3",
    heading: "Ethical & Sustainable Artisanship",
    subheading: "Empowering Over 400 Weaver Families",
    body: "We believe true luxury honors the hands that create it. Kanhaiya Collection operates direct, fair-wage partnerships with regional weaver cooperatives across Kanchipuram, Chanderi, and Jaipur, ensuring safe craft environments, organic dyes, and zero-compromise sustainability.",
    image_url: "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1000&q=80",
    display_order: 3,
    is_active: true,
  },
];

export const FALLBACK_FAQS: Faq[] = [
  {
    id: "faq-1",
    category: "Shipping",
    question: "What are your shipping rates and estimated delivery timelines?",
    answer: "We offer complimentary standard shipping across India on all orders exceeding ₹1,999. For orders below this value, a flat shipping fee of ₹99 is applied. Metro cities generally receive delivery within 2–4 business days, while all other locations take 4–6 business days.",
    display_order: 1,
    is_active: true,
  },
  {
    id: "faq-2",
    category: "Shipping",
    question: "Do you ship internationally?",
    answer: "Yes, we ship to over 45 countries worldwide via express courier. International delivery typically takes 5–8 business days depending on customs clearance.",
    display_order: 2,
    is_active: true,
  },
  {
    id: "faq-3",
    category: "Returns",
    question: "What is your return and exchange policy?",
    answer: "We offer a 7-day hassle-free return and exchange policy from the date of delivery for all unworn garments with original security tags and packaging intact. Bespoke and customized items are non-returnable.",
    display_order: 3,
    is_active: true,
  },
  {
    id: "faq-4",
    category: "Products",
    question: "Are your sarees and kurtas certified authentic handloom?",
    answer: "Every pure silk, Banarasi, and Chanderi piece is accompanied by our certified Handloom Authenticity Seal, guaranteeing pure natural fibers and genuine artisan craftsmanship.",
    display_order: 4,
    is_active: true,
  },
  {
    id: "faq-5",
    category: "Orders",
    question: "How can I track my shipment after placing an order?",
    answer: "As soon as your order is dispatched, you will receive real-time SMS and email tracking links. You can also view live status updates directly within your account orders portal.",
    display_order: 5,
    is_active: true,
  },
  {
    id: "faq-6",
    category: "Payments",
    question: "What payment options are accepted?",
    answer: "We accept all major domestic and international Credit/Debit cards, UPI (Google Pay, PhonePe, Paytm), Net Banking, and Cash on Delivery (COD) for eligible pin codes across India.",
    display_order: 6,
    is_active: true,
  },
];

export const FALLBACK_POLICIES: Record<PolicyType, SitePolicy> = {
  privacy: {
    id: "policy-privacy",
    type: "privacy",
    title: "Privacy Policy",
    content: `### 1. Introduction
At Kanhaiya Collection, protecting your personal privacy and maintaining your trust is fundamental to our brand philosophy. This Privacy Policy details how we collect, use, safeguard, and disclose your personal data when you visit our storefront, make a purchase, or communicate with us.

### 2. Information We Collect
- **Personal Details**: Your full name, email address, phone number, and delivery/billing addresses.
- **Transactional Data**: Order history, payment confirmations, and cart contents (payment card numbers are processed securely through RBI-compliant payment gateways and are never stored on our servers).
- **Browsing Data**: IP address, device identifiers, browser type, and items viewed to enhance your shopping experience.

### 3. How We Use Your Data
- To fulfill and deliver your purchases, process returns, and send automated transactional receipts.
- To notify you about dispatch updates, customer support inquiries, and optional festive promotions.
- To prevent fraudulent transactions and maintain catalog integrity.

### 4. Data Security & Storage
We employ industry-standard SSL encryption and strict row-level security on our databases. We never sell, rent, or trade your personal information to third-party marketing companies.

### 5. Your Rights & Inquiries
You have the right to request access to your stored personal details, request corrections, or request account deletion by emailing **privacy@kanhaiyacollection.com**.`,
    display_order: 1,
  },
  terms: {
    id: "policy-terms",
    type: "terms",
    title: "Terms of Service",
    content: `### 1. Agreement to Terms
By browsing our catalog or placing an order on Kanhaiya Collection, you agree to be bound by these Terms of Service, all applicable laws, and regulations of India. If you disagree with any terms, you are prohibited from using our site.

### 2. Accuracy of Catalog & Colors
We make every effort to display the colors, weaves, and details of our handcrafted products with extreme fidelity. However, because our garments use natural dye-lots and hand-woven silk, minor organic variations in texture and shade are inherent traits of genuine handloom.

### 3. Pricing & Availability
All prices are displayed in Indian Rupees (₹) inclusive of GST. We reserve the right to revise prices, discontinue items, or correct typographical errors at any time without prior notice.

### 4. Intellectual Property
All design patterns, product photography, trademarks, brand assets, and digital content are the exclusive intellectual property of Kanhaiya Collection. Any unauthorized reproduction is strictly prohibited.

### 5. Limitation of Liability
Kanhaiya Collection shall not be liable for any indirect, consequential, or incidental damages arising from the use of our products or delivery carrier delays outside our reasonable control.`,
    display_order: 2,
  },
  shipping: {
    id: "policy-shipping",
    type: "shipping",
    title: "Shipping & Delivery Policy",
    content: `### 1. Order Processing Time
- All standard catalog orders are verified and dispatched within **24 to 48 business hours** following confirmation.
- Bespoke or tailored orders (such as custom blouse stitching or customized sarees) require 5–7 business days of preparation prior to dispatch.

### 2. Shipping Charges
- **Domestic Standard Shipping**: Free for all orders above ₹1,999. For orders under ₹1,999, a nominal flat rate of ₹99 applies nationwide.
- **Express Shipping**: Available at checkout for select metro pin codes for ₹199.

### 3. Estimated Delivery Timelines
- **Metro Cities (Delhi, Mumbai, Bengaluru, Kolkata, Chennai, Hyderabad)**: 2 to 4 business days.
- **Tier 2 & Tier 3 Cities**: 3 to 6 business days.
- **Remote / Northeast Regions**: 5 to 8 business days.

### 4. Tracking Your Package
A tracking number and SMS notification from our premium logistics partners (Blue Dart, Delhivery) will be sent upon dispatch.`,
    display_order: 3,
  },
  cancellation: {
    id: "policy-cancellation",
    type: "cancellation",
    title: "Cancellation Policy",
    content: `### 1. Order Cancellation Window
You may cancel your order free of charge at any time before the consignment is dispatched from our fulfillment center (typically within **24 hours** of order placement).

### 2. How to Request Cancellation
- Navigate to your account order history and click **Cancel Order**, or
- Email **care@kanhaiyacollection.com** or call **+91 8240262142** with your order number.

### 3. Post-Dispatch Cancellations
Once an order has been handed over to our courier partner and a tracking AWB has been issued, it cannot be canceled in transit. You may instead refuse delivery upon arrival or initiate a return within 7 days.

### 4. Refund on Cancellation
For prepaid orders canceled prior to dispatch, an immediate 100% refund is initiated back to your original payment mode (UPI, card, or net banking) and typically reflects within 24–48 banking hours.`,
    display_order: 3,
  },
  refund: {
    id: "policy-refund",
    type: "refund",
    title: "Return & Refund Policy",
    content: `### 1. 7-Day Hassle-Free Returns & Refund Commitment
We want you to have complete peace of mind when acquiring sacred brass idols, thalis, temple textiles, and puja accessories from Kanhaiya Collection. If you are not entirely satisfied, you may initiate a return or exchange within **7 days of delivery**.

### 2. Return Eligibility & Quality Inspection
- All returned sacred items undergo inspection at our artisan fulfillment center within 48 business hours of receipt.
- Items must be in original, unblemished condition with authentic brass tag seals, pooja boxes, and protective packaging intact.
- Custom-engraved temple thalis or bespoke sanctum murtis cannot be returned unless damaged during transit.

### 3. Complimentary Reverse Pickup
- Submit a return request through your account orders portal or email **care@kanhaiyacollection.com** or call **+91 8240262142** with your order number.
- Our courier partner will schedule a complimentary reverse pickup within 48 hours.

### 4. Refund Timelines & Payment Channels
- **Prepaid Orders (UPI, Net Banking, Credit/Debit Cards)**: Credited to the original payment source within **3 to 5 business days** following quality inspection.
- **Cash on Delivery (COD) Orders**: Refunded securely via instant UPI transfer or direct NEFT bank transfer upon receiving your verified bank details.

### 5. Damaged or In-Transit Defect Protection
In the rare event of transit damage to brass idols or glass deepams, please report within 48 hours of delivery with photos to **care@kanhaiyacollection.com** for an instant priority replacement or full refund.`,
    display_order: 4,
  },
  return: {
    id: "policy-return",
    type: "return",
    title: "Return & Refund Policy",
    content: `### 1. 7-Day Hassle-Free Returns & Refund Commitment
We want you to have complete peace of mind when acquiring sacred brass idols, thalis, temple textiles, and puja accessories from Kanhaiya Collection. If you are not entirely satisfied, you may initiate a return or exchange within **7 days of delivery**.

### 2. Return Eligibility & Quality Inspection
- All returned sacred items undergo inspection at our artisan fulfillment center within 48 business hours of receipt.
- Items must be in original, unblemished condition with authentic brass tag seals, pooja boxes, and protective packaging intact.
- Custom-engraved temple thalis or bespoke sanctum murtis cannot be returned unless damaged during transit.

### 3. Complimentary Reverse Pickup
- Submit a return request through your account orders portal or email **care@kanhaiyacollection.com** or call **+91 8240262142** with your order number.
- Our courier partner will schedule a complimentary reverse pickup within 48 hours.

### 4. Refund Timelines & Payment Channels
- **Prepaid Orders (UPI, Net Banking, Credit/Debit Cards)**: Credited to the original payment source within **3 to 5 business days** following quality inspection.
- **Cash on Delivery (COD) Orders**: Refunded securely via instant UPI transfer or direct NEFT bank transfer upon receiving your verified bank details.

### 5. Damaged or In-Transit Defect Protection
In the rare event of transit damage to brass idols or glass deepams, please report within 48 hours of delivery with photos to **care@kanhaiyacollection.com** for an instant priority replacement or full refund.`,
    display_order: 4,
  },
};

export const FALLBACK_FOOTER_SETTINGS: FooterSettings = {
  brand_name: "Kanhaiya Collection",
  tagline: "Handcrafted Luxury, Heritage Silk & Timeless Elegance",
  logo_url: "",
  phone: "+91 8240262142",
  email: "care@kanhaiyacollection.com",
  address: "108 Heritage Boulevard, C-Scheme, Jaipur, Rajasthan 302001, India",
  business_hours: "Monday – Saturday: 10:00 AM – 8:00 PM IST",
  social: {
    instagram: "https://www.instagram.com/kanhaiyacollection_/",
    facebook: "https://facebook.com/kanhaiyacollection",
    twitter: "https://twitter.com/kanhaiyacoll",
    youtube: "https://youtube.com/@kanhaiyacollection",
  },
};

export const FALLBACK_CONTACT_SUBMISSIONS: ContactSubmission[] = [
  {
    id: "sub-1",
    name: "Sunita Kapoor",
    email: "sunita.kapoor@example.com",
    phone: "+91 98111 22334",
    message: "Interested in bulk orders of Banarasi sarees for our family wedding in November. Do you offer bridal consultation appointments?",
    status: "new",
    created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
  {
    id: "sub-2",
    name: "Arjun Singhal",
    email: "arjun.singhal@example.com",
    phone: "+91 97222 33445",
    message: "Inquiring about custom size availability for the Royal Embroidered Silk Kurta Set in chest size 46.",
    status: "in_progress",
    created_at: new Date(Date.now() - 3600000 * 26).toISOString(),
  },
  {
    id: "sub-3",
    name: "Meenakshi Das",
    email: "meenakshi.das@example.com",
    phone: "+91 99333 44556",
    message: "Thank you for the prompt exchange on the mojris. They fit perfectly now!",
    status: "resolved",
    created_at: new Date(Date.now() - 3600000 * 72).toISOString(),
  },
];

export const FALLBACK_LEADS: Lead[] = [
  {
    id: "lead-1",
    name: "Devika Roy",
    email: "devika.roy@example.com",
    phone: "+91 98450 11223",
    source: "newsletter",
    message: "Subscribed to seasonal festive drops.",
    status: "new",
    created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: "lead-2",
    name: "Karan Malhotra",
    email: "karan.malhotra@example.com",
    phone: "+91 98765 99887",
    source: "popup",
    message: "Requested 10% first purchase promo coupon.",
    status: "contacted",
    created_at: new Date(Date.now() - 3600000 * 18).toISOString(),
  },
  {
    id: "lead-3",
    name: "Aarti Deshmukh",
    email: "aarti.deshmukh@example.com",
    phone: "+91 91234 56789",
    source: "newsletter",
    message: "Interested in bridal wedding trunk show notifications.",
    status: "converted",
    created_at: new Date(Date.now() - 3600000 * 48).toISOString(),
  },
];

// -----------------------------------------------------------------------------
// Data Fetchers
// -----------------------------------------------------------------------------

export async function getHomepageSectionsAdmin(): Promise<HomepageSection[]> {
  try {
    if (!isSupabaseConfigured()) {
      const { loadMockHomepageSections } = await import("@/lib/mock-data/admin-store");
      return loadMockHomepageSections();
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("homepage_sections")
      .select("*")
      .order("display_order", { ascending: true });

    if (error || !data || data.length === 0) {
      const { loadMockHomepageSections } = await import("@/lib/mock-data/admin-store");
      return loadMockHomepageSections();
    }
    return data as HomepageSection[];
  } catch {
    const { loadMockHomepageSections } = await import("@/lib/mock-data/admin-store");
    return loadMockHomepageSections();
  }
}

export async function getBannersAdmin(): Promise<Banner[]> {
  try {
    if (!isSupabaseConfigured()) {
      const { loadMockBanners } = await import("@/lib/mock-data/admin-store");
      return loadMockBanners();
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("hero_banners")
      .select("*")
      .order("display_order", { ascending: true });

    if (error || !data) {
      const { loadMockBanners } = await import("@/lib/mock-data/admin-store");
      return loadMockBanners();
    }
    return data as unknown as Banner[];
  } catch {
    const { loadMockBanners } = await import("@/lib/mock-data/admin-store");
    return loadMockBanners();
  }
}

export async function getTestimonialsAdmin(): Promise<Testimonial[]> {
  try {
    if (!isSupabaseConfigured()) {
      const { loadMockTestimonials } = await import("@/lib/mock-data/admin-store");
      return loadMockTestimonials();
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("testimonials")
      .select("*")
      .order("display_order", { ascending: true });

    if (error || !data || data.length === 0) {
      const { loadMockTestimonials } = await import("@/lib/mock-data/admin-store");
      return loadMockTestimonials();
    }
    return data as Testimonial[];
  } catch {
    const { loadMockTestimonials } = await import("@/lib/mock-data/admin-store");
    return loadMockTestimonials();
  }
}

export async function getAboutSectionsAdmin(): Promise<AboutSection[]> {
  try {
    if (!isSupabaseConfigured()) {
      const { loadMockAboutSections } = await import("@/lib/mock-data/admin-store");
      return loadMockAboutSections() as AboutSection[];
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("about_us_sections")
      .select("*")
      .order("display_order", { ascending: true });

    if (error || !data || data.length === 0) {
      const { loadMockAboutSections } = await import("@/lib/mock-data/admin-store");
      return loadMockAboutSections() as AboutSection[];
    }
    return data as AboutSection[];
  } catch {
    const { loadMockAboutSections } = await import("@/lib/mock-data/admin-store");
    return loadMockAboutSections() as AboutSection[];
  }
}



export async function getPublicAboutSections(): Promise<AboutSection[]> {
  if (!isSupabaseConfigured()) {
    const { loadMockAboutSections } = await import("@/lib/mock-data/admin-store");
    return loadMockAboutSections().filter((s) => s.is_active) as AboutSection[];
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("about_us_sections")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error || !data) {
      console.warn("Supabase about_us_sections fetch error:", error);
      const { loadMockAboutSections } = await import("@/lib/mock-data/admin-store");
      return loadMockAboutSections().filter((s) => s.is_active) as AboutSection[];
    }
    return data as AboutSection[];
  } catch {
    const { loadMockAboutSections } = await import("@/lib/mock-data/admin-store");
    return loadMockAboutSections().filter((s) => s.is_active) as AboutSection[];
  }
}

export async function getFaqsAdmin(): Promise<Faq[]> {
  if (!isSupabaseConfigured()) {
    const { loadMockFaqs } = await import("@/lib/mock-data/admin-store");
    return loadMockFaqs() as Faq[];
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("faqs")
      .select("*")
      .order("display_order", { ascending: true });

    if (error || !data) {
      const { loadMockFaqs } = await import("@/lib/mock-data/admin-store");
      return loadMockFaqs() as Faq[];
    }
    return data as Faq[];
  } catch {
    const { loadMockFaqs } = await import("@/lib/mock-data/admin-store");
    return loadMockFaqs() as Faq[];
  }
}

export async function getPublicFaqs(): Promise<Faq[]> {
  if (!isSupabaseConfigured()) {
    const { loadMockFaqs } = await import("@/lib/mock-data/admin-store");
    return loadMockFaqs().filter((f) => f.is_active) as Faq[];
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("faqs")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error || !data) {
      console.warn("Supabase faqs fetch error:", error);
      const { loadMockFaqs } = await import("@/lib/mock-data/admin-store");
      return loadMockFaqs().filter((f) => f.is_active) as Faq[];
    }
    return data as Faq[];
  } catch {
    const { loadMockFaqs } = await import("@/lib/mock-data/admin-store");
    return loadMockFaqs().filter((f) => f.is_active) as Faq[];
  }
}

export async function getSitePoliciesAdmin(): Promise<SitePolicy[]> {
  const defaultOrder: Record<string, number> = {
    terms_of_service: 1,
    privacy_policy: 2,
    shipping_delivery: 3,
    return_refund: 4,
    cancellation: 5,
    terms: 1,
    privacy: 2,
    shipping: 3,
    return: 4,
    refund: 4,
  };

  if (!isSupabaseConfigured()) {
    const { loadMockPolicies } = await import("@/lib/mock-data/admin-store");
    return loadMockPolicies().map((p, idx) => ({
      ...p,
      display_order: idx + 1,
    })) as SitePolicy[];
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_policies")
      .select("*");

    if (error || !data || data.length === 0) {
      const { loadMockPolicies } = await import("@/lib/mock-data/admin-store");
      return loadMockPolicies().map((p, idx) => ({
        ...p,
        display_order: idx + 1,
      })) as SitePolicy[];
    }

    const policies: SitePolicy[] = data.map((p: any) => {
      const canonicalType = mapDatabaseToPolicyType(p.policy_type || p.type);
      return {
        id: p.id || `policy-${p.policy_type || canonicalType}`,
        type: canonicalType,
        title: p.title || FALLBACK_POLICIES[canonicalType]?.title || "Policy",
        content: p.content && p.content.trim().length > 0 ? p.content : (FALLBACK_POLICIES[canonicalType]?.content || ""),
        display_order: defaultOrder[p.policy_type] || defaultOrder[canonicalType] || 1,
        updated_at: p.updated_at,
      };
    });

    // Ensure all 5 policies are present even if some haven't been seeded yet
    const presentTypes = new Set(policies.map((p) => p.type));
    const allTypes: PolicyType[] = ["terms", "privacy", "shipping", "return", "cancellation"];
    for (const t of allTypes) {
      if (!presentTypes.has(t)) {
        policies.push({
          ...FALLBACK_POLICIES[t],
          display_order: defaultOrder[t] || 99,
        });
      }
    }

    return policies.sort((a, b) => a.display_order - b.display_order);
  } catch {
    const { loadMockPolicies } = await import("@/lib/mock-data/admin-store");
    return loadMockPolicies().map((p, idx) => ({
      ...p,
      display_order: idx + 1,
    })) as SitePolicy[];
  }
}

export async function getPublicPolicies(): Promise<SitePolicy[]> {
  return getSitePoliciesAdmin();
}

export async function getPublicPolicy(type: PolicyType): Promise<SitePolicy> {
  const dbType = mapPolicyTypeToDatabase(type);

  if (!isSupabaseConfigured() || !dbType) {
    const { getMockPolicyByType } = await import("@/lib/mock-data/admin-store");
    const found = getMockPolicyByType(type);
    if (found) {
      return { ...found, display_order: 1 } as SitePolicy;
    }
    return FALLBACK_POLICIES[type] || FALLBACK_POLICIES.return;
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_policies")
      .select("*")
      .eq("policy_type", dbType)
      .maybeSingle();

    if (error || !data) {
      const { getMockPolicyByType } = await import("@/lib/mock-data/admin-store");
      const found = getMockPolicyByType(type);
      if (found) return { ...found, display_order: 1 } as SitePolicy;
      return FALLBACK_POLICIES[type] || FALLBACK_POLICIES.return;
    }

    const canonicalType = mapDatabaseToPolicyType(data.policy_type || type);
    return {
      id: data.id || `policy-${data.policy_type || type}`,
      type: canonicalType,
      title: data.title || FALLBACK_POLICIES[canonicalType]?.title || "Policy",
      content: data.content && data.content.trim().length > 0 ? data.content : (FALLBACK_POLICIES[canonicalType]?.content || ""),
      display_order: 1,
      updated_at: data.updated_at,
    };
  } catch {
    const { getMockPolicyByType } = await import("@/lib/mock-data/admin-store");
    const found = getMockPolicyByType(type);
    if (found) return { ...found, display_order: 1 } as SitePolicy;
    return FALLBACK_POLICIES[type] || FALLBACK_POLICIES.return;
  }
}

export async function getSiteSettings(key = "footer"): Promise<FooterSettings> {
  if (!isSupabaseConfigured()) {
    const { loadMockSettings } = await import("@/lib/mock-data/admin-store");
    const settings = loadMockSettings(key);
    return { ...FALLBACK_FOOTER_SETTINGS, ...(settings as object) };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();

    if (error || !data || !data.value) {
      const { loadMockSettings } = await import("@/lib/mock-data/admin-store");
      return { ...FALLBACK_FOOTER_SETTINGS, ...(loadMockSettings(key) as object) };
    }
    return { ...FALLBACK_FOOTER_SETTINGS, ...(data.value as object) };
  } catch {
    const { loadMockSettings } = await import("@/lib/mock-data/admin-store");
    return { ...FALLBACK_FOOTER_SETTINGS, ...(loadMockSettings(key) as object) };
  }
}

function inferLeadSource(l: any): string {
  if (typeof l?.source === "string" && l.source.trim()) return l.source.trim();
  if (typeof l?.type === "string" && l.type.trim()) return l.type.trim();
  const msg = typeof l?.message === "string" ? l.message.toLowerCase() : "";
  if (msg.includes("newsletter")) return "Newsletter";
  return "Contact Form";
}

export async function getContactSubmissionsAdmin(): Promise<ContactSubmission[]> {
  if (!isSupabaseConfigured()) {
    const { loadMockContactSubmissions } = await import("@/lib/mock-data/admin-store");
    return loadMockContactSubmissions() as ContactSubmission[];
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (!isUserAdmin(user, profile)) return [];

    const queryClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
    const { data, error } = await (queryClient as any)
      .from("contact_submissions")
      .select("*")
      .order("created_at", { ascending: false });

    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as ContactSubmission[];
  } catch {
    return [];
  }
}

export async function getLeadsAdmin(): Promise<Lead[]> {
  if (!isSupabaseConfigured()) {
    const { loadMockLeads } = await import("@/lib/mock-data/admin-store");
    return loadMockLeads() as Lead[];
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (!isUserAdmin(user, profile)) return [];

    const queryClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
    const { data, error } = await (queryClient as any)
      .from("leads")
      .select("*")
      .order("received_at", { ascending: false });

    if (error || !Array.isArray(data)) {
      return [];
    }

    return data.map((l: any) => ({
      id: l.id,
      name: l.name,
      email: l.email,
      phone: l.phone,
      source: inferLeadSource(l),
      message: l.message,
      status: l.status || "unread",
      is_read: l.status !== "unread",
      received_at: l.received_at || l.created_at,
      responded_at: l.responded_at,
      responded_by: l.responded_by,
      created_at: l.received_at || l.created_at || new Date().toISOString(),
      updated_at: l.updated_at || l.received_at || new Date().toISOString(),
    })) as Lead[];
  } catch {
    return [];
  }
}

export async function getResponseNotesAdmin() {
  if (isSupabaseConfigured()) {
    return [];
  }
  const { loadMockResponseNotes } = await import("@/lib/mock-data/admin-store");
  return loadMockResponseNotes();
}

// -----------------------------------------------------------------------------
// ANNOUNCEMENTS AND FESTIVE CAMPAIGNS HELPERS
// -----------------------------------------------------------------------------

export async function getAnnouncementsAdmin(): Promise<Announcement[]> {
  if (!isSupabaseConfigured()) {
    const { loadMockAnnouncements } = await import("@/lib/mock-data/admin-store");
    return loadMockAnnouncements() as Announcement[];
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (!isUserAdmin(user, profile)) return [];

    const queryClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
    const { data, error } = await (queryClient as any)
      .from("announcements")
      .select("*")
      .order("display_order", { ascending: true });

    if (!error && Array.isArray(data)) {
      return data.filter((a: any) => !a.deleted_at) as Announcement[];
    }
  } catch {}
  return [];
}

export async function getActiveAnnouncements(): Promise<Announcement[]> {
  if (!isSupabaseConfigured()) {
    const { loadMockAnnouncements } = await import("@/lib/mock-data/admin-store");
    return loadMockAnnouncements().filter((a) => a.is_active) as Announcement[];
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("announcements")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (!error && Array.isArray(data)) {
      return data.filter((a: any) => !a.deleted_at) as Announcement[];
    }
  } catch {}
  return [];
}

function normalizeFestiveCampaignRow(
  c: any,
  defaultIsActive = false
): FestiveCampaign {
  const resolvedImage =
    typeof c?.image_url === "string" && c.image_url.trim()
      ? c.image_url.trim()
      : typeof c?.banner_image_url === "string" && c.banner_image_url.trim()
        ? c.banner_image_url.trim()
        : null;

  const productIds = Array.isArray(c?.product_ids)
    ? c.product_ids.filter(Boolean)
    : Array.isArray(c?.products)
      ? c.products.map((p: any) => p?.product_id).filter(Boolean)
      : [];

  return {
    id: String(c?.id || ""),
    name: String(c?.name || ""),
    description: typeof c?.description === "string" ? c.description : "",
    image_url: resolvedImage,
    banner_image_url: resolvedImage,
    banner_path: c?.banner_path || null,
    product_ids: productIds,
    discount_tag: c?.discount_tag || null,
    discount_percent:
      c?.discount_percent !== undefined && c?.discount_percent !== null
        ? Number(c.discount_percent)
        : null,
    coupon_id: c?.coupon_id || null,
    coupon_code: c?.coupon_code || null,
    starts_at: c?.starts_at || null,
    ends_at: c?.ends_at || null,
    is_active:
      typeof c?.is_active === "boolean" ? c.is_active : defaultIsActive,
    display_order: Number(c?.display_order ?? 0),
    created_at: c?.created_at,
    updated_at: c?.updated_at,
  };
}

function isCampaignCurrentlyEligible(c: any, nowMs: number): boolean {
  if (!c || c.deleted_at) return false;
  if (c.is_active === false) return false;
  if (c.starts_at) {
    const startMs = new Date(c.starts_at).getTime();
    if (Number.isFinite(startMs) && startMs > nowMs) return false;
  }
  if (c.ends_at) {
    const endMs = new Date(c.ends_at).getTime();
    if (Number.isFinite(endMs) && endMs < nowMs) return false;
  }
  return true;
}

export async function getFestiveCampaignsAdmin(): Promise<FestiveCampaign[]> {
  try {
    if (isSupabaseConfigured()) {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("festive_campaigns")
        .select(`
          *,
          products:festive_campaign_products(product_id)
        `)
        .order("display_order", { ascending: true });
      if (!error && data) {
        return data
          .filter((c: any) => !c.deleted_at)
          .map((c: any) => normalizeFestiveCampaignRow(c, true));
      }
    }
  } catch {}
  return [];
}

export async function getActiveFestiveCampaigns(): Promise<FestiveCampaign[]> {
  try {
    if (isSupabaseConfigured()) {
      const supabase = await createClient();
      const nowMs = Date.now();

      // Try schema-defined get_active_campaigns RPC if available
      const { data: rpcData, error: rpcError } = await (supabase.rpc as any)(
        "get_active_campaigns"
      );
      if (!rpcError && Array.isArray(rpcData)) {
        return rpcData
          .filter((c: any) => isCampaignCurrentlyEligible(c, nowMs))
          .map((c: any) => normalizeFestiveCampaignRow(c, true))
          .sort((a, b) => a.display_order - b.display_order);
      }

      // Direct table query fallback adhering to starts_at and ends_at
      const { data, error } = await supabase
        .from("festive_campaigns")
        .select(`
          *,
          products:festive_campaign_products(product_id)
        `)
        .eq("is_active", true)
        .order("display_order", { ascending: true });

      if (!error && Array.isArray(data)) {
        return data
          .filter((c: any) => isCampaignCurrentlyEligible(c, nowMs))
          .map((c: any) => normalizeFestiveCampaignRow(c, true))
          .sort((a, b) => a.display_order - b.display_order);
      }
    }
  } catch {}
  return [];
}
