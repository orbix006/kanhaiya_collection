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
  Heart,
} from "lucide-react";
import { MAX_LOVED_PRODUCTS } from "@/lib/constants";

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
} from "@/app/(admin)/admin/products/actions";

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: ProductDetail | null;
  categories: Category[];
  lovedCount?: number;
  onSuccess: (savedProduct: any) => void;
}

export function ProductModal({
  isOpen,
  onClose,
  product,
  categories,
  lovedCount = 0,
  onSuccess,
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

  // Optional status & Most Loved curation fields
  const [isActive, setIsActive] = useState<boolean>(true);
  const [isLoved, setIsLoved] = useState<boolean>(false);
  const [lovedRank, setLovedRank] = useState<string>("");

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
      setIsLoved(Boolean(product.is_loved));
      setLovedRank(
        product.loved_rank !== null && product.loved_rank !== undefined
          ? String(product.loved_rank)
          : ""
      );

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
    } else {
      // Add Product Mode: Generate fresh unique SKU and Batch Number automatically
      setName("");
      setDescription("");
      setPrice("");
      setStock("0");
      setIsActive(true);
      setIsLoved(false);
      setLovedRank("");
      setUploadedImages([]);

      const defaultCatId = parentCategories[0]?.id || categories[0]?.id || "";
      setCategoryId(defaultCatId);
      setSubcategoryId("");
      setSubSubcategoryId("");

      const initialCatObj = categories.find((c) => c.id === defaultCatId);
      setSku(generateProductSku(initialCatObj?.name || initialCatObj?.slug));
      setBatchNo(generateProductBatchNumber());
    }
  }, [isOpen, product, categories, parentCategories]);

  // When Parent Category changes: auto-clear subcategory & sub-subcategory & update SKU prefix for new product
  const handleCategoryChange = (newCatId: string) => {
    setCategoryId(newCatId);
    setSubcategoryId("");
    setSubSubcategoryId("");
    if (!product) {
      const catObj = categories.find((c) => c.id === newCatId);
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

    // 10. Validate Most Loved curation limit & rank
    const parsedLovedRank =
      isLoved && lovedRank.trim() !== "" ? Number(lovedRank.trim()) : null;
    if (
      parsedLovedRank !== null &&
      (!Number.isFinite(parsedLovedRank) ||
        !Number.isInteger(parsedLovedRank) ||
        parsedLovedRank < 1)
    ) {
      setErrorMessage("Most Loved Rank must be a whole positive number (1 or greater).");
      return;
    }
    if (isLoved && !product?.is_loved && lovedCount >= MAX_LOVED_PRODUCTS) {
      setErrorMessage(`${MAX_LOVED_PRODUCTS} of ${MAX_LOVED_PRODUCTS} selected. Remove one to add another`);
      return;
    }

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
      base_price: numericPrice,
      compare_at_price: null,
      stock_quantity: numericStock,
      is_active: isActive,
      is_featured_top_seller: product?.is_featured_top_seller || false,
      top_seller_display_order: null,
      is_loved: isLoved,
      loved_rank: isLoved ? parsedLovedRank : null,
      meta_title: `${trimmedName} | Kanhaiya Collection`,
      meta_description: trimmedDescription.slice(0, 160),
      images: imagesToSave,
      variants: [],
    };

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
                  placeholder="B20261121-0001"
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* FIELD 8: Price */}
              <div className="space-y-1.5 p-4 rounded-2xl border border-border/70 bg-card shadow-xs">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                  8. Price (INR ₹) <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="2499.00"
                    className="w-full h-11 pl-8 pr-4 rounded-xl border border-border bg-background text-sm font-mono font-bold text-foreground focus:border-primary focus:outline-hidden"
                  />
                </div>
                <span className="text-[10px] text-muted-foreground block">
                  Valid positive monetary value with up to 2 decimal places.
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
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  placeholder="25"
                  className="w-full h-11 px-4 rounded-xl border border-border bg-background text-sm font-mono font-bold text-foreground focus:border-primary focus:outline-hidden"
                />
                <span className="text-[10px] text-muted-foreground block">
                  Non-negative whole integer initialized through inventory system.
                </span>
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

            {/* Most Loved Curation Switch & Optional Rank */}
            <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/15 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Heart className={`h-3.5 w-3.5 ${isLoved ? "fill-[#C8891A] text-[#C8891A]" : "text-[#C8891A]"}`} />
                    <span>Mark as Most Loved</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300">
                      {lovedCount} of {MAX_LOVED_PRODUCTS} selected
                    </span>
                  </span>
                  <span className="text-[11px] text-muted-foreground block mt-0.5">
                    Feature in the homepage &ldquo;Our Most Loved&rdquo; section (Rank #1 appears as the large featured piece).
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={isLoved}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      if (checked && !product?.is_loved && lovedCount >= MAX_LOVED_PRODUCTS) {
                        setErrorMessage(
                          `${MAX_LOVED_PRODUCTS} of ${MAX_LOVED_PRODUCTS} selected. Remove one to add another`
                        );
                        return;
                      }
                      setErrorMessage(null);
                      setIsLoved(checked);
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-muted peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#C8891A]"></div>
                </label>
              </div>

              {isLoved && (
                <div className="pt-2 border-t border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor="loved-rank-input"
                      className="text-xs font-semibold text-foreground block"
                    >
                      Display Order (Optional)
                    </label>
                    <span className="text-[10px] text-muted-foreground block">
                      Lower numbers appear first (1 = Featured piece on homepage). Leave blank for automatic order.
                    </span>
                  </div>
                  <input
                    id="loved-rank-input"
                    type="number"
                    min="1"
                    step="1"
                    value={lovedRank}
                    onChange={(e) => setLovedRank(e.target.value)}
                    placeholder="Auto"
                    className="w-28 h-10 px-3 rounded-xl border border-border bg-background text-xs font-mono font-bold text-foreground focus:border-primary focus:outline-hidden"
                  />
                </div>
              )}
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
