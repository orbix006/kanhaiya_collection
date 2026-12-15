import { createClient } from "@/lib/supabase/server";
export type {
  AdminReviewItem,
  AdminReviewFilterParams,
  AdminReviewStats,
} from "./review-types";
import type {
  AdminReviewItem,
  AdminReviewFilterParams,
  AdminReviewStats,
} from "./review-types";

// In-memory demo reviews store for offline/local development
const demoReviewsStore: Map<string, AdminReviewItem> = new Map();

function initDemoReviewsIfEmpty(): AdminReviewItem[] {
  if (demoReviewsStore.size > 0) {
    return Array.from(demoReviewsStore.values());
  }

  const defaultReviews: AdminReviewItem[] = [];

  return defaultReviews;
}

/**
 * Retrieves all reviews with purchase linkage for store moderation
 */
export async function getAdminReviews(
  filterParams?: AdminReviewFilterParams
): Promise<{ reviews: AdminReviewItem[]; stats: AdminReviewStats }> {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    const { loadMockReviews } = await import("@/lib/mock-data/admin-store");
    const result = loadMockReviews(filterParams);
    return {
      reviews: result.reviews as AdminReviewItem[],
      stats: result.stats,
    };
  }

  const supabase = await createClient();

  let query = supabase
    .from("product_reviews")
    .select(`
      id,
      product_id,
      user_id,
      order_item_id,
      rating,
      review_text,
      images,
      is_approved,
      created_at,
      products:products(
        id,
        name,
        slug,
        product_images(image_url, is_primary)
      ),
      profiles:profiles(
        id,
        full_name,
        avatar_url,
        phone
      ),
      order_items:order_items(
        id,
        order_id,
        product_name,
        variant_name,
        unit_price,
        quantity,
        orders:orders(
          id,
          order_number,
          status,
          placed_at
        )
      )
    `)
    .order("created_at", { ascending: false });

  if (filterParams?.status === "pending") {
    query = query.eq("is_approved", false);
  } else if (filterParams?.status === "approved") {
    query = query.eq("is_approved", true);
  }

  if (filterParams?.rating && filterParams.rating !== "all") {
    query = query.eq("rating", Number(filterParams.rating));
  }

  const { data: dbReviews, error } = await query;

  if (error || !dbReviews) {
    console.error("[getAdminReviews] Error querying reviews:", error?.message);
    return {
      reviews: [],
      stats: {
        totalCount: 0,
        pendingCount: 0,
        approvedCount: 0,
        averageRating: 0,
        verifiedCount: 0,
      },
    };
  }

  let mapped: AdminReviewItem[] = dbReviews.map((r: any) => {
    const rawProd = Array.isArray(r.products) ? r.products[0] : r.products;
    const rawProfile = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
    const rawItem = Array.isArray(r.order_items) ? r.order_items[0] : r.order_items;
    const rawOrder = rawItem
      ? Array.isArray(rawItem.orders)
        ? rawItem.orders[0]
        : rawItem.orders
      : null;

    const prodImages = rawProd?.product_images || [];
    const primaryImg =
      prodImages.find((img: any) => img.is_primary)?.image_url ||
      prodImages[0]?.image_url ||
      null;

    const isVerified = Boolean(r.order_item_id && rawItem);

    return {
      id: r.id,
      product_id: r.product_id,
      product_name: rawProd?.name || "Product",
      product_slug: rawProd?.slug || "",
      product_image: primaryImg,
      user_id: r.user_id,
      author_name: rawProfile?.full_name || "Customer",
      author_email: null,
      author_phone: rawProfile?.phone || null,
      author_avatar: rawProfile?.avatar_url || null,
      rating: Number(r.rating),
      review_text: r.review_text,
      images: Array.isArray(r.images) ? r.images : [],
      is_approved: Boolean(r.is_approved),
      created_at: r.created_at,
      order_item_id: r.order_item_id,
      is_verified_purchase: isVerified,
      order_id: rawOrder?.id || rawItem?.order_id || null,
      order_number: rawOrder?.order_number || null,
      order_status: rawOrder?.status || null,
      order_placed_at: rawOrder?.placed_at || null,
      variant_name: rawItem?.variant_name || null,
      unit_price: rawItem?.unit_price ? Number(rawItem.unit_price) : null,
      quantity: rawItem?.quantity ? Number(rawItem.quantity) : null,
    };
  });

  if (filterParams?.verification === "verified") {
    mapped = mapped.filter((r) => r.is_verified_purchase);
  } else if (filterParams?.verification === "unverified") {
    mapped = mapped.filter((r) => !r.is_verified_purchase);
  }

  if (filterParams?.searchQuery?.trim()) {
    const q = filterParams.searchQuery.toLowerCase().trim();
    mapped = mapped.filter(
      (r) =>
        r.product_name.toLowerCase().includes(q) ||
        r.author_name.toLowerCase().includes(q) ||
        (r.review_text && r.review_text.toLowerCase().includes(q)) ||
        (r.order_number && r.order_number.toLowerCase().includes(q))
    );
  }

  // Calculate stats from all reviews in DB
  const { data: allReviewsStats } = await supabase
    .from("product_reviews")
    .select("is_approved, rating, order_item_id");

  let totalCount = 0;
  let pendingCount = 0;
  let approvedCount = 0;
  let ratingSum = 0;
  let verifiedCount = 0;

  if (allReviewsStats) {
    totalCount = allReviewsStats.length;
    for (const row of allReviewsStats) {
      if (row.is_approved) {
        approvedCount++;
        ratingSum += Number(row.rating || 0);
      } else {
        pendingCount++;
      }
      if (row.order_item_id) {
        verifiedCount++;
      }
    }
  }

  const averageRating =
    approvedCount > 0 ? Number((ratingSum / approvedCount).toFixed(1)) : 0;

  return {
    reviews: mapped,
    stats: {
      totalCount,
      pendingCount,
      approvedCount,
      averageRating,
      verifiedCount,
    },
  };
}

export function getDemoReviewsStore() {
  return demoReviewsStore;
}
