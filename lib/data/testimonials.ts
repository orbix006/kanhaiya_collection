import "server-only";

import fs from "node:fs";
import path from "node:path";

export type TestimonialSource = "whatsapp" | "google" | "instagram";

export interface CustomerTestimonial {
  name: string;
  city: string;
  rating: number;
  text: string;
  product: string;
  source: TestimonialSource;
  verified: boolean;
  date: string;
}

const VALID_SOURCES = new Set<TestimonialSource>(["whatsapp", "google", "instagram"]);

function isValidTestimonial(entry: unknown): entry is CustomerTestimonial {
  if (!entry || typeof entry !== "object") return false;
  const item = entry as Record<string, unknown>;
  const name = typeof item.name === "string" ? item.name.trim() : "";
  const text = typeof item.text === "string" ? item.text.trim() : "";
  const product = typeof item.product === "string" ? item.product.trim() : "";
  const city = typeof item.city === "string" ? item.city.trim() : "";
  const date = typeof item.date === "string" ? item.date.trim() : "";
  const rating = Number(item.rating);
  const source = typeof item.source === "string" ? item.source.toLowerCase() : "";

  if (!name || !text) return false;
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) return false;
  if (!VALID_SOURCES.has(source as TestimonialSource)) return false;

  void product;
  void city;
  void date;
  return true;
}

/**
 * Reads curated customer testimonials from data/testimonials.json.
 * Returns an empty array if the file does not exist or contains no valid reviews.
 */
export function readTestimonialsJson(): CustomerTestimonial[] {
  try {
    const filePath = path.join(process.cwd(), "data", "testimonials.json");
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, "utf8").trim();
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(isValidTestimonial).map((item) => ({
      name: item.name.trim(),
      city: (item.city || "").trim(),
      rating: Math.min(5, Math.max(1, Math.round(Number(item.rating)))),
      text: item.text.trim(),
      product: (item.product || "").trim(),
      source: item.source.toLowerCase() as TestimonialSource,
      verified: Boolean(item.verified),
      date: (item.date || "").trim(),
    }));
  } catch (err) {
    console.error("[readTestimonialsJson] Failed to read data/testimonials.json:", err);
    return [];
  }
}

/**
 * Filters reviews for a specific product page by matching the testimonial's
 * `product` field against the product name, slug, or significant keywords.
 */
export function filterTestimonialsForProduct(
  testimonials: CustomerTestimonial[],
  productName: string,
  productSlug?: string | null
): CustomerTestimonial[] {
  if (!Array.isArray(testimonials) || testimonials.length === 0) return [];
  const targetName = productName.trim().toLowerCase();
  const normalizedSlug = (productSlug || "").replace(/[-_]+/g, " ").trim().toLowerCase();

  return testimonials.filter((item) => {
    const reviewProd = item.product.trim().toLowerCase();
    if (!reviewProd) return false;
    if (reviewProd === targetName) return true;
    if (targetName.includes(reviewProd) || reviewProd.includes(targetName)) return true;
    if (normalizedSlug && (reviewProd.includes(normalizedSlug) || normalizedSlug.includes(reviewProd))) {
      return true;
    }
    return false;
  });
}
