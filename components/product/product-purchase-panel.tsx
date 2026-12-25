"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ShoppingBag,
  ArrowRight,
  Plus,
  Minus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  MessageCircle,
  Mail,
  Star,
  Banknote,
  MapPin,
  ChevronDown,
  Truck,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  Ruler,
  Check,
} from "lucide-react";
import { CONTACT_CONFIG } from "@/lib/constants";
import { getProductSizeType } from "@/lib/sizing";
import type {
  ProductDetail,
  ProductRatingSummary,
  ProductVariant,
  StorePdpConfig,
} from "@/lib/data/products";
import { addToCartAction } from "@/app/(public)/cart/actions";
import { useLocation } from "@/components/layout/location-context";
import { useCart } from "@/components/cart/cart-context";
import { useI18n } from "@/lib/i18n/client";
import { buildDescriptiveH1 } from "@/lib/seo/product-seo";
import {
  CHITRAPATT_PRESET_SIZES,
  GOPAL_JI_PRESET_SIZES,
  LENGHA_PATKA_PRESET_SIZES,
  isPhotoframeCategoryOrProduct,
  parseStyleCutVariant,
} from "@/lib/catalog/poshak-sizes";
import { PincodeChecker } from "./pincode-checker";
import { MorpankhButton } from "@/components/ui/morpankh-button";

const GopalJiSizeGuideModal = dynamic(
  () =>
    import("./gopal-ji-size-guide-modal").then((m) => m.GopalJiSizeGuideModal),
  { ssr: false }
);

interface ProductPurchasePanelProps {
  product: ProductDetail;
  reviewSummary: ProductRatingSummary;
  storeConfig: StorePdpConfig;
  onVariantChange?: (variant: ProductVariant | null) => void;
  selectedColor?: string | null;
  onColorChange?: (colorName: string) => void;
  initialSize?: string | null;
}

const NON_INDIA_LOCATIONS = [
  "united states",
  "usa",
  "united kingdom",
  "uk",
  "canada",
  "australia",
  "singapore",
  "uae",
  "dubai",
  "germany",
  "france",
  "japan",
];

function isVerifiedIndiaOrigin(
  product: ProductDetail,
  variant: ProductVariant | null
): boolean {
  const variantOrigin = variant?.attributes?.origin ?? variant?.attributes?.country_of_origin;
  const variantMadeInIndia = variant?.attributes?.made_in_india;
  if (variantMadeInIndia === true) return true;

  const rawOrigin = String(variantOrigin ?? product.country_of_origin ?? "").trim();
  if (!rawOrigin) return false;
  return /^(india|in|bharat)$/i.test(rawOrigin) || /made in india/i.test(rawOrigin);
}

function formatSpecLabel(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const POSHAK_SIZE_PATTERN =
  /(poshak|vastra|laddu[\s-]*gopal|gopal[\s-]*ji|kanha|thakur[\s-]*ji|bal[\s-]*gopal|lehenga|patka|dhoti|pagdi|size[\s-]*\d+|\d+[\s-]*no\b)/i;

function isApplicableSizeGuideProduct(product: ProductDetail): boolean {
  if (product.variants.length > 0) return true;
  if (product.size_label && product.size_label.trim().length > 0) return true;

  const haystack = [
    product.name,
    product.slug,
    product.category?.name,
    product.category?.slug,
    product.deity,
  ]
    .filter(Boolean)
    .join(" ");

  return POSHAK_SIZE_PATTERN.test(haystack);
}

export function ProductPurchasePanel({
  product,
  reviewSummary,
  storeConfig,
  onVariantChange,
  selectedColor = null,
  onColorChange,
  initialSize = null,
}: ProductPurchasePanelProps) {
  const router = useRouter();
  const { t } = useI18n();
  const { location } = useLocation();
  const { cartDetails, cartCount, refreshCart } = useCart();
  const sizeType = getProductSizeType({
    categoryName: product.category?.name,
    categorySlug: product.category?.slug,
    productName: product.name,
    productSlug: product.slug,
    deity: product.deity,
  });
  const hasSizing = sizeType !== null;
  const hasVariants = hasSizing && product.variants.length > 0;
  const isPhotoframe = sizeType === "photoframes";
  const showSizeGuide = hasSizing;
  const showCustomSizeOption = hasSizing;

  const fallbackSizeLabels: readonly string[] = (() => {
    if (hasVariants || !showCustomSizeOption) return [];
    if (isPhotoframe) return CHITRAPATT_PRESET_SIZES;
    const haystack = [
      product.name,
      product.slug,
      product.category?.name,
      product.category?.slug,
      product.deity,
    ]
      .filter(Boolean)
      .join(" ");
    if (/radha\s*krishna|r\.?k\.?|ganesh\s*laxmi|g\.?l\.?/i.test(haystack)) {
      return ["Short", "Long"];
    }
    if (/lengha|lehenga|patka|durga|hanuman|sai\s*baba/i.test(haystack)) {
      return LENGHA_PATKA_PRESET_SIZES;
    }
    return GOPAL_JI_PRESET_SIZES;
  })();

  const [selectedCut, setSelectedCut] = useState<"Short" | "Long">("Short");
  const [isCustomSizeSelected, setIsCustomSizeSelected] = useState(false);
  const [customSizeMeasurement, setCustomSizeMeasurement] = useState("");
  const [selectedFallbackSize, setSelectedFallbackSize] = useState<string | null>(() => {
    if (hasVariants || fallbackSizeLabels.length === 0) return null;
    if (initialSize) {
      const target = initialSize.toLowerCase().trim();
      const match = fallbackSizeLabels.find(
        (s) => s.toLowerCase() === target || s.toLowerCase().startsWith(target)
      );
      if (match) return match;
    }
    return fallbackSizeLabels[0];
  });

  // Keep Custom Size separate so it renders once at the end of the selector
  const isCustomSizeLabel = (label: string) =>
    label.trim().toLowerCase() === "custom size";
  const customSizeVariant =
    product.variants.find((v) => isCustomSizeLabel(v.variant_name)) || null;
  const standardVariants = product.variants.filter(
    (v) => !isCustomSizeLabel(v.variant_name)
  );
  const customSizeAvailable = Boolean(
    customSizeVariant &&
      (customSizeVariant.in_stock ?? customSizeVariant.stock_quantity > 0) &&
      Number(customSizeVariant.price ?? 0) > 0
  );

  // Keep variantCutEntries defined after state for rendering
  const variantCutEntries = standardVariants.map((v) => ({
    variant: v,
    ...parseStyleCutVariant(v.variant_name, v.attributes),
  }));
  const hasShortVariants = variantCutEntries.some((e) => e.cut === "Short");
  const hasLongVariants = variantCutEntries.some((e) => e.cut === "Long");
  const hasStyleCutToggle = hasShortVariants && hasLongVariants;

  // Match initial ?size= URL query, or default to the first in-stock variant
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(() => {
    const pool = standardVariants.length > 0 ? standardVariants : product.variants;
    if (initialSize && pool.length > 0) {
      const target = initialSize
        .toLowerCase()
        .replace(/^size\s*/i, "")
        .replace(/\s*\([^)]*\)/g, "")
        .replace(/^no\.?\s*/i, "")
        .trim();
      const matched = pool.find((v) => {
        const raw = v.variant_name.toLowerCase();
        const vNorm = raw
          .replace(/^size\s*/i, "")
          .replace(/\s*\([^)]*\)/g, "")
          .replace(/^no\.?\s*/i, "")
          .trim();
        const available =
          Boolean(v.in_stock ?? v.stock_quantity > 0) && Number(v.price ?? 0) > 0;
        return (
          available &&
          (vNorm === target || raw === initialSize.toLowerCase() || raw.startsWith(target))
        );
      });
      if (matched) return matched;
    }
    if (pool.length > 0) {
      const firstInStock = pool.find(
        (v) => Boolean(v.in_stock ?? v.stock_quantity > 0) && Number(v.price ?? 0) > 0
      );
      return firstInStock || pool[0] || null;
    }
    return null;
  });

  // Check localStorage saved size if no explicit ?size= query was provided
  useEffect(() => {
    if (initialSize || product.variants.length === 0) return;
    try {
      const saved = localStorage.getItem("kc_selected_poshak_size");
      if (!saved) return;
      const target = saved
        .toLowerCase()
        .replace(/^size\s*/i, "")
        .replace(/\s*\([^)]*\)/g, "")
        .replace(/^no\.?\s*/i, "")
        .trim();
      const matched = product.variants.find((v) => {
        const raw = v.variant_name.toLowerCase();
        const vNorm = raw
          .replace(/^size\s*/i, "")
          .replace(/\s*\([^)]*\)/g, "")
          .replace(/^no\.?\s*/i, "")
          .trim();
        const available =
          Boolean(v.in_stock ?? v.stock_quantity > 0) && Number(v.price ?? 0) > 0;
        return available && (vNorm === target || raw === saved.toLowerCase());
      });
      if (matched) {
        setSelectedVariant(matched);
      }
    } catch {
      // Non-fatal
    }
  }, [initialSize, product.variants]);

  const [quantity, setQuantity] = useState<number>(1);
  const [isBuyingNow, setIsBuyingNow] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successFeedback, setSuccessFeedback] = useState<string | null>(null);
  const [openAccordion, setOpenAccordion] = useState<string | null>("details");
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [showStickyMobileBar, setShowStickyMobileBar] = useState(false);

  const handleCloseSizeGuide = useCallback(() => {
    setIsSizeGuideOpen(false);
  }, []);

  const primaryActionsRef = useRef<HTMLDivElement | null>(null);
  const sizeSectionRef = useRef<HTMLDivElement | null>(null);
  const hasSyncedCartRef = useRef(false);

  const isSubmitting = isBuyingNow || isAddingToCart;

  // Hydrate cart subtotal once if visitor already has bag items so free-delivery threshold is accurate
  useEffect(() => {
    if (cartCount > 0 && !cartDetails && !hasSyncedCartRef.current) {
      hasSyncedCartRef.current = true;
      void refreshCart();
    }
  }, [cartCount, cartDetails, refreshCart]);

  // Observe main CTA visibility to show mobile sticky purchase bar cleanly only when off-screen
  useEffect(() => {
    const el = primaryActionsRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyMobileBar(!entry.isIntersecting);
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pricing & stock update dynamically with selected size/variant
  const activeBasePrice = selectedVariant?.price ?? product.base_price;
  const activeComparePrice =
    selectedVariant?.compare_at_price ?? product.compare_at_price;

  const discountPercent =
    activeComparePrice && activeComparePrice > activeBasePrice
      ? Math.round(((activeComparePrice - activeBasePrice) / activeComparePrice) * 100)
      : null;

  const hasFallbackSizedPreset = !hasVariants && fallbackSizeLabels.length > 0;
  const allVariantsOutOfStock =
    hasVariants &&
    product.variants.every(
      (v) => !(Boolean(v.in_stock ?? v.stock_quantity > 0) && Number(v.price ?? 0) > 0)
    );

  const parsedNonSizedStock = Number(product.stock_quantity ?? 0);
  const nonSizedNumericStock = Number.isFinite(parsedNonSizedStock)
    ? Math.max(0, parsedNonSizedStock)
    : 0;

  const isInStock = !hasSizing
    ? nonSizedNumericStock > 0 &&
      Number(product.base_price ?? 0) > 0 &&
      product.in_stock !== false
    : isCustomSizeSelected
    ? customSizeAvailable
    : selectedVariant
    ? Boolean(selectedVariant.in_stock ?? selectedVariant.stock_quantity > 0) &&
      Number(selectedVariant.price ?? 0) > 0
    : hasVariants && !allVariantsOutOfStock;

  const isOutOfStock = !isInStock;

  const maxAllowedQuantity = !isInStock
    ? 0
    : !hasSizing
    ? Math.min(10, nonSizedNumericStock)
    : selectedVariant
    ? Math.max(1, selectedVariant.max_order_quantity ?? 10)
    : Math.max(1, product.max_order_quantity ?? 10);

  const handleVariantSelect = (variant: ProductVariant) => {
    setIsCustomSizeSelected(false);
    setSelectedVariant(variant);
    setErrorMessage(null);
    setSuccessFeedback(null);

    const variantMax = Math.max(1, variant.max_order_quantity ?? 10);
    setQuantity((prev) => Math.min(Math.max(1, prev), variantMax));

    if (onVariantChange) {
      onVariantChange(variant);
    }
  };

  const handleCutToggle = (cut: "Short" | "Long") => {
    setSelectedCut(cut);
    setIsCustomSizeSelected(false);
    setErrorMessage(null);
    // If a size is currently selected, try to match the equivalent size in the new cut
    if (selectedVariant) {
      const currentSize = parseStyleCutVariant(
        selectedVariant.variant_name,
        selectedVariant.attributes
      ).sizeLabel;
      const matching = variantCutEntries.find(
        (e) =>
          e.cut === cut &&
          e.sizeLabel.toLowerCase() === currentSize.toLowerCase() &&
          Boolean(e.variant.in_stock ?? e.variant.stock_quantity > 0)
      );
      if (matching) {
        handleVariantSelect(matching.variant);
        return;
      }
    }
    const firstAvailableForCut = variantCutEntries.find(
      (e) =>
        e.cut === cut &&
        Boolean(e.variant.in_stock ?? e.variant.stock_quantity > 0)
    );
    if (firstAvailableForCut) {
      handleVariantSelect(firstAvailableForCut.variant);
    }
  };

  const handleIncrement = () => {
    if (!isOutOfStock && quantity < maxAllowedQuantity) {
      setQuantity((q) => q + 1);
      setErrorMessage(null);
    }
  };

  const handleDecrement = () => {
    if (quantity > 1) {
      setQuantity((q) => q - 1);
      setErrorMessage(null);
    }
  };

  const handleQuantityChange = (val: string) => {
    if (isOutOfStock || maxAllowedQuantity <= 0) {
      setQuantity(1);
      return;
    }
    const parsed = parseInt(val, 10);
    if (isNaN(parsed) || parsed < 1) {
      setQuantity(1);
    } else if (parsed > maxAllowedQuantity) {
      setQuantity(maxAllowedQuantity);
    } else {
      setQuantity(parsed);
    }
  };

  const validateBeforePurchase = (): boolean => {
    if (isCustomSizeSelected) {
      if (!customSizeMeasurement.trim()) {
        setErrorMessage(
          "Please enter your deity height or custom frame dimensions in inches."
        );
        sizeSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
      return true;
    }
    if (hasVariants && !selectedVariant) {
      setErrorMessage(t("pdp.selectSizeError"));
      sizeSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    if (isOutOfStock || maxAllowedQuantity <= 0) {
      setErrorMessage(t("pdp.outOfStockError"));
      return false;
    }
    if (quantity < 1 || quantity > maxAllowedQuantity) {
      setErrorMessage(t("pdp.stockExceededError"));
      return false;
    }
    return true;
  };

  const handleAddToCart = async () => {
    if (isSubmitting) return;
    if (!validateBeforePurchase()) return;

    setIsAddingToCart(true);
    setErrorMessage(null);
    setSuccessFeedback(null);

    const buildCartNote = () => {
      const parts: string[] = [];
      if (selectedColor?.trim()) parts.push(`Colour: ${selectedColor.trim()}`);
      if (isCustomSizeSelected) {
        parts.push(`Custom Size: ${customSizeMeasurement.trim()}`);
      } else if (!hasVariants && selectedFallbackSize) {
        parts.push(`Size: ${selectedFallbackSize}`);
      }
      return parts.length > 0 ? parts.join(" | ") : null;
    };

    try {
      const res = await addToCartAction({
        productId: product.id,
        variantId: selectedVariant?.id || null,
        quantity,
        customSizeNote: buildCartNote(),
      });

      if (res.error) {
        if (res.requiresAuth) {
          router.push(`/login?redirect=/shop/product/${product.slug}`);
          return;
        }
        setErrorMessage(res.error);
      } else {
        if (typeof res.newCartCount === "number" && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("cart:updated", { detail: { count: res.newCartCount } })
          );
        }
        router.refresh();
        setSuccessFeedback(res.message || "Added to your shopping bag.");
      }
    } catch {
      setErrorMessage("Something went wrong while adding to bag.");
    } finally {
      setIsAddingToCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (isSubmitting) return;
    if (!validateBeforePurchase()) return;

    setIsBuyingNow(true);
    setErrorMessage(null);
    setSuccessFeedback(null);

    const buildCartNote = () => {
      const parts: string[] = [];
      if (selectedColor?.trim()) parts.push(`Colour: ${selectedColor.trim()}`);
      if (isCustomSizeSelected) {
        parts.push(`Custom Size: ${customSizeMeasurement.trim()}`);
      } else if (!hasVariants && selectedFallbackSize) {
        parts.push(`Size: ${selectedFallbackSize}`);
      }
      return parts.length > 0 ? parts.join(" | ") : null;
    };

    try {
      const res = await addToCartAction({
        productId: product.id,
        variantId: selectedVariant?.id || null,
        quantity,
        customSizeNote: buildCartNote(),
      });

      if (res.error) {
        if (res.requiresAuth) {
          router.push("/login?redirect=/checkout");
          return;
        }
        setErrorMessage(res.error);
        setIsBuyingNow(false);
        return;
      }

      if (typeof res.newCartCount === "number" && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("cart:updated", { detail: { count: res.newCartCount } })
        );
      }
      router.refresh();
      router.push("/checkout");
    } catch {
      setErrorMessage("Unable to proceed to checkout. Please try again.");
      setIsBuyingNow(false);
    }
  };

  const formattedPrice = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(activeBasePrice);

  const formattedComparePrice = activeComparePrice
    ? new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(activeComparePrice)
    : null;

  // Genuine trust indicator evaluation
  const normalizedLocation = (location || "").trim().toLowerCase();
  const isNonIndiaLocation =
    normalizedLocation.length > 0 &&
    !normalizedLocation.includes("india") &&
    NON_INDIA_LOCATIONS.some((country) => normalizedLocation.includes(country));

  const variantCodFlag = selectedVariant?.attributes?.cod_available;
  const isCodAvailable =
    storeConfig.codAvailable &&
    product.cod_available !== false &&
    variantCodFlag !== false &&
    !isOutOfStock &&
    !isNonIndiaLocation;

  const isMadeInIndiaVerified = isVerifiedIndiaOrigin(product, selectedVariant);

  // Genuine specification rows (SKU is kept internal and rendered discreetly below accordions)
  const specRows: Array<{ label: string; value: string }> = [];
  if (product.brand) specRows.push({ label: "Brand", value: product.brand });
  if (product.category?.name) specRows.push({ label: "Category", value: product.category.name });
  const activeSku = selectedVariant?.sku || product.sku;
  if (product.material) specRows.push({ label: "Material / Fabric", value: product.material });
  if (product.colour) specRows.push({ label: "Colour", value: product.colour });
  if (selectedVariant?.variant_name || product.size_label) {
    specRows.push({
      label: "Size",
      value: selectedVariant?.variant_name || product.size_label || "",
    });
  }
  if (product.dimensions) specRows.push({ label: "Dimensions", value: product.dimensions });
  if (product.deity) specRows.push({ label: "Suitable For", value: product.deity });
  if (product.whats_included) specRows.push({ label: "Package Contents", value: product.whats_included });

  if (selectedVariant?.attributes) {
    const excludedKeys = new Set(["cod_available", "made_in_india", "origin", "country_of_origin"]);
    for (const [key, val] of Object.entries(selectedVariant.attributes)) {
      if (excludedKeys.has(key) || val === null || val === undefined || val === "") continue;
      specRows.push({ label: formatSpecLabel(key), value: String(val) });
    }
  }

  const filledStars = Math.round(reviewSummary.avgRating);
  const reviewCount = reviewSummary.reviewCount;

  const toggleAccordion = (key: string) => {
    setOpenAccordion((prev) => (prev === key ? null : key));
  };

  // Dynamic complimentary delivery qualification aligned strictly with storeConfig.freeShippingThreshold
  const freeThreshold = storeConfig.freeShippingThreshold;
  const cartNetSubtotal = cartDetails
    ? Math.max(0, Number(cartDetails.subtotal || 0) - Number(cartDetails.discount || 0))
    : 0;
  const currentSelectionTotal = activeBasePrice * quantity;
  const combinedTotal = cartNetSubtotal + currentSelectionTotal;
  const amountRemaining =
    typeof freeThreshold === "number" && freeThreshold > 0
      ? Math.max(0, Math.ceil(freeThreshold - combinedTotal))
      : 0;

  return (
    <>
      <div className="flex flex-col gap-5">
        {/* A. Descriptive Product H1 (type + occasion/deity + fabric/work) */}
        <div>
          <h1 className="font-serif text-2xl min-[380px]:text-[28px] sm:text-4xl font-medium text-[#2C1810] tracking-tight leading-[1.18]">
            {buildDescriptiveH1(product)}
          </h1>

          {/* B. Rating Summary (immediately below Product Name) */}
          <div className="mt-2.5 inline-flex items-center gap-2">
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((starIdx) => (
                <Star
                  key={starIdx}
                  className={`h-3.5 w-3.5 ${
                    reviewCount > 0 && starIdx <= filledStars
                      ? "fill-[#9E2A47] text-[#9E2A47]"
                      : "fill-[#EFE6D5] text-[#D7C7AE]"
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-sans text-[#261A14]">
              {reviewCount === 0
                ? t("pdp.reviewsCountZero")
                : reviewCount === 1
                ? t("pdp.reviewsCountSingle", { rating: reviewSummary.avgRating.toFixed(1) })
                : t("pdp.reviewsCountPlural", {
                    rating: reviewSummary.avgRating.toFixed(1),
                    count: reviewCount,
                  })}
            </span>
          </div>
        </div>

        {/* Active Price & Binary Stock Status */}
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 pb-4 border-b border-[#E6D8C0]">
          {isCustomSizeSelected && customSizeAvailable && activeBasePrice > 0 ? (
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#2C1810] font-sans">
              {formattedPrice}
            </span>
          ) : isOutOfStock || activeBasePrice <= 0 ? (
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#B91C1C] font-sans">
              {t("product.outOfStock")}
            </span>
          ) : (
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#2C1810] font-sans">
              {formattedPrice}
            </span>
          )}

          {!isOutOfStock && formattedComparePrice && (
            <span className="text-base sm:text-lg text-[#261A14] line-through font-sans">
              {formattedComparePrice}
            </span>
          )}

          {!isOutOfStock && discountPercent && discountPercent > 0 && (
            <span className="rounded-full bg-[#FAF2E4] border border-[#E6D8C0] text-[#9A5E25] text-[11px] font-medium px-2.5 py-0.5 font-sans">
              {t("product.savePercent", { percent: discountPercent })}
            </span>
          )}

          <div className="ml-auto flex items-center gap-2">
            {isOutOfStock ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C]">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>{t("product.outOfStock")}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t("product.inStock")}</span>
              </span>
            )}
          </div>

          <p className="w-full text-[11px] text-[#261A14] font-sans">
            {t("pdp.inclusiveTaxes")}
          </p>
        </div>

        {/* 1. Complimentary Delivery Message (hidden when disabled or missing threshold in store_settings) */}
        {typeof freeThreshold === "number" && freeThreshold > 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#E6D8C0] bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#261A14] font-sans">
            <Truck className="h-4 w-4 text-[#261A14] shrink-0 mt-0.5 stroke-[1.75]" />
            <div className="leading-relaxed">
              <span className="font-medium text-[#2C1810]">
                {t("pdp.complimentaryAbove", {
                  amount: freeThreshold.toLocaleString("en-IN"),
                })}
              </span>
              {cartNetSubtotal >= freeThreshold ? (
                <span className="text-[#261A14]"> {t("pdp.unlockedInBag")}</span>
              ) : amountRemaining === 0 ? (
                <span className="text-[#261A14]"> {t("pdp.qualifiesSelection")}</span>
              ) : (
                <span className="text-[#261A14]">
                  {" "}
                  {t("pdp.addMoreQualify", {
                    amount: amountRemaining.toLocaleString("en-IN"),
                  })}
                </span>
              )}
            </div>
          </div>
        )}

        {/* 1B. Available Colours Visual Swatch Cards (shown when 2+ colours exist) */}
        {(() => {
          const colorMap = new Map<string, { name: string; image_url: string | null }>();
          const primaryFallbackImg =
            product.images.find((i) => i.is_primary)?.image_url ||
            product.images[0]?.image_url ||
            null;

          for (const c of product.product_colors || []) {
            const name = c.name?.trim();
            if (!name) continue;
            const matchedImg =
              c.image_url ||
              product.images.find(
                (i) => i.color_name?.trim().toLowerCase() === name.toLowerCase()
              )?.image_url ||
              primaryFallbackImg;
            colorMap.set(name.toLowerCase(), { name, image_url: matchedImg });
          }

          for (const v of product.variants) {
            const name = v.color_name?.trim();
            if (!name || colorMap.has(name.toLowerCase())) continue;
            const matchedImg =
              product.images.find(
                (i) => i.color_name?.trim().toLowerCase() === name.toLowerCase()
              )?.image_url ||
              v.image_url ||
              primaryFallbackImg;
            colorMap.set(name.toLowerCase(), { name, image_url: matchedImg });
          }

          for (const img of product.images) {
            const name = img.color_name?.trim();
            if (name && !colorMap.has(name.toLowerCase())) {
              colorMap.set(name.toLowerCase(), { name, image_url: img.image_url });
            }
          }

          const colorOptions = Array.from(colorMap.values());
          if (colorOptions.length < 2) return null;

          const activeColorName =
            selectedColor?.trim() || colorOptions[0]?.name || "";

          return (
            <div className="space-y-2.5 font-sans">
              <p className="text-xs sm:text-sm text-[#2C1810]">
                <span className="font-bold">Available Colours : </span>
                <span className="text-[#2C1810]/80 font-medium">
                  {activeColorName}
                </span>
              </p>

              <div className="flex flex-wrap gap-3">
                {colorOptions.map((c) => {
                  const isActive =
                    c.name.toLowerCase() === activeColorName.toLowerCase();
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => onColorChange?.(c.name)}
                      className="group flex flex-col items-center w-16 sm:w-[72px] cursor-pointer focus:outline-none"
                    >
                      <div
                        className={`relative aspect-[4/5] w-full rounded-lg overflow-hidden bg-[#FAF4E8] transition-all ${
                          isActive
                            ? "border-2 border-[#2C1810] shadow-sm"
                            : "border border-[#D49B38]/40 opacity-85 group-hover:opacity-100 group-hover:border-[#2C1810]/60"
                        }`}
                      >
                        {c.image_url ? (
                          <img
                            src={c.image_url}
                            alt={c.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-[#2C1810]/50">
                            {c.name.slice(0, 2)}
                          </div>
                        )}
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1 right-1 h-4 w-4 rounded-full bg-[#2C1810] text-[#FAF4E8] flex items-center justify-center shadow-xs"
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-xs text-center mt-1.5 leading-tight truncate w-full ${
                          isActive
                            ? "font-bold text-[#2C1810]"
                            : "font-normal text-[#2C1810]/70"
                        }`}
                      >
                        {c.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* 2. Size Check Recommendation (shown on products with size variants or applicable Poshak offerings) */}
        {showSizeGuide && (
          <div className="rounded-xl border border-[#E6D8C0] bg-[#FAF4E8] px-3.5 py-2.5 space-y-1 font-sans">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9E2A47]">
              {t("pdp.sizeCheckHeading")}
            </p>
            <p className="text-xs text-[#261A14] leading-relaxed">
              {t("pdp.sizeCheckCopy")}
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsSizeGuideOpen(true);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2C1810] hover:text-[#3E2216] underline underline-offset-4 transition-colors cursor-pointer pt-0.5"
            >
              <span>{t("pdp.findGopalSizeCta")}</span>
            </button>
          </div>
        )}

        {/* C. Visible Size Section Callout + Style/Cut Toggle + Size Guide + Custom Size */}
        {(hasVariants || showCustomSizeOption) && (
          <div ref={sizeSectionRef} className="flex flex-col gap-3">
            {/* Short vs. Long Style / Cut Toggle for Radha Krishna & Ganesh Laxmi */}
            {hasStyleCutToggle && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D49B38]/45 bg-[#FAF4E8] px-3.5 py-2.5">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2C1810] font-sans">
                  Style / Cut
                </span>
                <div className="inline-flex rounded-lg border border-[#D49B38]/50 bg-white p-0.5">
                  {(["Short", "Long"] as const).map((cut) => (
                    <button
                      key={cut}
                      type="button"
                      onClick={() => handleCutToggle(cut)}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        selectedCut === cut
                          ? "bg-[#2C1810] text-[#FAF4E8]"
                          : "text-[#2C1810] hover:bg-[#FAF4E8]"
                      }`}
                    >
                      {cut}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2C1810] font-sans">
                {isPhotoframe ? "Select Frame Size" : "Select Size"}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {isCustomSizeSelected ? (
                  <span className="text-xs font-semibold text-[#9E2A47] font-sans">
                    Selected: Custom Size
                  </span>
                ) : selectedVariant ? (
                  <span className="text-xs font-semibold text-[#2C1810] font-sans">
                    {t("pdp.selectedPrefix", { size: selectedVariant.variant_name })}
                  </span>
                ) : selectedFallbackSize ? (
                  <span className="text-xs font-semibold text-[#2C1810] font-sans">
                    {t("pdp.selectedPrefix", { size: selectedFallbackSize })}
                  </span>
                ) : hasVariants ? (
                  <span className="text-[11px] text-[#261A14] font-sans">
                    {t("pdp.chooseSize")}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsSizeGuideOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D49B38]/50 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2C1810] hover:bg-[#FAF4E8] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47]"
                >
                  <Ruler className="h-3 w-3 text-[#9E2A47]" aria-hidden="true" />
                  <span>View Size Chart</span>
                </button>
                {showSizeGuide && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsSizeGuideOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[#9E2A47]/55 bg-[#FAF4E8] px-2.5 py-1 text-[11px] font-semibold text-[#2C1810] hover:bg-[#E6D8C0] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47]"
                  >
                    <span>Size Guide</span>
                  </button>
                )}
              </div>
            </div>

            {hasVariants ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Select size">
                {variantCutEntries
                  .filter((entry) => !hasStyleCutToggle || entry.cut === selectedCut || entry.cut === null)
                  .map(({ variant: v, sizeLabel }) => {
                    const isSelected = !isCustomSizeSelected && selectedVariant?.id === v.id;
                    const isAvailable =
                      Boolean(v.in_stock ?? v.stock_quantity > 0) &&
                      Number(v.price ?? 0) > 0;
                    const displayLabel = hasStyleCutToggle ? sizeLabel : v.variant_name;

                    return (
                      <button
                        key={v.id}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={isAvailable ? `Select ${v.variant_name}` : `${v.variant_name} out of stock`}
                        onClick={() => handleVariantSelect(v)}
                        className={`rounded-full px-4 py-2 text-xs sm:text-sm font-medium border transition-all font-sans focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E2A47] inline-flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? isAvailable
                              ? "bg-[#2C1810] text-[#FAF4E8] border-[#2C1810] shadow-sm"
                              : "bg-[#2C1810]/80 text-[#FAF4E8] border-[#2C1810] shadow-sm"
                            : isAvailable
                            ? "bg-[#FFFDF8] text-[#2C1810] border-[#D49B38]/40 hover:border-[#2C1810]"
                            : "bg-[#E6D8C0]/70 text-[#261A14] border-[#E6D8C0] opacity-55 hover:opacity-80"
                        }`}
                      >
                        <span className={!isAvailable ? "line-through" : undefined}>
                          {displayLabel}
                        </span>
                        {isAvailable && v.price !== null && v.price !== undefined && Number(v.price) > 0 ? (
                          <span
                            className={`text-[11px] font-semibold tabular-nums ${
                              isSelected ? "text-[#F8E2AA]" : "text-[#261A14]"
                            }`}
                          >
                            · ₹{Number(v.price).toLocaleString("en-IN")}
                          </span>
                        ) : (
                          <span
                            className={`text-[10px] font-medium ${
                              isSelected ? "text-[#F8E2AA]" : "text-[#9E2A47]"
                            }`}
                          >
                            · Out of Stock
                          </span>
                        )}
                      </button>
                    );
                  })}

                {showCustomSizeOption && (
                  <button
                    type="button"
                    aria-pressed={isCustomSizeSelected}
                    onClick={() => {
                      setIsCustomSizeSelected(true);
                      setSelectedVariant(customSizeAvailable ? customSizeVariant : null);
                      setErrorMessage(null);
                    }}
                    className={`rounded-full px-4 py-2 text-xs sm:text-sm font-medium border transition-all font-sans cursor-pointer inline-flex items-center gap-1.5 ${
                      isCustomSizeSelected
                        ? customSizeAvailable
                          ? "bg-[#2C1810] text-[#FAF4E8] border-[#2C1810] shadow-sm"
                          : "bg-[#2C1810]/80 text-[#FAF4E8] border-[#2C1810] shadow-sm"
                        : customSizeAvailable
                        ? "bg-[#FFFDF8] text-[#2C1810] border-[#D49B38]/40 hover:border-[#2C1810]"
                        : "bg-[#E6D8C0]/70 text-[#261A14] border-[#E6D8C0] opacity-65 hover:opacity-90"
                    }`}
                  >
                    <span className={!customSizeAvailable ? "line-through" : undefined}>
                      Custom Size
                    </span>
                    {customSizeAvailable && customSizeVariant?.price ? (
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          isCustomSizeSelected ? "text-[#F8E2AA]" : "text-[#261A14]"
                        }`}
                      >
                        · ₹{Number(customSizeVariant.price).toLocaleString("en-IN")}
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-medium ${
                          isCustomSizeSelected ? "text-[#F8E2AA]" : "text-[#9E2A47]"
                        }`}
                      >
                        · Out of Stock
                      </span>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Select size">
                {fallbackSizeLabels.length > 0 ? (
                  fallbackSizeLabels.map((sizeLabel) => {
                    const isSelected =
                      !isCustomSizeSelected && selectedFallbackSize === sizeLabel;
                    return (
                      <button
                        key={sizeLabel}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={`${sizeLabel} out of stock`}
                        onClick={() => {
                          setIsCustomSizeSelected(false);
                          setSelectedFallbackSize(sizeLabel);
                          setErrorMessage(null);
                        }}
                        className={`rounded-full px-4 py-2 text-xs sm:text-sm font-medium border transition-all font-sans cursor-pointer inline-flex items-center gap-1.5 ${
                          isSelected
                            ? "bg-[#2C1810]/80 text-[#FAF4E8] border-[#2C1810] shadow-sm"
                            : "bg-[#E6D8C0]/70 text-[#261A14] border-[#E6D8C0] opacity-55 hover:opacity-80"
                        }`}
                      >
                        <span className="line-through">{sizeLabel}</span>
                        <span
                          className={`text-[10px] font-medium ${
                            isSelected ? "text-[#F8E2AA]" : "text-[#9E2A47]"
                          }`}
                        >
                          · Out of Stock
                        </span>
                      </button>
                    );
                  })
                ) : product.size_label ? (
                  <span className="inline-flex items-center rounded-full px-4 py-2 text-xs sm:text-sm font-medium border bg-[#2C1810] border-[#2C1810] text-[#FAF4E8]">
                    {product.size_label}
                  </span>
                ) : null}
                {showCustomSizeOption && (
                  <button
                    type="button"
                    aria-pressed={isCustomSizeSelected}
                    onClick={() => {
                      setIsCustomSizeSelected(true);
                      setSelectedVariant(customSizeAvailable ? customSizeVariant : null);
                      setErrorMessage(null);
                    }}
                    className={`rounded-full px-4 py-2 text-xs sm:text-sm font-medium border transition-all font-sans cursor-pointer inline-flex items-center gap-1.5 ${
                      isCustomSizeSelected
                        ? customSizeAvailable
                          ? "bg-[#2C1810] text-[#FAF4E8] border-[#2C1810] shadow-sm"
                          : "bg-[#2C1810]/80 text-[#FAF4E8] border-[#2C1810] shadow-sm"
                        : customSizeAvailable
                        ? "bg-[#FFFDF8] text-[#2C1810] border-[#D49B38]/40 hover:border-[#2C1810]"
                        : "bg-[#E6D8C0]/70 text-[#261A14] border-[#E6D8C0] opacity-65 hover:opacity-90"
                    }`}
                  >
                    <span className={!customSizeAvailable ? "line-through" : undefined}>
                      Custom Size
                    </span>
                    {customSizeAvailable && customSizeVariant?.price ? (
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          isCustomSizeSelected ? "text-[#F8E2AA]" : "text-[#261A14]"
                        }`}
                      >
                        · ₹{Number(customSizeVariant.price).toLocaleString("en-IN")}
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-medium ${
                          isCustomSizeSelected ? "text-[#F8E2AA]" : "text-[#9E2A47]"
                        }`}
                      >
                        · Out of Stock
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Custom Size Measurement Input & WhatsApp CTA */}
            {isCustomSizeSelected && (
              <div className="rounded-xl border border-[#D49B38]/60 bg-[#FAF4E8] p-3.5 space-y-2.5">
                <label className="text-xs font-semibold text-[#2C1810] block">
                  Custom Measurements (Saved with your order)
                </label>
                <input
                  type="text"
                  value={customSizeMeasurement}
                  onChange={(e) => {
                    setCustomSizeMeasurement(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Enter deity height / frame dimensions in inches"
                  className="w-full h-10 px-3 rounded-lg border border-[#D49B38]/50 bg-white text-xs text-[#2C1810] focus:border-[#2C1810] focus:outline-hidden"
                />
                <a
                  href={`${CONTACT_CONFIG.whatsappUrl}?text=${encodeURIComponent(
                    `Namaste Kanhaiya Collection, I would like to request a custom size for "${product.name}".${
                      customSizeMeasurement.trim()
                        ? ` Measurements: ${customSizeMeasurement.trim()}`
                        : ""
                    }`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9E2A47] hover:text-[#2C1810] underline underline-offset-4 transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask for Custom Size on WhatsApp</span>
                </a>
              </div>
            )}

            {/* Subtle Customization Badge / Note */}
            {showCustomSizeOption && (
              <p className="text-[11px] font-sans text-[#261A14]/80 flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-[#D49B38] shrink-0" aria-hidden="true" />
                <span>Sizes can be customized as per your deity&apos;s exact measurements.</span>
              </p>
            )}
          </div>
        )}

        {/* D. Quantity Selector */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2C1810] font-sans">
            {t("pdp.quantity")}
          </span>
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center h-11 rounded-xl border border-[#E6D8C0] bg-white p-1 shadow-2xs">
              <button
                type="button"
                onClick={handleDecrement}
                disabled={quantity <= 1 || isOutOfStock || isSubmitting}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#2C1810] hover:bg-[#FAF4E8] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <input
                type="number"
                min={1}
                max={Math.max(1, maxAllowedQuantity)}
                value={quantity}
                onChange={(e) => handleQuantityChange(e.target.value)}
                disabled={isOutOfStock || isSubmitting}
                className="w-11 text-center text-sm font-semibold bg-transparent text-[#2C1810] focus:outline-hidden font-sans [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                aria-label="Quantity"
              />

              <button
                type="button"
                onClick={handleIncrement}
                disabled={quantity >= maxAllowedQuantity || isOutOfStock || isSubmitting}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#2C1810] hover:bg-[#FAF4E8] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* E. Buy Now Button + Retained Add to Shopping Bag */}
        <div ref={primaryActionsRef} className="flex flex-col gap-2.5 pt-1">
          <MorpankhButton
            variant="buy-now"
            onClick={handleBuyNow}
            disabled={isSubmitting || isOutOfStock}
            className="w-full h-12 rounded-xl font-medium text-sm tracking-wide shadow-sm gap-2 font-sans"
          >
            {isBuyingNow ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{t("pdp.proceedingCheckout")}</span>
              </>
            ) : isOutOfStock ? (
              <span>{t("product.outOfStock")}</span>
            ) : (
              <>
                <span>{t("pdp.buyNow")}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/morpankh:translate-x-1" />
              </>
            )}
          </MorpankhButton>

          <MorpankhButton
            variant="add-to-cart"
            onClick={handleAddToCart}
            disabled={isSubmitting || isOutOfStock}
            className="w-full h-11 rounded-xl font-medium text-sm gap-2 font-sans"
          >
            {isAddingToCart ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{t("pdp.addingToBag")}</span>
              </>
            ) : isOutOfStock ? (
              <span>{t("product.outOfStock")}</span>
            ) : (
              <>
                <ShoppingBag className="h-4 w-4 text-[#D49B38]" />
                <span>{t("pdp.addToBag")}</span>
              </>
            )}
          </MorpankhButton>

          {/* Inline Error / Success Feedback */}
          {errorMessage && (
            <div
              role="alert"
              className="mt-1 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-xs font-medium text-destructive flex items-center gap-2 animate-in fade-in"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successFeedback && (
            <div className="mt-1 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-medium text-emerald-800 flex items-center justify-between gap-2 animate-in fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{successFeedback}</span>
              </div>
              <Link
                href="/cart"
                className="font-semibold underline text-[#2C1810] hover:text-[#2C1810] transition-colors shrink-0"
              >
                {t("pdp.viewBagArrow")}
              </Link>
            </div>
          )}
        </div>

        {/* Pincode Delivery Estimator */}
        <PincodeChecker />

        {/* Icon-Driven Trust Strip Under Add to Cart */}
        <div
          aria-label="Store trust assurances"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 py-2.5 px-3 rounded-xl border border-[#E6D8C0] bg-[#FAF4E8]/70 text-[11px] font-medium text-[#2C1810] font-sans"
        >
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#9E2A47] shrink-0 stroke-[1.8]" aria-hidden="true" />
            <span>Secure payment</span>
          </div>
          <div className="flex items-center gap-1.5">
            <RefreshCw className="h-4 w-4 text-[#9E2A47] shrink-0 stroke-[1.8]" aria-hidden="true" />
            <span>Easy exchange for wrong size</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[#9E2A47] shrink-0 stroke-[1.8]" aria-hidden="true" />
            <span>Handmade with care</span>
          </div>
          <a
            href={`${CONTACT_CONFIG.whatsappUrl}?text=${encodeURIComponent(
              `Namaste, I have a question about ${product.name}${
                selectedVariant?.variant_name || selectedFallbackSize
                  ? ` (Size: ${selectedVariant?.variant_name || selectedFallbackSize})`
                  : ""
              }.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 hover:text-[#1F9E4E] transition-colors"
          >
            <MessageCircle className="h-4 w-4 text-[#25D366] shrink-0 stroke-[1.8]" aria-hidden="true" />
            <span>WhatsApp support</span>
          </a>
        </div>

        {(isCodAvailable || isMadeInIndiaVerified) && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-1 text-xs text-[#261A14] font-sans">
            {isCodAvailable && (
              <div className="inline-flex items-center gap-1.5">
                <Banknote className="h-4 w-4 text-[#261A14] stroke-[1.75]" />
                <span>{t("pdp.codAvailable")}</span>
              </div>
            )}
            {isMadeInIndiaVerified && (
              <div className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#261A14] stroke-[1.75]" />
                <span>{t("pdp.madeInIndia")}</span>
              </div>
            )}
          </div>
        )}

        {/* Three Clean Expandable Accordions: Product details, Fabric and care, Shipping and returns */}
        <div className="divide-y divide-[#E6D8C0] border-y border-[#E6D8C0] font-sans">
          {/* Accordion 1: Product details */}
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion("details")}
              aria-expanded={openAccordion === "details"}
              aria-controls="pdp-acc-details"
              className="w-full py-4 flex items-center justify-between text-left text-sm font-medium text-[#2C1810] hover:text-[#2C1810] transition-colors cursor-pointer"
            >
              <span>Product details</span>
              <ChevronDown
                className={`h-4 w-4 text-[#261A14] transition-transform duration-300 ${
                  openAccordion === "details" ? "rotate-180" : ""
                }`}
              />
            </button>
            <div
              id="pdp-acc-details"
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                openAccordion === "details"
                  ? "grid-rows-[1fr] opacity-100 pb-4"
                  : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="overflow-hidden space-y-3 text-xs sm:text-sm text-[#261A14] leading-relaxed">
                {product.description ? (
                  <p className="whitespace-pre-line">{product.description}</p>
                ) : null}

                {specRows.length > 0 ? (
                  <dl className="divide-y divide-[#E6D8C0]/70 rounded-xl border border-[#E6D8C0] bg-[#FAF4E8]/60 px-3.5 text-xs">
                    {specRows.map((row) => (
                      <div key={row.label} className="py-2 flex items-center justify-between gap-4">
                        <dt className="text-[#261A14]">{row.label}</dt>
                        <dd className="font-medium text-[#2C1810] text-right">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : !product.description ? (
                  <p className="text-xs text-[#261A14]">
                    No additional product specifications have been added.
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          {/* Accordion 2: Fabric and care */}
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion("fabric")}
              aria-expanded={openAccordion === "fabric"}
              aria-controls="pdp-acc-fabric"
              className="w-full py-4 flex items-center justify-between text-left text-sm font-medium text-[#2C1810] hover:text-[#2C1810] transition-colors cursor-pointer"
            >
              <span>Fabric and care</span>
              <ChevronDown
                className={`h-4 w-4 text-[#261A14] transition-transform duration-300 ${
                  openAccordion === "fabric" ? "rotate-180" : ""
                }`}
              />
            </button>
            <div
              id="pdp-acc-fabric"
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                openAccordion === "fabric"
                  ? "grid-rows-[1fr] opacity-100 pb-4"
                  : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="overflow-hidden space-y-2.5 text-xs sm:text-sm text-[#261A14] leading-relaxed">
                {product.material && (
                  <p>
                    <strong className="font-medium text-[#2C1810]">Fabric / Material:</strong>{" "}
                    {product.material}
                  </p>
                )}
                {product.colour && (
                  <p>
                    <strong className="font-medium text-[#2C1810]">Colourway:</strong>{" "}
                    {product.colour}
                  </p>
                )}
                <p>
                  Gentle dry clean or light soft-brush dusting is recommended to preserve delicate zari, stone, or bead handwork. Store in a clean dry pouch away from direct moisture.
                </p>
              </div>
            </div>
          </div>

          {/* Accordion 3: Shipping and returns */}
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion("delivery")}
              aria-expanded={openAccordion === "delivery"}
              aria-controls="pdp-acc-delivery"
              className="w-full py-4 flex items-center justify-between text-left text-sm font-medium text-[#2C1810] hover:text-[#2C1810] transition-colors cursor-pointer"
            >
              <span>Shipping and returns</span>
              <ChevronDown
                className={`h-4 w-4 text-[#261A14] transition-transform duration-300 ${
                  openAccordion === "delivery" ? "rotate-180" : ""
                }`}
              />
            </button>
            <div
              id="pdp-acc-delivery"
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                openAccordion === "delivery"
                  ? "grid-rows-[1fr] opacity-100 pb-4"
                  : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="overflow-hidden space-y-3 text-xs text-[#261A14] leading-relaxed">
                <p>
                  {storeConfig.freeShippingThreshold
                    ? `Standard shipping fee of ₹${storeConfig.shippingFlatFee} applies on orders below ₹${storeConfig.freeShippingThreshold}; shipping is complimentary on orders of ₹${storeConfig.freeShippingThreshold} or more.`
                    : `Standard shipping fee: ₹${storeConfig.shippingFlatFee}.`}
                </p>
                <p>
                  Wrong size? Easy size exchange is supported—check our size guide before ordering or contact us on WhatsApp ({CONTACT_CONFIG.phoneDisplay}) if your idol size is between two measurements.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <Link
                    href="/return"
                    className="font-medium text-[#9E2A47] underline underline-offset-4 hover:text-[#2C1810] transition-colors"
                  >
                    Return &amp; Exchange Policy
                  </Link>
                  <Link
                    href="/shipping"
                    className="font-medium text-[#9E2A47] underline underline-offset-4 hover:text-[#2C1810] transition-colors"
                  >
                    Shipping Policy
                  </Link>
                  <a
                    href={`mailto:${CONTACT_CONFIG.email}`}
                    className="inline-flex items-center gap-1 font-medium text-[#9E2A47] underline underline-offset-4 hover:text-[#2C1810] transition-colors"
                  >
                    <Mail className="h-3 w-3" />
                    <span>Email Support</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Internal Reference Line (SKU kept low and subtle, never prominent at top) */}
        {activeSku && (
          <p className="text-[11px] text-[#9E8B78] font-mono">
            Internal ref: {activeSku}
          </p>
        )}
      </div>

      {/* Responsive Mobile Sticky Purchase Bar (only when primary CTA leaves viewport) */}
      {showStickyMobileBar && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E6D8C0] bg-[#FFFFFF]/95 backdrop-blur-md shadow-[0_-8px_24px_rgba(59,36,22,0.08)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
          <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
            <div className="min-w-0">
              <p className="text-xs text-[#261A14] truncate font-serif">{product.name}</p>
              <div className="flex items-baseline gap-1.5 font-sans">
                <span className={`text-base font-semibold ${isOutOfStock || activeBasePrice <= 0 ? "text-[#B91C1C]" : "text-[#2C1810]"}`}>
                  {isOutOfStock || activeBasePrice <= 0 ? t("product.outOfStock") : formattedPrice}
                </span>
                {selectedVariant && (
                  <span className="text-[11px] text-[#9E2A47] truncate">
                    · {selectedVariant.variant_name}
                  </span>
                )}
              </div>
            </div>

            <MorpankhButton
              variant="buy-now"
              showFeatherEye={false}
              onClick={handleBuyNow}
              disabled={isSubmitting || isOutOfStock}
              className="shrink-0 h-10 px-5 rounded-xl text-xs font-medium tracking-wide gap-1.5 font-sans"
            >
              {isBuyingNow ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{t("pdp.processing")}</span>
                </>
              ) : isOutOfStock ? (
                <span>{t("product.outOfStock")}</span>
              ) : (
                <>
                  <span>{t("pdp.buyNow")}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/morpankh:translate-x-0.5" />
                </>
              )}
            </MorpankhButton>
          </div>
        </div>
      )}

      {/* Reusable Interactive Size Chart & Guide Modal */}
      {(showSizeGuide || hasVariants || isPhotoframe) && (
        <GopalJiSizeGuideModal
          isOpen={isSizeGuideOpen}
          onClose={handleCloseSizeGuide}
          availableVariantNames={product.variants.map((v) => v.variant_name)}
          selectedSizeName={selectedVariant?.variant_name || selectedFallbackSize || null}
          initialSection={isPhotoframe ? "chitrapatt" : undefined}
        />
      )}
    </>
  );
}
