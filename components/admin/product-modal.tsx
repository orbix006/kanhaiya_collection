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
} from "lucide-react";

import { ImageUploader, type UploadedImageItem } from "@/components/ui/image-uploader";
import {
  generateSlug,
  getDescendantCategoryIds,
  getCategoryDepth,
} from "@/lib/data/categories";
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
  DEITY_SIZE_PRESETS,
  THAKUR_JI_POSHAK_SIZES,
  isPhotoframeCategoryOrProduct,
  isPoshakCategoryOrProduct,
  normalizePoshakSizeLabel,
  parseStyleCutVariant,
  type DeitySizePresetConfig,
} from "@/lib/catalog/poshak-sizes";

interface PoshakSizeDraft {
  id?: string;
  size: string;
  enabled: boolean;
  price: string;
  compareAtPrice?: string;
  stock: string;
  cut?: "Short" | "Long";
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

  // 3. Category, 4. Subcategory & 5. Sub-subcategory (3 levels)
  const [categoryId, setCategoryId] = useState<string>("");
  const [subcategoryId, setSubcategoryId] = useState<string>("");
  const [subSubcategoryId, setSubSubcategoryId] = useState<string>("");

  // 5. SKU & 6. Batch (Automatically generated, non-manual input)
  const [sku, setSku] = useState("");
  const [batchNo, setBatchNo] = useState("");

  // 7. Product Detail (Multiline description)
  const [description, setDescription] = useState("");

  // 8. Price
  const [price, setPrice] = useState<string>("");

  // 9. Stock
  const [stock, setStock] = useState<string>("0");

  // Optional status field
  const [isActive, setIsActive] = useState<boolean>(true);

  // Sizes & Per-Size Pricing Variants (available for all products)
  const [customVariantInput, setCustomVariantInput] = useState<string>("");
  const [customVariantPrice, setCustomVariantPrice] = useState<string>("");
  const [customVariantStock, setCustomVariantStock] = useState<string>("10");
  const [poshakSizes, setPoshakSizes] = useState<PoshakSizeDraft[]>(() =>
    THAKUR_JI_POSHAK_SIZES.map((size) => ({
      size,
      enabled: false,
      price: "",
      stock: "10",
    }))
  );

  const applySizePreset = (preset: DeitySizePresetConfig) => {
    const base = Number(price) > 0 ? Number(price) : 499;
    setPoshakSizes((prev) => {
      const existingByKey = new Map(
        prev.map((item) => [item.size.toLowerCase(), item])
      );
      const next: PoshakSizeDraft[] = [...prev];

      preset.sizes.forEach((sz, idx) => {
        const key = sz.toLowerCase();
        const existing = existingByKey.get(key);
        if (existing) {
          const i = next.findIndex((x) => x.size.toLowerCase() === key);
          if (i >= 0) {
            next[i] = {
              ...existing,
              enabled: true,
              cut: preset.cut || existing.cut,
              price: existing.price || String(Math.round(base + idx * 50)),
              stock: existing.stock || stock || "10",
            };
          }
        } else {
          next.push({
            size: sz,
            enabled: true,
            cut: preset.cut,
            price: String(Math.round(base + idx * 50)),
            stock: stock || "10",
          });
        }
      });

      return next;
    });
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

  // Populate form on open / reset for creation
  useEffect(() => {
    if (!isOpen) return;

    setErrorMessage(null);
    setSuccessToast(null);

    if (product) {
      // Edit Product Mode
      setName(product.name || "");
      setDescription(product.description || "");
      setPrice(
        product.base_price !== undefined
          ? String(product.base_price)
          : (product as any).price !== undefined
          ? String((product as any).price)
          : ""
      );
      setStock(product.stock_quantity !== undefined ? String(product.stock_quantity) : "0");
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
      }));
      setUploadedImages(initialImgs);

      // Populate existing size variants if present (supports Gopal Ji, Lengha Patka, R.K/G.L Short & Long, Photoframes, and legacy 0-6 No.)
      const existingVariants = Array.isArray(product.variants) ? product.variants : [];
      const catObjForEdit = categories.find(
        (c) => c.id === (assignedSubSub || assignedSub || assignedRoot)
      );
      const isPoshakOrFrameEdit =
        isPoshakCategoryOrProduct({
          categoryName: catObjForEdit?.name,
          categorySlug: catObjForEdit?.slug,
          productName: product.name,
          variants: existingVariants,
        }) ||
        isPhotoframeCategoryOrProduct({
          categoryName: catObjForEdit?.name,
          categorySlug: catObjForEdit?.slug,
          productName: product.name,
        });

      setCustomVariantInput("");
      setCustomVariantPrice("");
      setCustomVariantStock("10");

      if (existingVariants.length > 0) {
        setPoshakSizes(
          existingVariants.map((v: any) => {
            const parsed = parseStyleCutVariant(v.variant_name, v.attributes);
            return {
              id: v.id,
              size: v.variant_name || normalizePoshakSizeLabel(v.variant_name),
              enabled: v.is_active !== false,
              cut: parsed.cut || undefined,
              price:
                v.price !== null && v.price !== undefined ? String(v.price) : "",
              compareAtPrice:
                v.compare_at_price !== null && v.compare_at_price !== undefined
                  ? String(v.compare_at_price)
                  : "",
              stock:
                v.stock_quantity !== null && v.stock_quantity !== undefined
                  ? String(v.stock_quantity)
                  : "10",
            };
          })
        );
      } else {
        setPoshakSizes(
          THAKUR_JI_POSHAK_SIZES.map((sz) => ({
            size: sz,
            enabled: false,
            price: "",
            stock: "10",
          }))
        );
      }
    } else {
      // Add Product Mode: Generate fresh unique SKU and Batch Number automatically
      setName("");
      setDescription("");
      setPrice("");
      setStock("0");
      setIsActive(true);
      setUploadedImages([]);

      const defaultCatId = parentCategories[0]?.id || categories[0]?.id || "";
      setCategoryId(defaultCatId);
      setSubcategoryId("");
      setSubSubcategoryId("");

      const initialCatObj = categories.find((c) => c.id === defaultCatId);
      setSku(generateProductSku(initialCatObj?.name || initialCatObj?.slug));
      setBatchNo(generateProductBatchNumber());
      setCustomVariantInput("");
      setCustomVariantPrice("");
      setCustomVariantStock("10");
      setPoshakSizes(
        THAKUR_JI_POSHAK_SIZES.map((sz) => ({
          size: sz,
          enabled: false,
          price: "",
          stock: "10",
        }))
      );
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
    setUploadedImages(newImages);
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
      setErrorMessage("7. Product Detail: Please provide a description for the product.");
      return;
    }

    // 8. Validate Price
    const numericPrice = Number(price);
    if (!price || isNaN(numericPrice) || numericPrice <= 0) {
      setErrorMessage("8. Price: Please enter a valid positive monetary price (e.g. 1999.00).");
      return;
    }

    // 9. Validate Stock
    const numericStock = Number(stock);
    if (stock === "" || isNaN(numericStock) || numericStock < 0 || !Number.isInteger(numericStock)) {
      setErrorMessage("9. Stock: Please enter a valid non-negative whole integer (e.g. 0, 10, 50).");
      return;
    }

    // 9.5 Validate Size Variants (whenever any size row is enabled)
    const variantsToSave: ProductVariantInput[] = [];
    const enabledRows = poshakSizes.filter((row) => row.enabled);
    for (const row of enabledRows) {
      const cleanSize = row.size.trim();
      if (!cleanSize) {
        setErrorMessage("Please enter a size label for every enabled size row.");
        return;
      }
      const sizePrice = row.price.trim() === "" ? numericPrice : Number(row.price);
      if (isNaN(sizePrice) || sizePrice <= 0) {
        setErrorMessage(
          `Please enter a valid positive price for size ${cleanSize}.`
        );
        return;
      }
      const sizeStock = row.stock.trim() === "" ? numericStock : Number(row.stock);
      if (isNaN(sizeStock) || sizeStock < 0 || !Number.isInteger(sizeStock)) {
        setErrorMessage(
          `Please enter a valid whole-number stock for size ${cleanSize}.`
        );
        return;
      }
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
          ...(parsedCut ? { cut: parsedCut } : {}),
        },
      });
    }

    const effectiveBasePrice =
      variantsToSave.length > 0
        ? Math.min(...variantsToSave.map((v) => Number(v.price)))
        : numericPrice;
    const effectiveTotalStock =
      variantsToSave.length > 0
        ? variantsToSave.reduce((sum, v) => sum + Number(v.stock_quantity || 0), 0)
        : numericStock;

    // 10. Validate Most Loved curation limit & rank
    submittingRef.current = true;
    setIsSubmitting(true);

    // Normalize images and guarantee exactly one primary image
    const imagesToSave: ProductImageInput[] = uploadedImages.map((img, idx) => ({
      id: img.id?.startsWith("img-") ? undefined : img.id,
      image_url: img.url,
      alt_text: img.alt_text || trimmedName,
      display_order: idx + 1,
      is_primary: uploadedImages.some((i) => i.is_primary) ? Boolean(img.is_primary) : idx === 0,
    }));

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
    };

    const primaryPreviewUrl =
      imagesToSave.find((img) => img.is_primary)?.image_url ||
      imagesToSave[0]?.image_url ||
      "";

    // Instant optimistic edit mode: update table row immediately (<5ms) and sync Supabase in background with rollback
    if (product?.id && onOptimisticEdit) {
      const optimisticProduct = {
        ...product,
        ...payload,
        id: product.id,
        image_url: primaryPreviewUrl,
        images: imagesToSave,
      };
      submittingRef.current = false;
      setIsSubmitting(false);
      onClose();
      void onOptimisticEdit(optimisticProduct, payload);
      return;
    }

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

            {/* FIELD 5: SKU & FIELD 6: BATCH */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* FIELD 5: SKU (Auto-generated) */}
              <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-muted/20">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <Lock className="h-3 w-3 text-primary" />
                    <span>5. SKU (Auto-Generated)</span>
                  </label>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground font-mono">
                    Locked
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={sku}
                  placeholder="SKU-000001"
                  className="w-full h-11 px-4 rounded-xl border border-border/80 bg-muted/40 font-mono text-xs font-bold text-foreground/80 cursor-not-allowed"
                />
                <span className="text-[10px] text-muted-foreground block">
                  Unique identifier generated server-side. Not manually editable.
                </span>
              </div>

              {/* FIELD 6: Batch (Auto-generated) */}
              <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-muted/20">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <Lock className="h-3 w-3 text-primary" />
                    <span>6. Batch Identifier (Auto-Generated)</span>
                  </label>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground font-mono">
                    Locked
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={batchNo}
                  placeholder="B20271121-0001"
                  className="w-full h-11 px-4 rounded-xl border border-border/80 bg-muted/40 font-mono text-xs font-bold text-foreground/80 cursor-not-allowed"
                />
                <span className="text-[10px] text-muted-foreground block">
                  Inventory batch sequence generated using date-stamped algorithm.
                </span>
              </div>
            </div>

            {/* FIELD 7: PRODUCT DETAIL */}
            <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                  7. Product Detail &amp; Description <span className="text-destructive">*</span>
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

            {/* FIELD 8: PRICE & FIELD 9: STOCK */}
            {(() => {
              const activeRows = poshakSizes.filter((r) => r.enabled);
              const activePrices = activeRows
                .map((r) => Number(r.price || price || 0))
                .filter((p) => Number.isFinite(p) && p > 0);
              const minActivePrice = activePrices.length > 0 ? Math.min(...activePrices) : null;
              const sumActiveStock = activeRows.reduce(
                (sum, r) => sum + Math.max(0, Math.floor(Number(r.stock || 0) || 0)),
                0
              );

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* FIELD 8: Price */}
                  <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                        8. Price (INR ₹) <span className="text-destructive">*</span>
                      </label>
                      {minActivePrice !== null && (
                        <span className="text-[11px] font-bold text-primary">
                          Starting from ₹{minActivePrice.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={minActivePrice !== null ? String(minActivePrice) : price}
                        onChange={(e) => setPrice(e.target.value)}
                        readOnly={minActivePrice !== null}
                        placeholder="2499.00"
                        className={`w-full h-11 pl-8 pr-4 rounded-xl border border-border text-sm font-mono font-bold text-foreground focus:border-primary focus:outline-hidden ${
                          minActivePrice !== null ? "bg-muted/40" : "bg-background"
                        }`}
                      />
                    </div>
                    <span className="text-[10px] text-muted-foreground block">
                      {minActivePrice !== null
                        ? "Auto-synced to the lowest active size price below."
                        : "Valid positive monetary value with up to 2 decimal places."}
                    </span>
                  </div>

                  {/* FIELD 9: Stock */}
                  <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
                    <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                      9. Available Stock <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      required
                      value={activeRows.length > 0 ? String(sumActiveStock) : stock}
                      onChange={(e) => setStock(e.target.value)}
                      readOnly={activeRows.length > 0}
                      placeholder="25"
                      className={`w-full h-11 px-4 rounded-xl border border-border text-sm font-mono font-bold text-foreground focus:border-primary focus:outline-hidden ${
                        activeRows.length > 0 ? "bg-muted/40" : "bg-background"
                      }`}
                    />
                    <span className="text-[10px] text-muted-foreground block">
                      {activeRows.length > 0
                        ? `Auto-synced sum across ${activeRows.length} active size rows.`
                        : "Non-negative whole integer initialized through inventory system."}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Sizes & Per-Size Pricing (Open for All Products) */}
            <div className="p-4 rounded-2xl border border-amber-300/60 bg-amber-50/40 dark:bg-amber-950/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                      SIZES &amp; PER-SIZE PRICING
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Add sizes or dimensions (e.g. 3 ft, 4 ft, Small, Large, 0–10 No.) with individual ₹ pricing &amp; stock for any product.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {/* Prominent + Add Custom Size Row Builder at Top */}
                <div className="rounded-xl border border-primary/25 bg-background p-3 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary block">
                    + Add Custom Size (For Any Product)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={customVariantInput}
                      onChange={(e) => setCustomVariantInput(e.target.value)}
                      placeholder='Size label (e.g. 3 ft, 4 ft, Small, Set of 2)...'
                      className="flex-1 min-w-[160px] h-9 px-3 rounded-lg border border-border bg-background text-xs font-medium"
                    />
                    <div className="relative w-28">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground">
                        ₹
                      </span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={customVariantPrice}
                        onChange={(e) => setCustomVariantPrice(e.target.value)}
                        placeholder={price || "Price"}
                        aria-label="Custom size price"
                        className="w-full h-9 pl-6 pr-2 rounded-lg border border-border bg-background text-xs font-mono font-bold"
                      />
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={customVariantStock}
                      onChange={(e) => setCustomVariantStock(e.target.value)}
                      placeholder="Stock"
                      aria-label="Custom size stock"
                      className="w-20 h-9 px-2.5 rounded-lg border border-border bg-background text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = customVariantInput.trim();
                        if (!trimmed) return;
                        const rowPrice =
                          customVariantPrice.trim() || (price && Number(price) > 0 ? price : "499");
                        const rowStock = customVariantStock.trim() || stock || "10";
                        const existsIdx = poshakSizes.findIndex(
                          (item) => item.size.toLowerCase() === trimmed.toLowerCase()
                        );
                        if (existsIdx >= 0) {
                          setPoshakSizes((prev) =>
                            prev.map((item, idx) =>
                              idx === existsIdx
                                ? { ...item, enabled: true, price: rowPrice, stock: rowStock }
                                : item
                            )
                          );
                        } else {
                          const parsed = parseStyleCutVariant(trimmed);
                          setPoshakSizes((prev) => [
                            ...prev,
                            {
                              size: trimmed,
                              enabled: true,
                              cut: parsed.cut || undefined,
                              price: rowPrice,
                              stock: rowStock,
                            },
                          ]);
                        }
                        setCustomVariantInput("");
                        setCustomVariantPrice("");
                      }}
                      className="h-9 px-3.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      + Add Custom Size
                    </button>
                  </div>
                </div>

                {/* One-Click Deity & Photoframe Presets */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                    One-Click Deity &amp; Frame Presets
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DEITY_SIZE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applySizePreset(preset)}
                        title={preset.description}
                        className="px-2.5 py-1.5 rounded-lg border border-primary/30 bg-background text-[11px] font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                      >
                        + {preset.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Toggle Size Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {poshakSizes.map((row, idx) => (
                    <button
                      key={`${row.size}-${idx}`}
                      type="button"
                      onClick={() =>
                        setPoshakSizes((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  enabled: !item.enabled,
                                  price:
                                    !item.enabled && !item.price && price
                                      ? String(
                                          Math.max(
                                            1,
                                            Math.round(Number(price) + idx * 50)
                                          )
                                        )
                                      : item.price,
                                }
                              : item
                          )
                        )
                      }
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        row.enabled
                          ? "bg-primary text-primary-foreground border-primary shadow-xs"
                          : "bg-background text-muted-foreground border-border hover:border-primary/50"
                      }`}
                    >
                      {row.size}
                    </button>
                  ))}
                </div>

                  {poshakSizes.some((r) => r.enabled) && (() => {
                    const enabledPrices = poshakSizes
                      .filter((r) => r.enabled)
                      .map((r) => Number(r.price || price || 0))
                      .filter((p) => Number.isFinite(p) && p > 0);
                    const startingPrice = enabledPrices.length > 0 ? Math.min(...enabledPrices) : null;

                    return (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Per-Size Price, Optional MRP &amp; Stock
                          </span>
                          {startingPrice !== null && (
                            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold tabular-nums">
                              Starting from ₹{startingPrice.toLocaleString("en-IN")}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              const fallbackPrice =
                                price && Number(price) > 0 ? String(Number(price)) : "499";
                              setPoshakSizes((prev) =>
                                prev.map((item) =>
                                  item.enabled
                                    ? {
                                        ...item,
                                        price: item.price.trim() ? item.price : fallbackPrice,
                                        stock: item.stock.trim() ? item.stock : stock || "10",
                                      }
                                    : item
                                )
                              );
                            }}
                            className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                          >
                            Fill empty prices with base price
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const fallbackPrice =
                                price && Number(price) > 0 ? String(Number(price)) : "499";
                              setPoshakSizes((prev) =>
                                prev.map((item) =>
                                  item.enabled
                                    ? {
                                        ...item,
                                        price: fallbackPrice,
                                        stock: item.stock || stock || "10",
                                      }
                                    : item
                                )
                              );
                            }}
                            className="text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                          >
                            Overwrite all
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {poshakSizes.map((row, rowIndex) => {
                          if (!row.enabled) return null;
                          return (
                            <div
                              key={row.id || `size-row-${rowIndex}`}
                              className="flex items-center gap-1.5 p-2.5 rounded-xl border border-border bg-background"
                            >
                              <input
                                type="text"
                                value={row.size}
                                onChange={(e) => {
                                  const nextLabel = e.target.value;
                                  setPoshakSizes((prev) =>
                                    prev.map((item, i) =>
                                      i === rowIndex ? { ...item, size: nextLabel } : item
                                    )
                                  );
                                }}
                                aria-label={`Size label for ${row.size}`}
                                className="w-24 shrink-0 h-9 px-2 rounded-lg border border-border bg-background text-xs font-bold text-foreground focus:border-primary focus:outline-hidden"
                              />
                              <div className="relative flex-1 min-w-[68px]">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground">
                                  ₹
                                </span>
                                <input
                                  type="number"
                                  step="1"
                                  min="1"
                                  placeholder={price || "499"}
                                  value={row.price}
                                  onChange={(e) => {
                                    const nextPrice = e.target.value;
                                    setPoshakSizes((prev) =>
                                      prev.map((item, i) =>
                                        i === rowIndex
                                          ? { ...item, price: nextPrice }
                                          : item
                                      )
                                    );
                                  }}
                                  aria-label={`Price for ${row.size}`}
                                  className="w-full h-9 pl-5 pr-1.5 rounded-lg border border-border bg-background text-xs font-mono font-bold text-foreground focus:border-primary focus:outline-hidden"
                                />
                              </div>
                              <input
                                type="number"
                                step="1"
                                min="1"
                                placeholder="MRP"
                                value={row.compareAtPrice || ""}
                                onChange={(e) => {
                                  const nextCompare = e.target.value;
                                  setPoshakSizes((prev) =>
                                    prev.map((item, i) =>
                                      i === rowIndex
                                        ? { ...item, compareAtPrice: nextCompare }
                                        : item
                                    )
                                  );
                                }}
                                aria-label={`MRP for ${row.size}`}
                                title="Optional MRP (compare at price)"
                                className="w-16 h-9 px-2 rounded-lg border border-border bg-background text-xs font-mono text-muted-foreground focus:border-primary focus:outline-hidden"
                              />
                              <input
                                type="number"
                                step="1"
                                min="0"
                                placeholder="Stock"
                                value={row.stock}
                                onChange={(e) => {
                                  const nextStock = e.target.value;
                                  setPoshakSizes((prev) =>
                                    prev.map((item, i) =>
                                      i === rowIndex
                                        ? { ...item, stock: nextStock }
                                        : item
                                    )
                                  );
                                }}
                                aria-label={`Stock for ${row.size}`}
                                className="w-16 h-9 px-2 rounded-lg border border-border bg-background text-xs font-mono text-foreground focus:border-primary focus:outline-hidden"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setPoshakSizes((prev) =>
                                    prev.map((item, i) =>
                                      i === rowIndex
                                        ? { ...item, enabled: false }
                                        : item
                                    )
                                  )
                                }
                                aria-label={`Disable ${row.size}`}
                                className="text-xs text-muted-foreground hover:text-destructive px-1 cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    );
                  })()}
              </div>
            </div>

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
