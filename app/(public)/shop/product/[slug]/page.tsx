import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import productRedirectsJson from "@/data/product-redirects.json";
import {
  getProductBySlug,
  getProductReviews,
  checkUserReviewEligibility,
  recordProductView,
  getShopProducts,
  getStorePdpConfig,
} from "@/lib/data/products";
import { ProductDetailView } from "@/components/product/product-detail-view";
import {
  buildProductJsonLd,
  buildProductMetaDescription,
  formatSeoProductTitle,
} from "@/lib/seo/product-seo";
import {
  filterTestimonialsForProduct,
  readTestimonialsJson,
} from "@/lib/data/testimonials";
import { selectAccessoryRecommendations } from "@/lib/offers/bundles";
import { getAllProducts } from "@/lib/store";

interface ProductPageProps {
  params: Promise<{
    slug: string;
  }>;
  searchParams?: Promise<{
    size?: string;
  }>;
}

async function resolveRetiredSlugRedirect(
  slug: string
): Promise<{ parentSlug: string; size?: string | null } | null> {
  const map = productRedirectsJson as Record<
    string,
    { parentSlug: string; size?: string | null }
  >;
  if (map[slug]?.parentSlug) {
    return map[slug];
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("product_slug_redirects")
        .select("parent_slug, size_label")
        .eq("old_slug", slug)
        .maybeSingle();

      if (data?.parent_slug) {
        return { parentSlug: data.parent_slug, size: data.size_label };
      }
    } catch {
      // Safe fallback if migration is not applied yet
    }
  }
  return null;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product || !product.is_active) {
    return {
      title: "Product Not Found | Kanhaiya Collection",
    };
  }

  const primaryImage =
    product.images.find((img) => img.is_primary)?.image_url ||
    product.images[0]?.image_url;

  const title = formatSeoProductTitle(product);
  const description = buildProductMetaDescription(product);
  const canonicalPath = `/shop/product/${product.slug}`;

  return {
    title: {
      absolute: title,
    },
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title,
      description,
      url: canonicalPath,
      images: primaryImage ? [primaryImage] : [],
    },
  };
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: ProductPageProps) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const initialSize =
    typeof resolvedSearchParams?.size === "string"
      ? resolvedSearchParams.size.trim()
      : null;

  // 1. Fetch product detail by slug
  const product = await getProductBySlug(slug);

  // 2. Check retired size-wise URLs -> permanent 301/308 redirect to grouped parent product (?size=...)
  if (!product || !product.is_active) {
    const redirectTarget = await resolveRetiredSlugRedirect(slug);
    if (redirectTarget?.parentSlug) {
      const targetUrl = redirectTarget.size
        ? `/shop/product/${encodeURIComponent(redirectTarget.parentSlug)}?size=${encodeURIComponent(redirectTarget.size)}`
        : `/shop/product/${encodeURIComponent(redirectTarget.parentSlug)}`;
      permanentRedirect(targetUrl);
    }
    notFound();
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 3. For signed-in users, record product view to power "Continue Browsing"
  if (user) {
    await recordProductView(product.id, user.id);
  }

  // 4. Fetch reviews, eligibility, store delivery config, and related items in parallel
  const [reviewsData, eligibility, relatedResult, storeConfig, allCatalogProducts] = await Promise.all([
    getProductReviews(product.id, user?.id),
    checkUserReviewEligibility(product.id, user?.id),
    product.category?.slug
      ? getShopProducts({ categorySlug: product.category.slug, pageSize: 8 })
      : Promise.resolve({ products: [] }),
    getStorePdpConfig(),
    getAllProducts().catch(() => []),
  ]);
  const relatedProducts = relatedResult.products
    .filter((item) => item.slug !== product.slug)
    .slice(0, 4);
  const frequentlyBoughtAccessories = selectAccessoryRecommendations(
    product,
    allCatalogProducts,
    4
  );

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://kanhaiyacollection.com";
  const productJsonLd = buildProductJsonLd(
    product,
    siteUrl,
    reviewsData.summary
  );
  const productTestimonials = filterTestimonialsForProduct(
    readTestimonialsJson(),
    product.name,
    product.slug
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <ProductDetailView
        product={product}
        relatedProducts={relatedProducts}
        reviews={reviewsData.reviews}
        userPendingReview={reviewsData.userPendingReview}
        reviewSummary={reviewsData.summary}
        canReview={eligibility.canReview}
        alreadyReviewed={eligibility.alreadyReviewed}
        reviewIneligibilityReason={eligibility.reason}
        isAuthenticated={Boolean(user)}
        currentUserId={user?.id || null}
        storeConfig={storeConfig}
        productTestimonials={productTestimonials}
        frequentlyBoughtAccessories={frequentlyBoughtAccessories}
        initialSize={initialSize}
      />
    </>
  );
}
