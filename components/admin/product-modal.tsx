"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import {
  X,
  Package,
  AlertCircle,
  Loader2,
  Lock,
  Layers,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  Upload,
} from "lucide-react";

import { ImageUploader, type UploadedImageItem } from "@/components/ui/image-uploader";
import { uploadAdminImageAction } from "@/app/(admin)/admin/actions/upload";
import { optimizeImageForUpload } from "@/lib/utils/image-optimizer";
import {
  generateSlug,
  getDescendantCategoryIds,
  getCategoryDepth,
} from "@/lib/data/categories";
import { isSizedCategory } from "@/lib/sizing";
import {
  generateProductSku,
  generateProductBatchNumber,
} from "@/lib/utils/catalog-codes";
import type { Category } from "@/lib/data/homepage";
import type { ProductDetail } from "@/lib/data/products";
import {
  saveProductAction,
  type ProductSavePayload,
  type ProductImageInput,
  type ProductVariantInput,
} from "@/app/(admin)/admin/products/actions";
import {
  CHITRAPATT_PRESET_SIZES,
  GOPAL_JI_PRESET_SIZES,
  LENGHA_PATKA_PRESET_SIZES,
  isPhotoframeCategoryOrProduct,
  normalizePoshakSizeLabel,
  parseStyleCutVariant,
} from "@/lib/catalog/poshak-sizes";

type FixedPresetKey = "gopal_ji" | "lengha_patka" | "rk_gl" | "chitrapatt";

const FIXED_PRESET_TABS: {
  key: FixedPresetKey;
  label: string;
  sizes: readonly string[];
}[] = [
  {
    key: "gopal_ji",
    label: "Gopal Ji (0–10 No.)",
    sizes: [...GOPAL_JI_PRESET_SIZES, "Custom Size"],
  },
  {
    key: "lengha_patka",
    label: 'Lengha Patka (2"–15")',
    sizes: [...LENGHA_PATKA_PRESET_SIZES, "Custom Size"],
  },
  {
    key: "rk_gl",
    label: "R.K / G.L (Short / Long)",
    sizes: ["Short", "Long", "Custom Size"],
  },
  {
    key: "chitrapatt",
    label: "Photoframes",
    sizes: [...CHITRAPATT_PRESET_SIZES, "Custom Size"],
  },
];

function detectPresetKey(params: {
  categoryName?: string | null;
  categorySlug?: string | null;
  productName?: string | null;
  variants?: any[];
}): FixedPresetKey {
  if (isPhotoframeCategoryOrProduct(params)) return "chitrapatt";
  const haystack = [
    params.categoryName,
    params.categorySlug,
    params.productName,
    ...(params.variants || []).map((v) => v?.variant_name),
  ]
    .filter(Boolean)
    .join(" ");
  if (/radha\s*krishna|r\.?k\.?|ganesh\s*laxmi|g\.?l\.?/i.test(haystack)) {
    return "rk_gl";
  }
  if (/lengha|lehenga|patka|durga|hanuman|sai\s*baba/i.test(haystack)) {
    return "lengha_patka";
  }
  return "gopal_ji";
}

interface PoshakSizeDraft {
  id?: string;
  size: string;
  enabled: boolean;
  isCustom?: boolean;
  price: string;
  compareAtPrice?: string;
  stock: string;
  cut?: "Short" | "Long";
}

function buildFixedColumns(
  presetKey: FixedPresetKey,
  existingVariants: any[] = []
): PoshakSizeDraft[] {
  const tab =
    FIXED_PRESET_TABS.find((t) => t.key === presetKey) || FIXED_PRESET_TABS[0];
  const existingMap = new Map<string, any>();
  for (const v of existingVariants) {
    if (!v?.variant_name) continue;
    existingMap.set(String(v.variant_name).trim().toLowerCase(), v);
  }

  const matchedKeys = new Set<string>();
  const fixedCols: PoshakSizeDraft[] = tab.sizes.map((sz) => {
    const key = sz.trim().toLowerCase();
    const existing = existingMap.get(key);
    if (existing) matchedKeys.add(key);
    const parsed = existing
      ? parseStyleCutVariant(existing.variant_name, existing.attributes)
      : { cut: null };
    return {
      id: existing?.id,
      size: sz,
      enabled: true,
      isCustom: false,
      cut: parsed.cut || undefined,
      price:
        existing && existing.price !== null && existing.price !== undefined && Number(existing.price) > 0
          ? String(existing.price)
          : "",
      compareAtPrice:
        existing &&
        existing.compare_at_price !== null &&
        existing.compare_at_price !== undefined
          ? String(existing.compare_at_price)
          : "",
      stock:
        existing &&
        existing.stock_quantity !== null &&
        existing.stock_quantity !== undefined &&
        Number(existing.stock_quantity) > 0
          ? String(existing.stock_quantity)
          : "",
    };
  });

  // Append any extra custom variants that weren't in the preset list
  for (const v of existingVariants) {
    const label = String(v?.variant_name || "").trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (matchedKeys.has(key)) continue;
    const parsed = parseStyleCutVariant(label, v.attributes);
    fixedCols.push({
      id: v.id,
      size: label || normalizePoshakSizeLabel(label),
      enabled: v.is_active !== false,
      isCustom: true,
      cut: parsed.cut || undefined,
      price: v.price !== null && v.price !== undefined ? String(v.price) : "",
      compareAtPrice:
        v.compare_at_price !== null && v.compare_at_price !== undefined
          ? String(v.compare_at_price)
          : "",
      stock:
        v.stock_quantity !== null && v.stock_quantity !== undefined
          ? String(v.stock_quantity)
          : "",
    });
  }

  return fixedCols;
}

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: ProductDetail | null;
  categories: Category[];
  onSuccess: (savedProduct: any) => void;
  onOptimisticEdit?: (optimisticProduct: any, payload: ProductSavePayload) => Promise<void> | void;
}

export function ProductModal({
  isOpen,
  onClose,
  product,
  categories,
  onSuccess,
  onOptimisticEdit,
}: ProductModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // 1. Product Name
  const [name, setName] = useState("");

  // 2. Images (Uploaded files with previews, reordering, removal, primary selection)
  const [uploadedImages, setUploadedImages] = useState<UploadedImageItem[]>([]);
  const [productColors, setProductColors] = useState<
    Array<{ name: string; image_url: string }>
  >([]);
  const [newColorName, setNewColorName] = useState("");
  const [uploadingColorName, setUploadingColorName] = useState<string | null>(null);

  // 3. Category, 4. Subcategory & 5. Sub-subcategory (3 levels)
  const [categoryId, setCategoryId] = useState<string>("");
  const [subcategoryId, setSubcategoryId] = useState<string>("");
  const [subSubcategoryId, setSubSubcategoryId] = useState<string>("");

  // 5. SKU & 6. Batch (Automatically generated, non-manual input)
  const [sku, setSku] = useState("");
  const [batchNo, setBatchNo] = useState("");

  // 7. Product Detail (Multiline description)
  const [description, setDescription] = useState("");

  // Standard single-price/stock fields for non-sized categories
  const [singlePrice, setSinglePrice] = useState<string>("");
  const [singleStock, setSingleStock] = useState<string>("0");

  // Optional status field
  const [isActive, setIsActive] = useState<boolean>(true);

  // Sizes & Per-Size Pricing Columns (always pre-populated with fixed columns)
  const newColInputRef = useRef<HTMLInputElement | null>(null);
  const [focusNewCol, setFocusNewCol] = useState(false);
  const [activePresetKey, setActivePresetKey] = useState<FixedPresetKey>("gopal_ji");
  const [poshakSizes, setPoshakSizes] = useState<PoshakSizeDraft[]>(() =>
    buildFixedColumns("gopal_ji")
  );

  useEffect(() => {
    if (focusNewCol) {
      newColInputRef.current?.focus();
      setFocusNewCol(false);
    }
  }, [focusNewCol, poshakSizes.length]);

  const switchPresetTab = (nextKey: FixedPresetKey) => {
    setActivePresetKey(nextKey);
    const currentByKey = new Map(
      poshakSizes.map((col) => [col.size.trim().toLowerCase(), col])
    );
    const tab =
      FIXED_PRESET_TABS.find((t) => t.key === nextKey) || FIXED_PRESET_TABS[0];
    const nextCols: PoshakSizeDraft[] = tab.sizes.map((sz) => {
      const existing = currentByKey.get(sz.trim().toLowerCase());
      return (
        existing || {
          size: sz,
          enabled: true,
          isCustom: false,
          price: "",
          stock: "",
        }
      );
    });
    // Keep any user-added custom columns
    for (const col of poshakSizes) {
      if (
        col.isCustom &&
        !tab.sizes.some((s) => s.toLowerCase() === col.size.trim().toLowerCase())
      ) {
        nextCols.push(col);
      }
    }
    setPoshakSizes(nextCols);
  };

  // Eligible parent categories (Level 0: parent_id === null)
  const parentCategories = useMemo(() => {
    return categories.filter((c) => !c.parent_id);
  }, [categories]);

  // Subcategories belonging strictly to the selected parent category (Level 1)
  const availableSubcategories = useMemo(() => {
    if (!categoryId) return [];
    return categories.filter((c) => c.parent_id === categoryId);
  }, [categories, categoryId]);

  // Sub-subcategories belonging strictly to the selected subcategory (Level 2)
  const availableSubSubcategories = useMemo(() => {
    if (!subcategoryId) return [];
    return categories.filter((c) => c.parent_id === subcategoryId);
  }, [categories, subcategoryId]);

  const hasSizing = useMemo(() => {
    const selectedCatObj = categories.find((c) => c.id === categoryId);
    const selectedSubCatObj = categories.find((c) => c.id === subcategoryId);
    const selectedSubSubCatObj = categories.find((c) => c.id === subSubcategoryId);
    return isSizedCategory({
      categoryName: selectedCatObj?.name,
      categorySlug: selectedCatObj?.slug,
      subcategoryName: selectedSubCatObj?.name,
      subcategorySlug: selectedSubCatObj?.slug,
      subSubcategoryName: selectedSubSubCatObj?.name,
      subSubcategorySlug: selectedSubSubCatObj?.slug,
      productName: name,
    });
  }, [categories, categoryId, subcategoryId, subSubcategoryId, name]);

  // Populate form on open / reset for creation
  useEffect(() => {
    if (!isOpen) return;

    setErrorMessage(null);
    setSuccessToast(null);

    if (product) {
      // Edit Product Mode
      setName(product.name || "");
      setDescription(product.description || "");
      setSinglePrice(
        product.base_price !== undefined && Number(product.base_price) > 0
          ? String(product.base_price)
          : (product as any).price !== undefined && Number((product as any).price) > 0
          ? String((product as any).price)
          : ""
      );
      setSingleStock(
        product.stock_quantity !== undefined ? String(product.stock_quantity) : "0"
      );
      setIsActive(product.is_active ?? true);

      // Preserve existing SKU and Batch
      setSku(product.sku || "");
      setBatchNo((product as any).batch_no || (product as any).batch_number || "");

      // Resolve 3-level category hierarchy
      const assignedSubSub = (product as any).sub_subcategory_id;
      const assignedSub = (product as any).subcategory_id;
      const assignedRoot = product.category_id;

      if (assignedSubSub) {
        setSubSubcategoryId(assignedSubSub);
        const subSubCat = categories.find((c) => c.id === assignedSubSub);
        const subCat = categories.find((c) => c.id === (assignedSub || subSubCat?.parent_id));
        setSubcategoryId(subCat?.id || "");
        const rootCat = categories.find((c) => c.id === (assignedRoot || subCat?.parent_id));
        setCategoryId(rootCat?.id || "");
      } else if (assignedSub) {
        setSubSubcategoryId("");
        setSubcategoryId(assignedSub);
        const subCat = categories.find((c) => c.id === assignedSub);
        const rootCat = categories.find((c) => c.id === (assignedRoot || subCat?.parent_id));
        setCategoryId(rootCat?.id || "");
      } else {
        const catObj = categories.find((c) => c.id === assignedRoot);
        if (catObj) {
          const depth = getCategoryDepth(catObj.id, categories);
          if (depth === 2) {
            setSubSubcategoryId(catObj.id);
            const parentCat = categories.find((c) => c.id === catObj.parent_id);
            setSubcategoryId(parentCat?.id || "");
            const grandCat = categories.find((c) => c.id === parentCat?.parent_id);
            setCategoryId(grandCat?.id || "");
          } else if (depth === 1) {
            setSubSubcategoryId("");
            setSubcategoryId(catObj.id);
            setCategoryId(catObj.parent_id || "");
          } else {
            setSubSubcategoryId("");
            setSubcategoryId("");
            setCategoryId(catObj.id);
          }
        } else {
          setCategoryId(parentCategories[0]?.id || "");
          setSubcategoryId("");
          setSubSubcategoryId("");
        }
      }

      // Populate existing images
      const initialImgs: UploadedImageItem[] = (product.images || []).map((img, idx) => ({
        id: img.id || `img-${idx}`,
        url: img.image_url,
        storage_path: (img as any).storage_path || null,
        alt_text: img.alt_text || product.name,
        display_order: img.display_order ?? idx + 1,
        is_primary: Boolean(img.is_primary),
        color_name: (img as any).color_name || null,
      }));
      setUploadedImages(initialImgs);

      // Pre-load fixed size columns matching the product's category & merge existing variants
      const existingVariants = Array.isArray(product.variants) ? product.variants : [];
      const catObjForEdit = categories.find(
        (c) => c.id === (assignedSubSub || assignedSub || assignedRoot)
      );
      const detectedKey = detectPresetKey({
        categoryName: catObjForEdit?.name,
        categorySlug: catObjForEdit?.slug,
        productName: product.name,
        variants: existingVariants,
      });
      setActivePresetKey(detectedKey);
      setPoshakSizes(buildFixedColumns(detectedKey, existingVariants));
      const colorSeedMap = new Map<string, { name: string; image_url: string }>();
      const rawColorSources = [
        ...(Array.isArray((product as any).product_colors)
          ? (product as any).product_colors
          : []),
        ...(Array.isArray((product as any).colors)
          ? (product as any).colors
          : []),
      ];
      for (const c of rawColorSources) {
        const cname =
          typeof c === "string"
            ? c.trim()
            : String(c?.name || "").trim();
        if (cname) {
          const cover =
            typeof c === "string"
              ? ""
              : String(c?.image_url || c?.coverUrl || "");
          if (!colorSeedMap.has(cname.toLowerCase())) {
            colorSeedMap.set(cname.toLowerCase(), {
              name: cname,
              image_url: cover,
            });
          }
        }
      }
      for (const img of initialImgs) {
        const cname = String(img.color_name || "").trim();
        if (cname && !colorSeedMap.has(cname.toLowerCase())) {
          colorSeedMap.set(cname.toLowerCase(), {
            name: cname,
            image_url: img.url || "",
          });
        }
      }
      for (const v of existingVariants) {
        const cname = String((v as any)?.color_name || "").trim();
        if (cname && !colorSeedMap.has(cname.toLowerCase())) {
          colorSeedMap.set(cname.toLowerCase(), {
            name: cname,
            image_url: String((v as any)?.color_image_url || v?.image_url || ""),
          });
        }
      }
      setProductColors(Array.from(colorSeedMap.values()));
      setNewColorName("");
    } else {
      // Add Product Mode: Generate fresh unique SKU and Batch Number automatically
      setName("");
      setDescription("");
      setSinglePrice("");
      setSingleStock("0");
      setIsActive(true);
      setUploadedImages([]);
      setProductColors([]);
      setNewColorName("");

      const defaultCatId = parentCategories[0]?.id || categories[0]?.id || "";
      setCategoryId(defaultCatId);
      setSubcategoryId("");
      setSubSubcategoryId("");

      const initialCatObj = categories.find((c) => c.id === defaultCatId);
      setSku(generateProductSku(initialCatObj?.name || initialCatObj?.slug));
      setBatchNo(generateProductBatchNumber());
      const detectedKey = detectPresetKey({
        categoryName: initialCatObj?.name,
        categorySlug: initialCatObj?.slug,
      });
      setActivePresetKey(detectedKey);
      setPoshakSizes(buildFixedColumns(detectedKey));
    }
  }, [isOpen, product, categories, parentCategories]);

  // When Parent Category changes: auto-clear subcategory & sub-subcategory & update SKU prefix for new product
  const handleCategoryChange = (newCatId: string) => {
    setCategoryId(newCatId);
    setSubcategoryId("");
    setSubSubcategoryId("");
    const catObj = categories.find((c) => c.id === newCatId);
    if (!product) {
      setSku(generateProductSku(catObj?.name || catObj?.slug));
    }
  };

  const handleSubcategoryChange = (newSubId: string) => {
    setSubcategoryId(newSubId);
    setSubSubcategoryId("");
  };

  const handleImagesChange = (newImages: UploadedImageItem[]) => {
    setUploadedImages((prev) => {
      const prevColorByUrl = new Map(
        prev.map((p) => [p.url, p.color_name ?? null])
      );
      return newImages.map((img) => ({
        ...img,
        color_name:
          img.color_name !== undefined
            ? img.color_name
            : prevColorByUrl.get(img.url) ?? null,
      }));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMessage(null);

    // 1. Validate Product Name
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage("1. Product Name is required and cannot be empty.");
      return;
    }

    // 2. Validate Images
    if (uploadedImages.length === 0) {
      setErrorMessage("2. Product Images: Please upload at least one image file from your device.");
      return;
    }

    // 3. Validate Category
    if (!categoryId) {
      setErrorMessage("3. Category: Please select an eligible category.");
      return;
    }

    // 7. Validate Product Detail
    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      setErrorMessage("5. Product Detail: Please provide a description for the product.");
      return;
    }

    // 6. Validate & build Size Variants (for sized categories) OR standard single Price & Stock
    const variantsToSave: ProductVariantInput[] = [];
    let effectiveBasePrice = 0;
    let effectiveTotalStock = 0;

    if (hasSizing) {
      const enabledRows = poshakSizes.filter((row) => row.enabled);
      for (const row of enabledRows) {
        const cleanSize = row.size.trim();
        const hasPriceInput = row.price.trim() !== "";
        const hasStockInput = row.stock.trim() !== "";

        if (!cleanSize && row.isCustom && !hasPriceInput && !hasStockInput) {
          continue;
        }

        if (cleanSize.toLowerCase() === "custom size" && !hasPriceInput && !hasStockInput) {
          continue;
        }

        if (!cleanSize) {
          setErrorMessage("Please enter a size label for every custom size column.");
          return;
        }

        const rawPrice = hasPriceInput ? Number(row.price) : 0;
        if (isNaN(rawPrice) || rawPrice < 0) {
          setErrorMessage(
            `Please enter a valid non-negative price for size ${cleanSize}.`
          );
          return;
        }

        const rawStock = hasStockInput ? Number(row.stock) : 0;
        if (isNaN(rawStock) || rawStock < 0 || !Number.isInteger(rawStock)) {
          setErrorMessage(
            `Please enter a valid whole-number stock for size ${cleanSize}.`
          );
          return;
        }

        const sizePrice = rawPrice > 0 ? rawPrice : 0;
        const sizeStock = sizePrice > 0 && rawStock > 0 ? rawStock : 0;

        const parsedCut = row.cut || parseStyleCutVariant(cleanSize).cut;
        const skuSuffix = cleanSize
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        const compareAtNum =
          row.compareAtPrice && row.compareAtPrice.trim() !== ""
            ? Number(row.compareAtPrice)
            : null;
        variantsToSave.push({
          id: row.id,
          variant_name: cleanSize,
          sku: sku ? `${sku.trim()}-${skuSuffix}` : null,
          price: sizePrice,
          compare_at_price:
            compareAtNum !== null && !isNaN(compareAtNum) && compareAtNum > 0
              ? compareAtNum
              : null,
          stock_quantity: sizeStock,
          image_url: null,
          is_active: true,
          attributes: {
            size: cleanSize,
            thakur_ji_size: cleanSize,
            in_stock: sizePrice > 0 && sizeStock > 0,
            ...(parsedCut ? { cut: parsedCut } : {}),
          },
        });
      }

      const pricedVariants = variantsToSave.filter((v) => Number(v.price) > 0);
      if (pricedVariants.length === 0) {
        setErrorMessage(
          "6. Sizes & Per-Size Pricing: Please enter a valid Price (₹ > 0) for at least one size."
        );
        return;
      }

      const inStockPricedVariants = pricedVariants.filter(
        (v) => Number(v.stock_quantity) > 0
      );
      effectiveBasePrice =
        inStockPricedVariants.length > 0
          ? Math.min(...inStockPricedVariants.map((v) => Number(v.price)))
          : Math.min(...pricedVariants.map((v) => Number(v.price)));
      effectiveTotalStock = variantsToSave.reduce(
        (sum, v) => sum + Math.max(0, Number(v.stock_quantity || 0)),
        0
      );
    } else {
      const numericPrice = Number(singlePrice);
      if (!singlePrice || isNaN(numericPrice) || numericPrice <= 0) {
        setErrorMessage("6. Price: Please enter a valid positive monetary price (e.g. 499).");
        return;
      }
      const numericStock = Number(singleStock);
      if (
        singleStock === "" ||
        isNaN(numericStock) ||
        numericStock < 0 ||
        !Number.isInteger(numericStock)
      ) {
        setErrorMessage("7. Available Stock: Please enter a valid whole integer (e.g. 0, 10).");
        return;
      }
      effectiveBasePrice = numericPrice;
      effectiveTotalStock = numericStock;
    }

    // 10. Validate Most Loved curation limit & rank
    submittingRef.current = true;
    setIsSubmitting(true);

    // Normalize images, auto-derive fallback color_name from coverUrl, and guarantee one primary image
    const imagesToSave: ProductImageInput[] = uploadedImages.map((img, idx) => {
      const explicitColor = img.color_name?.trim() || "";
      const coverColor = !explicitColor
        ? productColors.find((c) => c.image_url === img.url)?.name.trim() || ""
        : "";
      return {
        id: img.id?.startsWith("img-") ? undefined : img.id,
        image_url: img.url,
        alt_text: img.alt_text || trimmedName,
        display_order: idx + 1,
        is_primary: uploadedImages.some((i) => i.is_primary) ? Boolean(img.is_primary) : idx === 0,
        color_name: explicitColor || coverColor || null,
      };
    });

    if (!imagesToSave.some((img) => img.is_primary) && imagesToSave.length > 0) {
      imagesToSave[0].is_primary = true;
    }

    const computedSlug = product?.slug || generateSlug(trimmedName);

    const payload: ProductSavePayload = {
      id: product?.id,
      category_id: categoryId || null,
      subcategory_id: subcategoryId || null,
      sub_subcategory_id: subSubcategoryId || null,
      name: trimmedName,
      slug: computedSlug,
      description: trimmedDescription,
      brand: "Kanhaiya Collection",
      sku: sku.trim(),
      batch_number: batchNo.trim(),
      base_price: effectiveBasePrice,
      compare_at_price: null,
      stock_quantity: effectiveTotalStock,
      is_active: isActive,
      is_featured_top_seller: product?.is_featured_top_seller || false,
      top_seller_display_order: null,
      meta_title: `${trimmedName} | Kanhaiya Collection`,
      meta_description: trimmedDescription.slice(0, 160),
      images: imagesToSave,
      variants: variantsToSave,
      product_colors: productColors
        .filter((c) => c.name.trim().length > 0)
        .map((c) => ({
          name: c.name.trim(),
          image_url: c.image_url.trim() || null,
        })),
    };

    // Save directly via server action so any DB/variant errors stay visible inside the modal
    try {
      // 1. Call server action for Supabase persistence first
      const serverRes = await saveProductAction(payload);
      if (serverRes.error) {
        setIsSubmitting(false);
        setErrorMessage(serverRes.error);
        return;
      }

      // 2. Synchronize local store with actual persisted record
      const rawProduct = serverRes.product || payload;
      const primaryUrl =
        (rawProduct as any).image_url ||
        imagesToSave.find((img) => img.is_primary)?.image_url ||
        imagesToSave[0]?.image_url ||
        "";

      const persistedProduct = {
        ...payload,
        ...rawProduct,
        id: (rawProduct as any).id || (serverRes as any).productId || payload.id,
        base_price: Number(
          (rawProduct as any).base_price ?? (rawProduct as any).price ?? payload.base_price
        ),
        stock_quantity: Number(
          (rawProduct as any).stock_quantity ?? (rawProduct as any).stock ?? payload.stock_quantity
        ),
        image_url: primaryUrl,
        images: (rawProduct as any).images?.length ? (rawProduct as any).images : imagesToSave,
        variants: Array.isArray((rawProduct as any).variants)
          ? (rawProduct as any).variants
          : variantsToSave,
      };

      onSuccess(persistedProduct);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to save product. Please try again.");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="relative flex flex-col w-full max-w-3xl max-h-[92vh] bg-card border border-border/80 text-card-foreground rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header (Sticky top) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/80 bg-muted/20 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-foreground">
                {product ? `Edit Product: ${product.name}` : "Add New Product"}
              </h2>
              <p className="text-xs text-muted-foreground">
                Fill in all 9 product parameters in this single unified form.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            title="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Single Form Body (Vertically Scrollable Container) */}
        <div className="overflow-y-auto p-6 space-y-6 flex-1 font-sans">
          {errorMessage && (
            <div className="p-4 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form id="add-product-unified-form" onSubmit={handleSubmit} className="space-y-6">
            {/* FIELD 1: PRODUCT NAME */}
            <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                  1. Product Name <span className="text-destructive">*</span>
                </label>
                <span className="text-[11px] text-muted-foreground">Trimmed automatically</span>
              </div>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sacred Brass Krishna Idol with Flute (8-inch)"
                className="w-full h-11 px-4 rounded-xl border border-border bg-background text-sm font-semibold text-foreground focus:border-primary focus:outline-hidden"
              />
            </div>

            {/* FIELD 2: PRODUCT IMAGES */}
            <div className="space-y-2 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                    2. Product Images <span className="text-destructive">*</span>
                  </label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Upload actual photo files from your device. First or selected image becomes the primary thumbnail.
                  </p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-muted text-foreground">
                  {uploadedImages.length} image{uploadedImages.length === 1 ? "" : "s"}
                </span>
              </div>

              <ImageUploader
                bucket="product-images"
                folderPath="products"
                multiple={true}
                maxSizeMB={5}
                images={uploadedImages}
                onChangeImages={handleImagesChange}
              />

              {/* Multi-Colour Manager & Per-Photo Colour Assignment */}
              <div className="pt-3 border-t border-border/60 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                      Product Colours (Optional)
                    </label>
                    <p className="text-[11px] text-muted-foreground">
                      Add 2+ colours to show the &quot;Available Colours&quot; visual swatch cards and per-colour gallery on the product page.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newColorName}
                    onChange={(e) => setNewColorName(e.target.value)}
                    placeholder="e.g. Yellow, Dark Blue, Maroon"
                    className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:border-primary focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = newColorName.trim();
                      if (!trimmed) return;
                      if (
                        productColors.some(
                          (c) => c.name.toLowerCase() === trimmed.toLowerCase()
                        )
                      ) {
                        return;
                      }
                      setProductColors((prev) => [
                        ...prev,
                        { name: trimmed, image_url: uploadedImages[0]?.url || "" },
                      ]);
                      setNewColorName("");
                    }}
                    className="h-9 px-3.5 rounded-lg bg-[#2C1810] text-[#FAF4E8] text-xs font-semibold hover:bg-[#3E2216] transition-colors cursor-pointer shrink-0"
                  >
                    + Add Colour
                  </button>
                </div>

                {productColors.length > 0 && (
                  <div className="grid grid-cols-1 gap-3">
                    {productColors.map((col, cIdx) => {
                      const assignedPhotos = uploadedImages.filter(
                        (img) =>
                          img.color_name?.trim().toLowerCase() ===
                          col.name.trim().toLowerCase()
                      );
                      const isUploadingThisColor = uploadingColorName === col.name;

                      return (
                        <div
                          key={col.name}
                          className="rounded-xl border border-border/70 bg-background p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-foreground min-w-[75px]">
                              {col.name}
                            </span>

                            <select
                              value={col.image_url}
                              onChange={(e) => {
                                const val = e.target.value;
                                setProductColors((prev) =>
                                  prev.map((item, idx) => {
                                    if (idx === cIdx) return { ...item, image_url: val };
                                    if (val && item.image_url === val) {
                                      return { ...item, image_url: "" };
                                    }
                                    return item;
                                  })
                                );
                                // Always tag selected cover photo to this colour so the thumbnail dropdown syncs immediately
                                if (val) {
                                  setUploadedImages((prev) =>
                                    prev.map((img) =>
                                      img.url === val
                                        ? { ...img, color_name: col.name.trim() }
                                        : img
                                    )
                                  );
                                }
                              }}
                              className="h-8 flex-1 min-w-[130px] rounded-lg border border-border bg-card px-2 text-[11px] text-foreground"
                            >
                              <option value="">-- Cover photo --</option>
                              {uploadedImages.map((img, iIdx) => (
                                <option key={`${img.url}-${iIdx}`} value={img.url}>
                                  Photo #{iIdx + 1}
                                  {img.color_name ? ` (${img.color_name})` : ""}
                                </option>
                              ))}
                            </select>

                            <label className="h-8 px-2.5 rounded-lg border border-[#D49B38]/60 bg-[#FAF4E8] hover:bg-[#F3E5CC] text-[#2C1810] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                              {isUploadingThisColor ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Upload className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {isUploadingThisColor
                                  ? "Uploading..."
                                  : `+ Upload Photos for ${col.name}`}
                              </span>
                              <input
                                type="file"
                                multiple
                                accept="image/jpeg,image/png,image/webp,image/avif"
                                disabled={Boolean(uploadingColorName)}
                                className="hidden"
                                onChange={async (e) => {
                                  const files = Array.from(e.target.files || []);
                                  e.target.value = "";
                                  if (files.length === 0) return;
                                  setUploadingColorName(col.name);
                                  setErrorMessage(null);
                                  try {
                                    const newlyAdded: UploadedImageItem[] = [];
                                    for (const file of files) {
                                      const optimized = await optimizeImageForUpload(file);
                                      const fd = new FormData();
                                      fd.append("file", optimized);
                                      fd.append("bucket", "product-images");
                                      fd.append("folderPath", "products");
                                      const upRes = await uploadAdminImageAction(fd);
                                      if (upRes?.error || !upRes?.url) {
                                        setErrorMessage(
                                          upRes?.error || `Failed to upload photo for ${col.name}.`
                                        );
                                        continue;
                                      }
                                      newlyAdded.push({
                                        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                        url: upRes.url,
                                        storage_path: upRes.storage_path || null,
                                        alt_text: name || col.name,
                                        is_primary: false,
                                        color_name: col.name,
                                      });
                                    }
                                    if (newlyAdded.length > 0) {
                                      setUploadedImages((prev) => {
                                        const next = [...prev, ...newlyAdded];
                                        if (!next.some((i) => i.is_primary) && next.length > 0) {
                                          next[0] = { ...next[0], is_primary: true };
                                        }
                                        return next;
                                      });
                                      if (!col.image_url) {
                                        setProductColors((prev) =>
                                          prev.map((item, idx) =>
                                            idx === cIdx
                                              ? { ...item, image_url: newlyAdded[0].url }
                                              : item
                                          )
                                        );
                                      }
                                    }
                                  } finally {
                                    setUploadingColorName(null);
                                  }
                                }}
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() => {
                                setProductColors((prev) =>
                                  prev.filter((_, idx) => idx !== cIdx)
                                );
                                setUploadedImages((prev) =>
                                  prev.map((img) =>
                                    img.color_name?.toLowerCase() === col.name.toLowerCase()
                                      ? { ...img, color_name: null }
                                      : img
                                  )
                                );
                              }}
                              className="h-8 px-2 rounded-lg text-[11px] text-destructive hover:bg-destructive/10 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>

                          {assignedPhotos.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {assignedPhotos.map((pImg, pIdx) => (
                                <div
                                  key={`${pImg.url}-${pIdx}`}
                                  className="relative w-12 h-12 rounded-lg overflow-hidden border border-[#D49B38]/50 bg-card shrink-0"
                                >
                                  <img
                                    src={pImg.url}
                                    alt={`${col.name} ${pIdx + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    title="Unassign from this colour"
                                    aria-label="Unassign from this colour"
                                    onClick={() =>
                                      setUploadedImages((prev) =>
                                        prev.map((img) =>
                                          img.url === pImg.url
                                            ? { ...img, color_name: null }
                                            : img
                                        )
                                      )
                                    }
                                    className="absolute top-0.5 right-0.5 h-4 w-4 rounded-full bg-black/70 text-white flex items-center justify-center text-[10px] hover:bg-black cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {productColors.length > 0 && uploadedImages.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-foreground/80">
                      Assign Uploaded Photos to a Colour:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {uploadedImages.map((img, idx) => (
                        <div
                          key={`${img.url}-${idx}`}
                          className="rounded-lg border border-border/70 bg-background p-1.5 space-y-1"
                        >
                          <img
                            src={img.url}
                            alt={`Photo ${idx + 1}`}
                            className="w-full h-14 object-cover rounded"
                          />
                          <select
                            value={img.color_name || ""}
                            onChange={(e) => {
                              const val = e.target.value.trim() || null;
                              setUploadedImages((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, color_name: val } : item
                                )
                              );
                              setProductColors((prev) =>
                                prev.map((c) => {
                                  if (
                                    c.image_url === img.url &&
                                    (!val || c.name.toLowerCase() !== val.toLowerCase())
                                  ) {
                                    return { ...c, image_url: "" };
                                  }
                                  if (
                                    val &&
                                    c.name.toLowerCase() === val.toLowerCase() &&
                                    !c.image_url
                                  ) {
                                    return { ...c, image_url: img.url };
                                  }
                                  return c;
                                })
                              );
                            }}
                            className="w-full h-7 rounded border border-border bg-card px-1.5 text-[10px] text-foreground"
                          >
                            <option value="">All Colours</option>
                            {productColors.map((col) => (
                              <option key={col.name} value={col.name}>
                                {col.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* FIELD 3: CATEGORY, FIELD 4: SUBCATEGORY & FIELD 5: SUB-SUBCATEGORY (3 Levels) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* FIELD 3: Category */}
              <div className="space-y-1.5 p-3.5 rounded-2xl border border-border/70 bg-card shadow-xs">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                  3. Category <span className="text-destructive">*</span>
                </label>
                <select
                  required
                  value={categoryId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-background text-xs font-semibold text-foreground focus:border-primary focus:outline-hidden cursor-pointer"
                >
                  <option value="" disabled>
                    -- Select Root Category --
                  </option>
                  {parentCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-muted-foreground block">
                  Top-level root category.
                </span>
              </div>

              {/* FIELD 4: Subcategory */}
              <div className="space-y-1.5 p-3.5 rounded-2xl border border-border/70 bg-card shadow-xs">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                  4. Subcategory (Optional)
                </label>
                <select
                  value={subcategoryId}
                  onChange={(e) => handleSubcategoryChange(e.target.value)}
                  disabled={!categoryId || availableSubcategories.length === 0}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-background text-xs font-semibold text-foreground focus:border-primary focus:outline-hidden cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">
                    {availableSubcategories.length === 0
                      ? "-- No Subcategories --"
                      : "-- None (Root Level) --"}
                  </option>
                  {availableSubcategories.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-muted-foreground block">
                  Level 2 subcategory.
                </span>
              </div>

              {/* FIELD 5: Sub-subcategory */}
              <div className="space-y-1.5 p-3.5 rounded-2xl border border-border/70 bg-card shadow-xs">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                  5. Sub-Subcategory (Optional)
                </label>
                <select
                  value={subSubcategoryId}
                  onChange={(e) => setSubSubcategoryId(e.target.value)}
                  disabled={!subcategoryId || availableSubSubcategories.length === 0}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-background text-xs font-semibold text-foreground focus:border-primary focus:outline-hidden cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">
                    {!subcategoryId
                      ? "-- Select Subcategory First --"
                      : availableSubSubcategories.length === 0
                      ? "-- No Sub-Subcategories --"
                      : "-- None (Subcategory Level) --"}
                  </option>
                  {availableSubSubcategories.map((ssc) => (
                    <option key={ssc.id} value={ssc.id}>
                      {ssc.name}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-muted-foreground block">
                  Level 3 sub-subcategory.
                </span>
              </div>
            </div>

            {/* FIELD 5: PRODUCT DETAIL */}
            <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                  5. Product Detail &amp; Description <span className="text-destructive">*</span>
                </label>
                <span className="text-[11px] text-muted-foreground">Preserves formatting &amp; line breaks</span>
              </div>
              <textarea
                required
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter rich product details, material specifications, sacred artisan origin, dimensions, care instructions..."
                className="w-full p-4 rounded-xl border border-border bg-background text-xs font-sans leading-relaxed text-foreground focus:border-primary focus:outline-hidden resize-y"
              />
            </div>

            {/* FIELD 6: Size-Wise Pricing Table (only for sized categories) OR Standard Price & Stock */}
            {hasSizing ? (
              <div className="p-4 rounded-2xl border border-[#D49B38]/40 bg-[#FAF4E8] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#2C1810]" />
                    <span className="text-xs font-bold text-[#2C1810] uppercase tracking-wider">
                      6. SIZES &amp; PER-SIZE PRICING
                    </span>
                  </div>
                  <p className="text-[11px] text-[#2C1810]/75 mt-0.5">
                    Fill in ₹ Price and Stock for available sizes. Any size left blank or set to 0 stock is automatically marked Out of Stock.
                  </p>
                </div>
              </div>

              {/* Preset Switcher Tabs */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#2C1810]/70 block">
                  Size Chart Preset
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {FIXED_PRESET_TABS.map((tab) => {
                    const isActiveTab = activePresetKey === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => switchPresetTab(tab.key)}
                        className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                          isActiveTab
                            ? "bg-[#2C1810] text-[#FAF4E8] border-[#2C1810]"
                            : "bg-white text-[#2C1810] border-[#D49B38]/50 hover:bg-[#F3E7D0]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Horizontal Column-Based Pricing Table */}
              <div className="overflow-x-auto rounded-xl border border-[#D49B38]/40 bg-white shadow-2xs">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D49B38]/30 bg-[#FAF4E8]">
                      <th className="sticky left-0 z-10 min-w-[96px] bg-[#FAF4E8] px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#2C1810] border-r border-[#D49B38]/30">
                        SIZE
                      </th>
                      {poshakSizes.map((col, colIdx) => (
                        <th
                          key={col.id || `col-head-${colIdx}`}
                          className="min-w-[120px] px-2.5 py-2 border-r border-[#D49B38]/25 align-middle"
                        >
                          {col.isCustom ? (
                            <div className="flex items-center gap-1">
                              <input
                                ref={colIdx === poshakSizes.length - 1 ? newColInputRef : undefined}
                                type="text"
                                value={col.size}
                                onChange={(e) => {
                                  const nextLabel = e.target.value;
                                  setPoshakSizes((prev) =>
                                    prev.map((item, i) =>
                                      i === colIdx ? { ...item, size: nextLabel } : item
                                    )
                                  );
                                }}
                                placeholder="Custom..."
                                aria-label={`Size label for column ${colIdx + 1}`}
                                className="w-full h-8 px-2 rounded-md border border-[#D49B38]/40 bg-white text-xs font-bold text-[#2C1810] focus:border-[#2C1810] focus:outline-hidden"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setPoshakSizes((prev) =>
                                    prev.filter((_, i) => i !== colIdx)
                                  )
                                }
                                aria-label={`Remove ${col.size || "size"} column`}
                                title="Remove custom column"
                                className="h-7 w-7 shrink-0 rounded-md text-[#2C1810]/60 hover:bg-red-50 hover:text-red-700 flex items-center justify-center font-bold cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <span className="inline-block whitespace-nowrap text-xs font-bold text-[#2C1810]">
                              {col.size}
                            </span>
                          )}
                        </th>
                      ))}
                      <th className="min-w-[136px] px-3 py-2 align-middle">
                        <button
                          type="button"
                          onClick={() => {
                            setPoshakSizes((prev) => [
                              ...prev,
                              {
                                size: "",
                                enabled: true,
                                isCustom: true,
                                price: "",
                                stock: "",
                              },
                            ]);
                            setFocusNewCol(true);
                          }}
                          className="w-full h-8 px-3 rounded-lg border border-[#D49B38]/60 bg-white text-[#2C1810] text-[11px] font-semibold hover:bg-[#FAF4E8] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          + Custom Column
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-[#D49B38]/25">
                      <td className="sticky left-0 z-10 bg-white px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#2C1810] border-r border-[#D49B38]/30">
                        Price (₹)
                      </td>
                      {poshakSizes.map((col, colIdx) => (
                        <td
                          key={col.id || `col-price-${colIdx}`}
                          className="px-2.5 py-2 border-r border-[#D49B38]/25"
                        >
                          <div className="relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#2C1810]/60">
                              ₹
                            </span>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              value={col.price}
                              onChange={(e) => {
                                const nextPrice = e.target.value;
                                setPoshakSizes((prev) =>
                                  prev.map((item, i) =>
                                    i === colIdx ? { ...item, price: nextPrice } : item
                                  )
                                );
                              }}
                              placeholder="—"
                              aria-label={`Price for ${col.size || `column ${colIdx + 1}`}`}
                              className="w-full h-8 pl-5 pr-2 rounded-md border border-[#D49B38]/40 bg-white text-xs font-mono font-bold text-[#2C1810] focus:border-[#2C1810] focus:outline-hidden"
                            />
                          </div>
                        </td>
                      ))}
                      <td className="px-3 py-2 text-[11px] text-[#2C1810]/55">
                        Blank = Out of Stock
                      </td>
                    </tr>
                    <tr>
                      <td className="sticky left-0 z-10 bg-white px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#2C1810] border-r border-[#D49B38]/30">
                        Stock
                      </td>
                      {poshakSizes.map((col, colIdx) => (
                        <td
                          key={col.id || `col-stock-${colIdx}`}
                          className="px-2.5 py-2 border-r border-[#D49B38]/25"
                        >
                          <input
                            type="number"
                            step="1"
                            min="0"
                            value={col.stock}
                            onChange={(e) => {
                              const nextStock = e.target.value;
                              setPoshakSizes((prev) =>
                                prev.map((item, i) =>
                                  i === colIdx ? { ...item, stock: nextStock } : item
                                )
                              );
                            }}
                            placeholder="0"
                            aria-label={`Stock for ${col.size || `column ${colIdx + 1}`}`}
                            className="w-full h-8 px-2 rounded-md border border-[#D49B38]/40 bg-white text-xs font-mono text-[#2C1810] focus:border-[#2C1810] focus:outline-hidden"
                          />
                        </td>
                      ))}
                      <td className="px-3 py-2 text-[11px] text-[#2C1810]/55">
                        0 / Blank = Out of Stock
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
                  <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                    6. Price (INR ₹) <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                      ₹
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={singlePrice}
                      onChange={(e) => setSinglePrice(e.target.value)}
                      placeholder="499"
                      className="w-full h-11 pl-8 pr-4 rounded-xl border border-border bg-background text-sm font-mono font-bold text-foreground focus:border-primary focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
                  <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                    7. Available Stock <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    required
                    value={singleStock}
                    onChange={(e) => setSingleStock(e.target.value)}
                    placeholder="10"
                    className="w-full h-11 px-4 rounded-xl border border-border bg-background text-sm font-mono font-bold text-foreground focus:border-primary focus:outline-hidden"
                  />
                </div>
              </div>
            )}

            {/* Visibility Switch */}
            <div className="p-4 rounded-2xl border border-border/70 bg-muted/20 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-foreground block">
                  Storefront Publication Status
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Active products appear immediately on public storefront catalog.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-muted peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
          </form>
        </div>

        {/* Action Placement (Accessible & Sticky at the bottom) */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border/80 bg-muted/20 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            form="add-product-unified-form"
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold shadow-md flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Saving Product...</span>
              </>
            ) : (
              <span>{product ? "Update Product" : "Save Product"}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
