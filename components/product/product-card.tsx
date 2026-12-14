import Link from "next/link";
import Image from "next/image";
import { Star, ShoppingBag, Eye } from "lucide-react";
import type { ProductItem } from "@/lib/data/homepage";
import { AddToCartButton } from "@/components/cart/add-to-cart-button";

interface ProductCardProps {
  product: ProductItem;
  priority?: boolean;
}

export function ProductCard({ product, priority = false }: ProductCardProps) {
  const effectiveBasePrice = Number(product.base_price ?? (product as any).price ?? 0);
  const effectiveComparePrice =
    product.compare_at_price !== undefined && product.compare_at_price !== null
      ? Number(product.compare_at_price)
      : (product as any).compare_price !== undefined && (product as any).compare_price !== null
        ? Number((product as any).compare_price)
        : null;

  const discountPercent =
    effectiveComparePrice && effectiveComparePrice > effectiveBasePrice
      ? Math.round(
        ((effectiveComparePrice - effectiveBasePrice) /
          effectiveComparePrice) *
        100
      )
      : null;

  const formattedBasePrice = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(effectiveBasePrice);

  const formattedComparePrice = effectiveComparePrice
    ? new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(effectiveComparePrice)
    : null;

  const isInStock = Boolean(
    (product as any).in_stock ??
      Number(product.stock_quantity ?? (product as any).stock ?? 0) > 0
  );
  const isOutOfStock = !isInStock;

  const displayImageUrl =
    product.image_url ||
    (product as any).images?.find((img: any) => img.is_primary)?.image_url ||
    (product as any).images?.find((img: any) => img.is_primary)?.url ||
    (product as any).images?.[0]?.image_url ||
    (product as any).images?.[0]?.url ||
    null;

  return (
    <div className="group relative flex flex-col rounded-2xl border border-border/70 bg-card text-card-foreground shadow-xs hover:shadow-[0_14px_34px_rgba(59,36,22,0.10)] hover:border-[#C8891A]/50 transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 overflow-hidden">
      {/* Product Image Container */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-muted/40">
        <Link
          href={`/shop/product/${product.slug}`}
          className="block h-full w-full"
          tabIndex={-1}
        >
          {displayImageUrl ? (
            <Image
              src={displayImageUrl}
              alt={product.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              priority={priority}
              unoptimized={
                displayImageUrl.startsWith("http") ||
                displayImageUrl.startsWith("blob:") ||
                displayImageUrl.startsWith("data:")
              }
              className="object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-muted/60 text-muted-foreground">
              <ShoppingBag className="h-10 w-10 stroke-[1.5] opacity-40" />
            </div>
          )}
        </Link>

        {/* Top Badges */}
        <div className="absolute top-2 left-2 min-[380px]:top-3 min-[380px]:left-3 flex flex-col gap-1.5 z-10 pointer-events-none">
          {discountPercent && discountPercent > 0 && (
            <span className="inline-flex items-center rounded-md bg-destructive px-1.5 min-[380px]:px-2 py-0.5 text-[9px] min-[380px]:text-[11px] font-bold text-destructive-foreground shadow-xs tracking-tight">
              Save {discountPercent}%
            </span>
          )}
          {product.is_featured_top_seller && (
            <span className="inline-flex items-center rounded-md bg-amber-500/90 text-amber-950 backdrop-blur-xs px-1.5 min-[380px]:px-2 py-0.5 text-[9px] min-[380px]:text-[11px] font-bold shadow-xs">
              Top Pick
            </span>
          )}
        </div>

        {/* Stock status badge (strictly In Stock / Out of Stock — never expose counts) */}
        {isOutOfStock ? (
          <span className="absolute bottom-2 left-2 min-[380px]:bottom-3 min-[380px]:left-3 rounded-md bg-neutral-900/80 text-white px-1.5 min-[380px]:px-2 py-0.5 text-[9px] min-[380px]:text-[10px] font-medium backdrop-blur-xs">
            Out of Stock
          </span>
        ) : (
          <span className="absolute bottom-2 left-2 min-[380px]:bottom-3 min-[380px]:left-3 rounded-md bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-200 px-1.5 min-[380px]:px-2 py-0.5 text-[9px] min-[380px]:text-[10px] font-medium backdrop-blur-xs border border-emerald-300/50">
            In Stock
          </span>
        )}

        {/* Hover Quick Action Buttons */}
        <div className="absolute inset-x-2 min-[380px]:inset-x-3 bottom-2 min-[380px]:bottom-3 flex items-center justify-center gap-2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 z-10">
          <Link
            href={`/shop/product/${product.slug}`}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-background/95 backdrop-blur text-foreground border border-border/80 px-2.5 min-[380px]:px-3 py-1.5 min-[380px]:py-2 text-xs font-semibold shadow-md hover:bg-primary hover:text-primary-foreground hover:border-primary transition-colors"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>View Details</span>
          </Link>
        </div>
      </div>

      {/* Product Content Details */}
      <div className="flex flex-1 flex-col p-2.5 min-[380px]:p-3.5 sm:p-4">
        {/* Brand & Ratings */}
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground mb-1">
          {product.brand ? (
            <span className="font-medium tracking-wider uppercase text-[9px] min-[380px]:text-[10px] text-muted-foreground/80 truncate">
              {product.brand}
            </span>
          ) : (
            <span />
          )}

          {product.avg_rating > 0 && (
            <div className="flex items-center gap-1 shrink-0 font-medium text-amber-600 dark:text-amber-400">
              <Star className="h-3 w-3 min-[380px]:h-3.5 min-[380px]:w-3.5 fill-amber-500 text-amber-500" />
              <span className="text-xs">{product.avg_rating.toFixed(1)}</span>
              {product.review_count > 0 && (
                <span className="text-muted-foreground/70 text-[10px] min-[380px]:text-[11px]">
                  ({product.review_count})
                </span>
              )}
            </div>
          )}
        </div>

        {/* Product Name */}
        <h3 className="font-semibold text-xs min-[380px]:text-sm sm:text-base leading-snug line-clamp-2 text-foreground group-hover:text-primary transition-colors">
          <Link href={`/shop/product/${product.slug}`}>{product.name}</Link>
        </h3>

        {/* Pricing & Add to Cart */}
        <div className="mt-auto pt-2 min-[380px]:pt-3 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex flex-wrap items-baseline gap-1 sm:gap-1.5">
            <span className="text-sm min-[380px]:text-base sm:text-lg font-bold text-foreground">
              {formattedBasePrice}
            </span>
            {formattedComparePrice && (
              <span className="text-[10px] min-[380px]:text-xs sm:text-sm text-muted-foreground line-through">
                {formattedComparePrice}
              </span>
            )}
          </div>

          <AddToCartButton
            productId={product.id}
            productName={product.name}
            productSlug={product.slug}
            isOutOfStock={isOutOfStock}
          />
        </div>
      </div>
    </div>
  );
}
