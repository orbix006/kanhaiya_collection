"use client";

import { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Package,
  Layers,
  Sparkles,
  ExternalLink,
  Edit2,
  Trash2,
  Archive,
  RotateCcw,
  Star,
  DollarSign,
  AlertTriangle,
  Eye,
  ShoppingBag,
  Heart,
  ArrowUp,
  ArrowDown,
  Crown,
} from "lucide-react";
import { AdminDataTable, type Column } from "@/components/admin/data-table";
import { ProductModal } from "@/components/admin/product-modal";
import { ProductDeleteModal } from "@/components/admin/product-delete-modal";
import {
  archiveProductAction,
  toggleProductLovedAction,
  reorderLovedProductsAction,
} from "@/app/(admin)/admin/products/actions";
import { MAX_LOVED_PRODUCTS } from "@/lib/constants";
import { getCategoryPathLabel, getDescendantCategoryIds } from "@/lib/data/categories";
import type { Category } from "@/lib/data/homepage";
import type { ProductDetail } from "@/lib/data/products";

interface ProductManagerProps {
  initialProducts: ProductDetail[];
  categories: Category[];
  loadError?: string | null;
}

type FilterTab = "all" | "loved" | "active" | "archived" | "top_seller" | "low_stock";

function ProductThumbnail({ src, alt }: { src: string | null | undefined; alt: string }) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center bg-muted/60 text-muted-foreground p-1 select-none">
        <Package className="h-4 w-4 opacity-40 mb-0.5" />
        <span className="text-[9px] font-medium leading-none opacity-60">No Img</span>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      className="object-cover"
      sizes="48px"
      onError={() => setHasError(true)}
      unoptimized={src.startsWith("http") || src.startsWith("blob:") || src.startsWith("data:")}
    />
  );
}

export function ProductManager({
  initialProducts,
  categories: initialCategories,
  loadError,
}: ProductManagerProps) {
  const [products, setProducts] = useState<ProductDetail[]>(initialProducts);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [stockFilter, setStockFilter] = useState<"all" | "in_stock" | "out_of_stock">("all");

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDetail | null>(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState<ProductDetail | null>(null);

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [togglingLovedId, setTogglingLovedId] = useState<string | null>(null);
  const [reorderingLovedId, setReorderingLovedId] = useState<string | null>(null);

  // Initial products and categories passed from server component are authoritative
  useEffect(() => {
    if (initialProducts) {
      setProducts(
        initialProducts.map((p: any) => ({
          ...p,
          base_price:
            p.base_price !== undefined && p.base_price !== null && !isNaN(Number(p.base_price))
              ? Number(p.base_price)
              : p.price !== undefined && p.price !== null && !isNaN(Number(p.price))
                ? Number(p.price)
                : 0,
          stock_quantity:
            p.stock_quantity !== undefined && p.stock_quantity !== null && !isNaN(Number(p.stock_quantity))
              ? Number(p.stock_quantity)
              : p.stock !== undefined && p.stock !== null && !isNaN(Number(p.stock))
                ? Number(p.stock)
                : 0,
          image_url:
            p.image_url ||
            p.images?.find((i: any) => i.is_primary)?.image_url ||
            p.images?.find((i: any) => i.is_primary)?.url ||
            p.images?.[0]?.image_url ||
            p.images?.[0]?.url ||
            null,
        }))
      );
    }
    if (initialCategories) {
      setCategories(initialCategories);
    }
  }, [initialProducts, initialCategories]);

  // Ordered loved products (first item becomes homepage featured piece)
  const lovedProductsOrdered = useMemo(() => {
    return products
      .filter((p) => Boolean(p.is_loved))
      .sort((a, b) => {
        const rankA =
          a.loved_rank !== null && a.loved_rank !== undefined
            ? Number(a.loved_rank)
            : Number.MAX_SAFE_INTEGER;
        const rankB =
          b.loved_rank !== null && b.loved_rank !== undefined
            ? Number(b.loved_rank)
            : Number.MAX_SAFE_INTEGER;
        if (rankA !== rankB) return rankA - rankB;
        const atA = a.loved_at ? new Date(a.loved_at).getTime() : 0;
        const atB = b.loved_at ? new Date(b.loved_at).getTime() : 0;
        return atA - atB;
      });
  }, [products]);

  const featuredLovedId = lovedProductsOrdered[0]?.id || null;

  // Tab counts
  const tabCounts = useMemo(() => {
    return {
      all: products.length,
      loved: lovedProductsOrdered.length,
      active: products.filter((p) => p.is_active).length,
      archived: products.filter((p) => !p.is_active).length,
      top_seller: products.filter((p) => p.is_featured_top_seller).length,
      low_stock: products.filter(
        (p) => Number(p.stock_quantity ?? (p as any).stock ?? 0) <= 10
      ).length,
    };
  }, [products, lovedProductsOrdered]);

  // Filtered dataset based on tab & category (including descendant child categories)
  const filteredProducts = useMemo(() => {
    const base =
      activeTab === "loved" ? lovedProductsOrdered : products;

    return base.filter((p) => {
      // Tab filter
      if (activeTab === "loved" && !p.is_loved) return false;
      if (activeTab === "active" && !p.is_active) return false;
      if (activeTab === "archived" && p.is_active) return false;
      if (activeTab === "top_seller" && !p.is_featured_top_seller) return false;
      if (
        activeTab === "low_stock" &&
        Number(p.stock_quantity ?? (p as any).stock ?? 0) > 10
      )
        return false;

      // Category filter (includes nested child categories and subcategory/sub-subcategory links)
      if (selectedCategory !== "all") {
        const descendantIds = getDescendantCategoryIds(selectedCategory, categories);
        const matchIds = [selectedCategory, ...descendantIds];
        const productCatIds = [
          p.category_id,
          (p as any).subcategory_id,
          (p as any).sub_subcategory_id,
        ].filter(Boolean) as string[];
        if (!productCatIds.some((cid) => matchIds.includes(cid))) return false;
      }

      // Stock availability filter
      if (stockFilter !== "all") {
        const qty = Number(p.stock_quantity ?? (p as any).stock ?? 0);
        if (stockFilter === "in_stock" && qty <= 0) return false;
        if (stockFilter === "out_of_stock" && qty > 0) return false;
      }

      return true;
    });
  }, [products, lovedProductsOrdered, activeTab, selectedCategory, stockFilter, categories]);

  // Handler: Open Create Modal
  const handleCreateProduct = () => {
    setEditingProduct(null);
    setIsModalOpen(true);
    setNotification(null);
  };

  // Handler: Open Edit Modal
  const handleEditProduct = (prod: ProductDetail) => {
    setEditingProduct(prod);
    setIsModalOpen(true);
    setNotification(null);
  };

  // Handler: Open Delete Modal
  const handleDeleteProduct = (prod: ProductDetail) => {
    setDeletingProduct(prod);
    setIsDeleteModalOpen(true);
    setNotification(null);
  };

  // Handler: Quick Toggle Active Status (optimistic update with automatic rollback on failure)
  const handleToggleActive = async (prod: ProductDetail) => {
    const shouldArchive = prod.is_active;
    setTogglingId(prod.id);
    setNotification(null);
    setProducts((prev) =>
      prev.map((p) => (p.id === prod.id ? { ...p, is_active: !shouldArchive } : p))
    );

    try {
      const res = await archiveProductAction(prod.id, shouldArchive);
      setTogglingId(null);
      if (res?.error) {
        setProducts((prev) =>
          prev.map((p) => (p.id === prod.id ? { ...p, is_active: shouldArchive } : p))
        );
        setNotification({
          type: "error",
          message: res.error || "Failed to update product publication status.",
        });
        return;
      }

      setNotification({
        type: "success",
        message: shouldArchive
          ? `Product "${prod.name}" unpublished / archived.`
          : `Product "${prod.name}" published to active catalog.`,
      });
    } catch (err: any) {
      setTogglingId(null);
      setProducts((prev) =>
        prev.map((p) => (p.id === prod.id ? { ...p, is_active: shouldArchive } : p))
      );
      setNotification({
        type: "error",
        message: err?.message || "Failed to update product status.",
      });
    }
  };

  // Handler: Quick Toggle Most Loved Heart (optimistic update with automatic rollback on failure)
  const handleToggleLoved = async (prod: ProductDetail) => {
    const currentlyLoved = Boolean(prod.is_loved);
    const nextLoved = !currentlyLoved;

    if (nextLoved && tabCounts.loved >= MAX_LOVED_PRODUCTS) {
      setNotification({
        type: "error",
        message: `${MAX_LOVED_PRODUCTS} of ${MAX_LOVED_PRODUCTS} selected. Remove one to add another`,
      });
      return;
    }

    const prevSnapshot = {
      is_loved: Boolean(prod.is_loved),
      loved_rank: prod.loved_rank ?? null,
      loved_at: prod.loved_at ?? null,
    };
    const optimisticRank = nextLoved ? tabCounts.loved + 1 : null;
    const optimisticAt = nextLoved ? new Date().toISOString() : null;

    setTogglingLovedId(prod.id);
    setNotification(null);
    setProducts((prev) =>
      prev.map((p) =>
        p.id === prod.id
          ? {
              ...p,
              is_loved: nextLoved,
              loved_rank: optimisticRank,
              loved_at: optimisticAt,
            }
          : p
      )
    );

    try {
      const res = await toggleProductLovedAction(prod.id, nextLoved);
      setTogglingLovedId(null);

      if (res?.error) {
        setProducts((prev) =>
          prev.map((p) => (p.id === prod.id ? { ...p, ...prevSnapshot } : p))
        );
        setNotification({
          type: "error",
          message: res.error,
        });
        return;
      }

      setProducts((prev) =>
        prev.map((p) =>
          p.id === prod.id
            ? {
                ...p,
                is_loved: Boolean(res?.is_loved ?? nextLoved),
                loved_rank: res?.loved_rank ?? optimisticRank,
                loved_at: res?.loved_at ?? optimisticAt,
              }
            : p
        )
      );

      setNotification({
        type: "success",
        message: nextLoved
          ? `"${prod.name}" added to Our Most Loved.`
          : `"${prod.name}" removed from Our Most Loved.`,
      });
    } catch (err: any) {
      setTogglingLovedId(null);
      setProducts((prev) =>
        prev.map((p) => (p.id === prod.id ? { ...p, ...prevSnapshot } : p))
      );
      setNotification({
        type: "error",
        message: err?.message || "Failed to update Most Loved status.",
      });
    }
  };

  // Handler: Reorder Loved Products via Up / Down buttons (optimistic with rollback)
  const handleMoveLoved = async (prod: ProductDetail, direction: "up" | "down") => {
    const idx = lovedProductsOrdered.findIndex((p) => p.id === prod.id);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= lovedProductsOrdered.length) return;

    const previousRanks = new Map(
      lovedProductsOrdered.map((p) => [p.id, p.loved_rank ?? null])
    );

    const nextOrdered = [...lovedProductsOrdered];
    const [moved] = nextOrdered.splice(idx, 1);
    nextOrdered.splice(swapIdx, 0, moved);
    const orderedIds = nextOrdered.map((p) => p.id);
    const newRankMap = new Map(orderedIds.map((id, i) => [id, i + 1]));

    setReorderingLovedId(prod.id);
    setNotification(null);
    setProducts((prev) =>
      prev.map((p) =>
        newRankMap.has(p.id) ? { ...p, loved_rank: newRankMap.get(p.id) ?? null } : p
      )
    );

    try {
      const res = await reorderLovedProductsAction(orderedIds);
      setReorderingLovedId(null);

      if (res?.error) {
        setProducts((prev) =>
          prev.map((p) =>
            previousRanks.has(p.id)
              ? { ...p, loved_rank: previousRanks.get(p.id) ?? null }
              : p
          )
        );
        setNotification({
          type: "error",
          message: res.error,
        });
        return;
      }

      setNotification({
        type: "success",
        message: `Updated homepage display order for "${prod.name}".`,
      });
    } catch (err: any) {
      setReorderingLovedId(null);
      setProducts((prev) =>
        prev.map((p) =>
          previousRanks.has(p.id)
            ? { ...p, loved_rank: previousRanks.get(p.id) ?? null }
            : p
        )
      );
      setNotification({
        type: "error",
        message: err?.message || "Failed to reorder Most Loved products.",
      });
    }
  };

  // Handler: Save Success (Insert or Update)
  const handleSaveSuccess = (savedPayload: any) => {
    const normalizedSaved: ProductDetail = {
      ...savedPayload,
      base_price:
        savedPayload.base_price !== undefined && savedPayload.base_price !== null && !isNaN(Number(savedPayload.base_price))
          ? Number(savedPayload.base_price)
          : savedPayload.price !== undefined && savedPayload.price !== null && !isNaN(Number(savedPayload.price))
            ? Number(savedPayload.price)
            : 0,
      stock_quantity:
        savedPayload.stock_quantity !== undefined && savedPayload.stock_quantity !== null && !isNaN(Number(savedPayload.stock_quantity))
          ? Number(savedPayload.stock_quantity)
          : savedPayload.stock !== undefined && savedPayload.stock !== null && !isNaN(Number(savedPayload.stock))
            ? Number(savedPayload.stock)
            : 0,
      image_url:
        savedPayload.image_url ||
        savedPayload.images?.find((i: any) => i.is_primary)?.image_url ||
        savedPayload.images?.find((i: any) => i.is_primary)?.url ||
        savedPayload.images?.[0]?.image_url ||
        savedPayload.images?.[0]?.url ||
        null,
      category:
        savedPayload.category ||
        categories.find((c) => c.id === savedPayload.category_id) ||
        null,
    };

    setProducts((prev) => {
      const exists = prev.some((p) => p.id === normalizedSaved.id);
      if (exists) {
        return prev.map((p) => (p.id === normalizedSaved.id ? { ...p, ...normalizedSaved } : p));
      }
      return [normalizedSaved, ...prev];
    });

    setNotification({
      type: "success",
      message: `Product "${savedPayload.name}" saved successfully.`,
    });
  };

  // Handler: Delete/Archive Success from Delete Modal
  const handleDeleteSuccess = (deletedId: string, actionType: "archive" | "delete") => {
    if (actionType === "delete") {
      setProducts((prev) => prev.filter((p) => p.id !== deletedId));
    } else {
      setProducts((prev) =>
        prev.map((p) => (p.id === deletedId ? { ...p, is_active: false } : p))
      );
    }

    setNotification({
      type: "success",
      message:
        actionType === "delete"
          ? "Product permanently removed from store catalog."
          : "Product archived successfully.",
    });
  };

  // Data table columns aligned with Phase 3 specifications
  const columns: Column<ProductDetail>[] = [
    {
      key: "name",
      header: "Product",
      sortable: true,
      className: "min-w-[260px]",
      render: (item) => {
        const primaryImg =
          item.images?.find((img: any) => img.is_primary)?.image_url ||
          (item.images?.find((img: any) => img.is_primary) as any)?.url ||
          item.images?.[0]?.image_url ||
          (item.images?.[0] as any)?.url ||
          item.image_url ||
          (item as any).url ||
          null;

        return (
          <div className="flex items-center gap-3 py-1">
            <div className="relative h-12 w-12 shrink-0 rounded-xl overflow-hidden bg-muted border border-border/80">
              <ProductThumbnail src={primaryImg} alt={item.name} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-xs text-foreground truncate block">
                  {item.name}
                </span>
                {item.is_featured_top_seller && (
                  <span
                    title="Featured Top Seller"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold shrink-0"
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    Top
                  </span>
                )}
                {item.is_loved && (
                  <span
                    title={
                      item.id === featuredLovedId
                        ? "Featured (#1 in Our Most Loved on Homepage)"
                        : "Curated in Our Most Loved"
                    }
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-[#9A6612] border border-amber-500/30 text-[10px] font-bold shrink-0"
                  >
                    <Heart className="h-2.5 w-2.5 fill-[#C8891A] text-[#C8891A]" />
                    {item.id === featuredLovedId ? "Featured" : "Loved"}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                {item.description || "Authentic handcrafted devotional item"}
              </span>
              {item.is_loved &&
                (Number(item.stock_quantity ?? 0) <= 0 || !item.is_active) && (
                  <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                    <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                    {Number(item.stock_quantity ?? 0) <= 0
                      ? "Hidden on site: out of stock"
                      : "Hidden on site: inactive"}
                  </span>
                )}
            </div>
          </div>
        );
      },
    },
    {
      key: "category",
      header: "Category Hierarchy",
      className: "min-w-[200px]",
      render: (item) => {
        const path = item.category_id
          ? getCategoryPathLabel(item.category_id, categories)
          : item.category?.name || "Uncategorized";

        return (
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-foreground flex items-center gap-1.5 truncate">
              <span className="px-2 py-0.5 rounded-md bg-muted text-[11px] font-medium text-foreground/90 border border-border/60">
                {path}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      key: "brand",
      header: "Brand",
      sortable: true,
      className: "w-32",
      render: (item) => (
        <span className="text-xs font-medium text-foreground">
          {item.brand || "Kanhaiya Collection"}
        </span>
      ),
    },
    {
      key: "sku",
      header: "SKU",
      sortable: true,
      className: "w-32",
      render: (item) => (
        <div className="flex items-center gap-1">
          <span className="font-mono text-[11px] font-semibold bg-muted/70 text-foreground px-2 py-0.5 rounded-md border border-border">
            {item.sku || "—"}
          </span>
        </div>
      ),
    },
    {
      key: "batch_number",
      header: "Batch Identifier",
      sortable: true,
      className: "w-36",
      render: (item) => (
        <div className="flex flex-col gap-0.5">
          <span
            title="Development Model Batch Identifier: stable unique batch generated centrally; flagged for persistent DB migration approval."
            className="font-mono text-[11px] font-bold text-amber-800 dark:text-amber-200 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md w-fit cursor-help"
          >
            {item.batch_number || "—"}
          </span>
          <span className="text-[9px] uppercase tracking-wider text-muted-foreground/80 font-bold">
            Dev Model
          </span>
        </div>
      ),
    },
    {
      key: "base_price",
      header: "Price",
      sortable: true,
      className: "w-28",
      render: (item) => {
        const effectivePrice = item.base_price ?? (item as any).price;
        const comparePrice =
          item.compare_at_price ?? (item as any).compare_price ?? (item as any).mrp;
        const hasValidPrice =
          effectivePrice !== undefined &&
          effectivePrice !== null &&
          !isNaN(Number(effectivePrice));
        const numPrice = hasValidPrice ? Number(effectivePrice) : 0;
        const numCompare =
          comparePrice !== undefined &&
            comparePrice !== null &&
            !isNaN(Number(comparePrice))
            ? Number(comparePrice)
            : null;
        const hasDiscount = numCompare !== null && numCompare > numPrice;

        return (
          <div className="space-y-0.5">
            <div className="font-bold text-xs text-foreground">
              {hasValidPrice ? `₹${numPrice.toLocaleString("en-IN")}` : "—"}
            </div>
            {hasDiscount && numCompare !== null && (
              <div className="flex items-center gap-1 text-[10px]">
                <span className="line-through text-muted-foreground">
                  ₹{numCompare.toLocaleString("en-IN")}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  {Math.round(((numCompare - numPrice) / numCompare) * 100)}% off
                </span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "stock_quantity",
      header: "Stock",
      sortable: true,
      className: "w-28",
      render: (item) => {
        const stockQty = Number(item.stock_quantity ?? (item as any).stock ?? 0);
        const isOutOfStock = stockQty <= 0;
        const isLowStock = stockQty > 0 && stockQty <= 10;

        return (
          <div className="space-y-1">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${isOutOfStock
                ? "bg-destructive/10 text-destructive border border-destructive/20"
                : isLowStock
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                }`}
            >
              {isOutOfStock ? (
                "Out of Stock"
              ) : isLowStock ? (
                `Low (${stockQty})`
              ) : (
                `${stockQty} in stock`
              )}
            </span>
          </div>
        );
      },
    },
    {
      key: "is_active",
      header: "Status",
      sortable: true,
      className: "w-28",
      render: (item) => {
        const isToggling = togglingId === item.id;

        return (
          <button
            type="button"
            onClick={() => handleToggleActive(item)}
            disabled={isToggling}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer disabled:opacity-50 ${item.is_active
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20"
              : "bg-muted text-muted-foreground border border-border hover:bg-muted/80"
              }`}
            title={item.is_active ? "Click to archive (hide from storefront)" : "Click to activate on storefront"}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${item.is_active ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"
                }`}
            />
            <span>
              {isToggling ? "Saving..." : item.is_active ? "Active" : "Archived"}
            </span>
          </button>
        );
      },
    },
    {
      key: "loved_rank",
      header: "Loved",
      sortable: true,
      className: "w-36",
      render: (item) => {
        const isLoved = Boolean(item.is_loved);
        const isTogglingLoved = togglingLovedId === item.id;
        const isReordering = reorderingLovedId === item.id;
        const lovedIdx = isLoved
          ? lovedProductsOrdered.findIndex((p) => p.id === item.id)
          : -1;
        const isFeatured = item.id === featuredLovedId;

        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleLoved(item)}
              disabled={isTogglingLoved}
              aria-label={isLoved ? "Remove from Most Loved" : "Mark as Most Loved"}
              aria-pressed={isLoved}
              title={
                isLoved
                  ? "Remove from Our Most Loved"
                  : tabCounts.loved >= MAX_LOVED_PRODUCTS
                    ? `${MAX_LOVED_PRODUCTS} of ${MAX_LOVED_PRODUCTS} selected. Remove one to add another`
                    : "Mark as Most Loved"
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer disabled:opacity-50 ${
                isLoved
                  ? "bg-amber-500/15 border-[#C8891A]/50 text-[#8B5A0B] hover:bg-amber-500/25"
                  : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-[#C8891A]/40"
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                  isLoved
                    ? "fill-[#C8891A] text-[#C8891A] scale-105"
                    : "text-muted-foreground"
                }`}
              />
              <span>
                {isTogglingLoved
                  ? "..."
                  : isLoved
                    ? isFeatured
                      ? "#1 Featured"
                      : `#${lovedIdx + 1}`
                    : "Love"}
              </span>
            </button>

            {isLoved && lovedProductsOrdered.length > 1 && (
              <div className="flex flex-col gap-0.5">
                <button
                  type="button"
                  onClick={() => handleMoveLoved(item, "up")}
                  disabled={isReordering || lovedIdx <= 0}
                  title="Move up in Most Loved order"
                  aria-label={`Move ${item.name} up in Most Loved order`}
                  className="p-0.5 rounded border border-border/70 bg-card text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveLoved(item, "down")}
                  disabled={
                    isReordering ||
                    lovedIdx < 0 ||
                    lovedIdx >= lovedProductsOrdered.length - 1
                  }
                  title="Move down in Most Loved order"
                  aria-label={`Move ${item.name} down in Most Loved order`}
                  className="p-0.5 rounded border border-border/70 bg-card text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      className: "w-28 text-right",
      render: (item) => (
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/shop/product/${item.slug}`}
            target="_blank"
            title="View live product page on storefront"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => handleEditProduct(item)}
            title="Edit Product"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
          >
            <Edit2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteProduct(item)}
            title="Archive or Delete"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`flex items-center gap-2 p-4 rounded-2xl border text-xs font-semibold animate-in fade-in duration-200 ${notification.type === "success"
            ? "border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
            : "border-destructive/40 bg-destructive/10 text-destructive"
            }`}
        >
          {notification.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Database Loading Error Alert */}
      {loadError && (
        <div className="flex items-center gap-2.5 p-4 rounded-2xl border border-destructive/40 bg-destructive/10 text-destructive text-xs font-semibold">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold">Database Loading Issue Detected</div>
            <div className="text-[11px] opacity-90">{loadError}</div>
          </div>
        </div>
      )}

      {/* Metric Cards Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-semibold">Total Catalog</span>
            <Package className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {tabCounts.all}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {tabCounts.active} live in storefront
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-semibold">Top Sellers</span>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {tabCounts.top_seller}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            Featured on homepage & badges
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-semibold">Low Stock Alert</span>
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {tabCounts.low_stock}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            ≤ 10 inventory remaining
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-xs font-semibold">Archived / Inactive</span>
            <Archive className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {tabCounts.archived}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            Hidden from customer catalog
          </div>
        </div>
      </div>

      {/* Filter Tabs & Category Selector Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-muted/40 p-2 rounded-2xl border border-border/60">
        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${activeTab === "all"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            All Products ({tabCounts.all})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("loved")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${activeTab === "loved"
              ? "bg-card text-[#9A6612] shadow-xs border border-[#C8891A]/30"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <Heart
              className={`h-3 w-3 ${
                activeTab === "loved"
                  ? "fill-[#C8891A] text-[#C8891A]"
                  : "text-[#C8891A]"
              }`}
            />
            <span>Loved only ({tabCounts.loved})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("active")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${activeTab === "active"
              ? "bg-card text-emerald-600 dark:text-emerald-400 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            Active ({tabCounts.active})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("top_seller")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${activeTab === "top_seller"
              ? "bg-card text-amber-600 dark:text-amber-400 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            Top Sellers ({tabCounts.top_seller})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("low_stock")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${activeTab === "low_stock"
              ? "bg-card text-amber-700 dark:text-amber-300 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            Low Stock ({tabCounts.low_stock})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("archived")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${activeTab === "archived"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            Archived ({tabCounts.archived})
          </button>
        </div>

        {/* Category, Stock Filter, Loved Counter & Add Product Button */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold whitespace-nowrap ${
              tabCounts.loved >= MAX_LOVED_PRODUCTS
                ? "bg-amber-500/15 border-[#C8891A]/50 text-[#8B5A0B]"
                : "bg-card border-border text-muted-foreground"
            }`}
            title="Curated items shown in Our Most Loved (first item is Featured on homepage)"
          >
            <Crown className="h-3 w-3 text-[#C8891A]" />
            <span>
              {tabCounts.loved} of {MAX_LOVED_PRODUCTS} selected
            </span>
          </span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter by category"
            className="h-8.5 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground font-medium focus:border-primary focus:outline-hidden max-w-[160px] min-[400px]:max-w-[200px] sm:max-w-xs truncate"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {getCategoryPathLabel(c.id, categories)}
              </option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as "all" | "in_stock" | "out_of_stock")}
            aria-label="Filter by stock availability"
            className="h-8.5 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground font-medium focus:border-primary focus:outline-hidden"
          >
            <option value="all">All Stock</option>
            <option value="in_stock">In Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>

          <button
            type="button"
            onClick={handleCreateProduct}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-xs hover:bg-primary/90 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Main Admin Data Table */}
      <AdminDataTable
        key={activeTab === "loved" ? "loved-view" : "catalog-view"}
        columns={columns}
        data={filteredProducts}
        searchPlaceholder="Search products by name, product ID, SKU, or batch..."
        searchKeys={["name", "id", "sku", "batch_number", "brand"]}
        initialSortKey={activeTab === "loved" ? "loved_rank" : "name"}
        initialSortDirection="asc"
        defaultPageSize={10}
        emptyMessage={
          activeTab === "loved"
            ? "No loved products curated yet. Click the heart icon on up to 8 products to feature them on the homepage."
            : activeTab === "all"
              ? "No products found in catalog. Click 'Add Product' to create one."
              : `No products found matching tab "${activeTab}".`
        }
      />

      {/* Product Create/Edit Modal */}
      <ProductModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        product={editingProduct}
        categories={categories}
        lovedCount={tabCounts.loved}
        onSuccess={handleSaveSuccess}
      />

      {/* Product Delete/Archive Modal */}
      <ProductDeleteModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        product={deletingProduct}
        onSuccess={handleDeleteSuccess}
      />
    </div>
  );
}
