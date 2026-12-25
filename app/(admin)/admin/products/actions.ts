"use server";

import { revalidatePath as nextRevalidatePath } from "next/cache";

function revalidatePath(path: string, type?: "layout" | "page") {
  try {
    nextRevalidatePath(path, type);
  } catch {
    // Safely ignore static generation store missing when run outside Next.js request context
  }
}
import { createClient } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { generateSlug, resolveUniqueProductSlug } from "@/lib/data/categories";
import { isUserAdmin } from "@/lib/auth/role-check";

function revalidateProductStorefront(slug?: string) {
  revalidatePath("/admin/products");
  revalidatePath("/admin/inventory");
  revalidatePath("/shop");
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/categories/[slug]", "page");
  revalidatePath("/products/[slug]", "page");
  revalidatePath("/gifts");
  revalidatePath("/gift-items");
  revalidatePath("/festive-campaign");
  revalidatePath("/");
  if (slug) {
    revalidatePath(`/shop/product/${slug}`);
    revalidatePath(`/products/${slug}`);
    revalidatePath(`/product/${slug}`);
  }
}

export interface ProductImageInput {
  id?: string;
  image_url: string;
  alt_text?: string | null;
  display_order: number;
  is_primary: boolean;
  color_name?: string | null;
}

export interface ProductVariantInput {
  id?: string;
  variant_name: string;
  sku?: string | null;
  attributes?: Record<string, any>;
  price?: number | null;
  compare_at_price?: number | null;
  stock_quantity: number;
  image_url?: string | null;
  is_active: boolean;
}

export interface ProductSavePayload {
  id?: string;
  category_id: string | null;
  subcategory_id?: string | null;
  sub_subcategory_id?: string | null;
  name: string;
  slug?: string;
  description?: string | null;
  brand?: string | null;
  sku?: string | null;
  /**
   * Development model batch identifier.
   * NOTE: Clearly separate from PostgreSQL database schema (which has no batch_number column).
   * Flagged for persistent database migration approval.
   */
  batch_number?: string | null;
  base_price: number;
  compare_at_price?: number | null;
  stock_quantity: number;
  is_active: boolean;
  is_featured_top_seller: boolean;
  top_seller_display_order?: number | null;
  meta_title?: string | null;
  meta_description?: string | null;
  images: ProductImageInput[];
  variants: ProductVariantInput[];
  product_colors?: Array<{ name: string; image_url?: string | null }>;
}

/**
 * Verifies that the caller has an active admin role.
 */
async function verifyAdminCaller() {
  const supabase = await createClient();
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

  if (!isConfigured) {
    return { authorized: true, isDemo: true, supabase };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      authorized: false,
      error: "Unauthorized: You must be logged in to manage products.",
      supabase,
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!isUserAdmin(user, profile)) {
    return {
      authorized: false,
      error: "Forbidden: Only administrators can perform this action.",
      supabase,
    };
  }

  return { authorized: true, isDemo: false, user, supabase };
}

async function syncProductVariants(
  writeClient: any,
  targetProductId: string,
  isExistingProduct: boolean,
  sanitizedVariants: Array<{
    id?: string;
    variant_name: string;
    sku: string | null;
    price: number | null;
    compare_at_price: number | null;
    stock_quantity: number;
    image_url: string | null;
    is_active: boolean;
    attributes: Record<string, any>;
  }>
) {
  const isUuid = (val: string | null | undefined): boolean =>
    Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim()));

  try {
    const isTableMissingErr = (err: any) => {
      const code = String(err?.code || "");
      const msg = String(err?.message || "").toLowerCase();
      return (
        code === "PGRST205" ||
        code === "42P01" ||
        (msg.includes("product_variants") &&
          (msg.includes("does not exist") || msg.includes("schema cache")))
      );
    };

    if (isExistingProduct) {
      const { error: deleteErr } = await writeClient
        .from("product_variants")
        .delete()
        .eq("product_id", targetProductId);

      if (deleteErr) {
        if (isTableMissingErr(deleteErr)) {
          if (sanitizedVariants.length > 0) {
            throw new Error(
              `Failed saving size variants: public.product_variants table does not exist in Supabase yet. Run supabase/migrations/add_product_variants_and_chitrapatt.sql in your Supabase SQL Editor. (${deleteErr.code || "PGRST205"})`
            );
          }
          return [];
        }
        throw new Error(
          `Failed deleting existing size variants: ${deleteErr.message}${deleteErr.code ? ` (${deleteErr.code})` : ""}`
        );
      }
    }

    if (sanitizedVariants.length === 0) {
      return [];
    }

    const buildRows = (rows: typeof sanitizedVariants, includeSortOrder: boolean) =>
      rows.map((v, idx) => ({
        product_id: targetProductId,
        variant_name: v.variant_name,
        sku: v.sku,
        price: v.price,
        compare_at_price: v.compare_at_price,
        stock_quantity: v.stock_quantity,
        ...(includeSortOrder ? { sort_order: idx } : {}),
        image_url: v.image_url,
        is_active: v.is_active,
        attributes: v.attributes,
      }));

    let includeSortOrder = true;
    let { error: insertErr } = await writeClient
      .from("product_variants")
      .insert(buildRows(sanitizedVariants, includeSortOrder));

    // Fallback if sort_order column is missing (42703)
    if (insertErr && String(insertErr.code || "") === "42703") {
      includeSortOrder = false;
      const retry = await writeClient
        .from("product_variants")
        .insert(buildRows(sanitizedVariants, false));
      insertErr = retry.error;
    }

    // Fallback if a DB check constraint (23514) requires price > 0: insert only priced rows
    if (insertErr && String(insertErr.code || "") === "23514") {
      const pricedOnly = sanitizedVariants.filter((v) => Number(v.price) > 0);
      if (pricedOnly.length > 0) {
        const retryPriced = await writeClient
          .from("product_variants")
          .insert(buildRows(pricedOnly, includeSortOrder));
        insertErr = retryPriced.error;
      }
    }

    if (insertErr) {
      if (isTableMissingErr(insertErr)) {
        throw new Error(
          `Failed saving size variants: public.product_variants table does not exist in Supabase yet. Run supabase/migrations/add_product_variants_and_chitrapatt.sql in your Supabase SQL Editor. (${insertErr.code || "PGRST205"})`
        );
      }
      throw new Error(
        `Failed saving size variants: ${insertErr.message}${insertErr.code ? ` (${insertErr.code})` : ""}`
      );
    }

    let { data: latestVariants, error: fetchErr } = await writeClient
      .from("product_variants")
      .select("*")
      .eq("product_id", targetProductId)
      .order("sort_order", { ascending: true });

    if (fetchErr && String(fetchErr.code || "") === "42703") {
      const retryFetch = await writeClient
        .from("product_variants")
        .select("*")
        .eq("product_id", targetProductId);
      latestVariants = retryFetch.data;
    }

    return Array.isArray(latestVariants) ? latestVariants : sanitizedVariants;
  } catch (variantErr: any) {
    if (variantErr instanceof Error && variantErr.message.startsWith("Failed ")) {
      throw variantErr;
    }
    throw new Error(
      `Failed saving size variants: ${variantErr?.message || "Unexpected database error"}`
    );
  }
}

/**
 * Creates or updates a product with all schema-backed fields,
 * synchronized product_images and product_variants, and strict primary-image enforcement.
 */
export async function saveProductAction(payload: ProductSavePayload) {
  const authCheck = await verifyAdminCaller();
  if (!authCheck.authorized) {
    return { error: authCheck.error };
  }

  const { supabase, isDemo } = authCheck;

  // 1. Validate required fields
  const name = payload.name?.trim();
  if (!name) {
    return { error: "Product name is required." };
  }

  if (payload.base_price === undefined || isNaN(payload.base_price) || payload.base_price < 0) {
    return { error: "Please enter a valid base price (greater than or equal to 0)." };
  }

  if (
    payload.compare_at_price !== undefined &&
    payload.compare_at_price !== null &&
    (isNaN(payload.compare_at_price) || payload.compare_at_price < 0)
  ) {
    return { error: "Compare-at price must be greater than or equal to 0." };
  }

  if (
    payload.stock_quantity === undefined ||
    isNaN(payload.stock_quantity) ||
    payload.stock_quantity < 0
  ) {
    return { error: "Stock quantity must be a non-negative number." };
  }

  // 2. Slug generation and formatting
  let slug = payload.slug?.trim() ? generateSlug(payload.slug) : generateSlug(name);
  if (!slug) {
    slug = generateSlug(name) || `product-${Date.now()}`;
  }

  // 3. Image validation & Primary image rule:
  // "Ensure no active product is left without a usable primary image."
  const sanitizedImages = [...(payload.images || [])].map((img, idx) => ({
    ...img,
    image_url: img.image_url?.trim() || "",
    alt_text: img.alt_text?.trim() || null,
    display_order: typeof img.display_order === "number" ? img.display_order : idx + 1,
    is_primary: Boolean(img.is_primary),
  })).filter((img) => Boolean(img.image_url));

  if (payload.is_active) {
    if (sanitizedImages.length === 0) {
      return {
        error:
          "An active product must have at least one product image. Please upload or provide a primary image before activating.",
      };
    }

    const primaryCount = sanitizedImages.filter((img) => img.is_primary).length;
    if (primaryCount === 0) {
      // Auto-promote first image to primary
      sanitizedImages[0].is_primary = true;
    } else if (primaryCount > 1) {
      // Respect partial unique index: enforce exactly one primary image
      let foundFirst = false;
      for (const img of sanitizedImages) {
        if (img.is_primary) {
          if (!foundFirst) {
            foundFirst = true;
          } else {
            img.is_primary = false;
          }
        }
      }
    }
  }

  // 4. Variant validation & normalization
  const sanitizedVariants = (payload.variants || []).map((v) => {
    return {
      ...v,
      variant_name: v.variant_name?.trim() || "Standard Variant",
      sku: v.sku?.trim() || null,
      price: v.price !== null && v.price !== undefined && !isNaN(v.price) ? Number(v.price) : null,
      compare_at_price:
        v.compare_at_price !== null && v.compare_at_price !== undefined && !isNaN(v.compare_at_price)
          ? Number(v.compare_at_price)
          : null,
      stock_quantity: Math.max(0, Number(v.stock_quantity) || 0),
      image_url: v.image_url?.trim() || null,
      is_active: Boolean(v.is_active),
      attributes: typeof v.attributes === "object" && v.attributes !== null ? v.attributes : {},
    };
  });

  if (isDemo) {
    const { upsertProductInStore } = await import("@/lib/mock-data/admin-store");
    const saveRes = upsertProductInStore({
      ...payload,
      name,
      slug,
      images: sanitizedImages as any,
      variants: sanitizedVariants as any,
    });

    if (!saveRes.success) {
      return { error: saveRes.error || "Failed to save product in development catalog." };
    }

    const finalSlug = saveRes.product?.slug || slug;
    revalidatePath("/admin/products");
    revalidatePath("/shop");
    revalidatePath("/categories");
    revalidatePath(`/shop/product/${finalSlug}`);
    revalidatePath(`/product/${finalSlug}`);
    revalidatePath(`/products/${finalSlug}`);
    revalidatePath("/");
    revalidatePath("/", "layout");

    return {
      success: true,
      message: `Product '${name}' saved successfully.`,
      product: saveRes.product,
    };
  }

  // 5. Database operations (Supabase configured)
  try {
    const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;

    // Check slug collisions
    const { data: matchingSlugProducts } = await (dbClient as any)
      .from("products")
      .select("id, slug")
      .or(`slug.eq.${slug},slug.like.${slug}-%`);

    if (matchingSlugProducts && matchingSlugProducts.length > 0) {
      slug = resolveUniqueProductSlug(slug, payload.id, matchingSlugProducts);
    }

    // 1. Try schema-defined security definer RPC public.admin_save_product
    const rpcImages = sanitizedImages.map((img, idx) => ({
      url: img.image_url,
      storage_path: (img as any).storage_path || null,
      sort_order: img.display_order ?? idx + 1,
      is_primary: Boolean(img.is_primary),
    }));

    const rpcPayload: Record<string, any> = {
      id: payload.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.id) ? payload.id : undefined,
      name,
      slug,
      description: payload.description?.trim() || null,
      category_id: payload.category_id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.category_id) ? payload.category_id : undefined,
      subcategory_id: payload.subcategory_id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.subcategory_id) ? payload.subcategory_id : undefined,
      sub_subcategory_id: payload.sub_subcategory_id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.sub_subcategory_id) ? payload.sub_subcategory_id : undefined,
      batch_no: payload.batch_number?.trim() || undefined,
      price: Number(payload.base_price),
      stock: Number(payload.stock_quantity),
      is_active: Boolean(payload.is_active),
      images: rpcImages,
    };

    const { data: rpcResult, error: rpcError } = await (supabase.rpc as any)("admin_save_product", {
      p: rpcPayload,
    });

    if (rpcError) {
      console.warn("[saveProductAction] RPC admin_save_product warning:", rpcError.message);
    } else if (rpcResult) {
      const resProd = rpcResult.product || rpcResult;
      if (resProd?.id) {
        // Persist product_colors and per-image color_name alongside RPC
        const writeClient = dbClient;
        if (Array.isArray(payload.product_colors)) {
          const { error: colorUpdErr } = await (writeClient as any)
            .from("products")
            .update({ product_colors: payload.product_colors })
            .eq("id", resProd.id);
          if (
            colorUpdErr &&
            colorUpdErr.code !== "42703" &&
            colorUpdErr.code !== "PGRST204" &&
            !String(colorUpdErr.message || "").includes("product_colors")
          ) {
            return {
              error: `Failed to save product colours: ${colorUpdErr.message}`,
            };
          }
        }

        if (sanitizedImages.length > 0) {
          for (const img of sanitizedImages) {
            const { error: imgColorErr } = await (writeClient as any)
              .from("product_images")
              .update({
                color_name: img.color_name || null,
                sort_order: img.display_order,
              })
              .eq("product_id", resProd.id)
              .eq("url", img.image_url);
            if (
              imgColorErr &&
              imgColorErr.code !== "42703" &&
              imgColorErr.code !== "PGRST204" &&
              !String(imgColorErr.message || "").includes("color_name")
            ) {
              console.warn("[saveProductAction] image color_name warning:", imgColorErr.message);
            }
          }
        }

        const persistedVariants = await syncProductVariants(
          dbClient,
          resProd.id,
          Boolean(payload.id),
          sanitizedVariants
        );
        revalidateProductStorefront(resProd.slug || slug);

        const normalizedRpcProduct = {
          ...resProd,
          brand: payload.brand || "Kanhaiya Collection",
          base_price: Number(resProd.base_price ?? resProd.price ?? payload.base_price),
          stock_quantity: Number(resProd.stock_quantity ?? resProd.stock ?? payload.stock_quantity),
          image_url:
            resProd.image_url ||
            sanitizedImages.find((i) => i.is_primary)?.image_url ||
            sanitizedImages[0]?.image_url ||
            null,
          product_colors: payload.product_colors || [],
          images: sanitizedImages,
          variants: persistedVariants,
        };

        return {
          success: true,
          message: `Product '${name}' persisted successfully to Supabase.`,
          productId: resProd.id,
          product: normalizedRpcProduct,
        };
      }
    }

    // Admin-verified fallback writes via service_role (direct writes on products are revoked for authenticated JWT)
    const writeClient = dbClient;
    const isValidUUID = (val: string | null | undefined): boolean =>
      Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim()));

    const safeCategoryId = isValidUUID(payload.category_id) ? payload.category_id : null;
    const safeSubcategoryId = isValidUUID(payload.subcategory_id) ? payload.subcategory_id : null;
    const safeSubSubcategoryId = isValidUUID(payload.sub_subcategory_id) ? payload.sub_subcategory_id : null;

    const productRecord: Record<string, any> = {
      name,
      slug,
      description: payload.description?.trim() || null,
      category_id: safeCategoryId,
      subcategory_id: safeSubcategoryId,
      sub_subcategory_id: safeSubSubcategoryId,
      price: Number(payload.base_price),
      stock: Number(payload.stock_quantity),
      is_active: Boolean(payload.is_active),
    };

    if (payload.sku?.trim()) {
      productRecord.sku = payload.sku.trim();
    }
    if (payload.batch_number?.trim()) {
      productRecord.batch_no = payload.batch_number.trim();
    }
    if (Array.isArray(payload.product_colors)) {
      productRecord.product_colors = payload.product_colors;
    }

    let targetProductId = payload.id;

    if (payload.id) {
      let { error: updateError } = await (writeClient as any)
        .from("products")
        .update(productRecord)
        .eq("id", payload.id);

      if (updateError) {
        let retryNeeded = false;
        const msg = updateError.message || "";
        if (msg.includes("product_colors") && "product_colors" in productRecord) {
          delete productRecord.product_colors;
          retryNeeded = true;
        }
        if (msg.includes("batch_no") && "batch_no" in productRecord) {
          delete productRecord.batch_no;
          retryNeeded = true;
        }
        if (msg.includes("sub_subcategory_id") && "sub_subcategory_id" in productRecord) {
          delete productRecord.sub_subcategory_id;
          retryNeeded = true;
        }
        if (msg.includes("subcategory_id") && "subcategory_id" in productRecord) {
          delete productRecord.subcategory_id;
          retryNeeded = true;
        }
        if (retryNeeded) {
          const retry = await (writeClient as any).from("products").update(productRecord).eq("id", payload.id);
          updateError = retry.error;
        }
      }

      if (updateError) {
        return { error: `Failed to update product: ${updateError.message}` };
      }
    } else {
      const insertRecord: Record<string, any> = { ...productRecord };
      if (authCheck.user?.id) {
        insertRecord.created_by = authCheck.user.id;
      }

      let insertResult = await (writeClient as any)
        .from("products")
        .insert(insertRecord)
        .select("id")
        .single();

      if (insertResult.error) {
        let retryNeeded = false;
        const msg = insertResult.error.message || "";
        if (msg.includes("created_by") && "created_by" in insertRecord) {
          delete insertRecord.created_by;
          retryNeeded = true;
        }
        if (msg.includes("batch_no") && "batch_no" in insertRecord) {
          delete insertRecord.batch_no;
          retryNeeded = true;
        }
        if (msg.includes("sub_subcategory_id") && "sub_subcategory_id" in insertRecord) {
          delete insertRecord.sub_subcategory_id;
          retryNeeded = true;
        }
        if (msg.includes("subcategory_id") && "subcategory_id" in insertRecord) {
          delete insertRecord.subcategory_id;
          retryNeeded = true;
        }
        if (retryNeeded) {
          insertResult = await (writeClient as any)
            .from("products")
            .insert(insertRecord)
            .select("id")
            .single();
        }
      }

      if (insertResult.error || !insertResult.data) {
        return { error: `Failed to create product: ${insertResult.error?.message || "Unknown error"}` };
      }

      targetProductId = insertResult.data.id;
    }

    if (!targetProductId) {
      return { error: "Product ID was not resolved." };
    }

    // 6. Synchronize product_images
    const keepImageIds = sanitizedImages.map((img) => img.id).filter(Boolean) as string[];

    if (payload.id) {
      try {
        if (keepImageIds.length > 0) {
          await (writeClient as any)
            .from("product_images")
            .delete()
            .eq("product_id", targetProductId)
            .not("id", "in", `(${keepImageIds.join(",")})`);
        } else {
          await (writeClient as any)
            .from("product_images")
            .delete()
            .eq("product_id", targetProductId);
        }
      } catch (delErr) {
        console.warn("[saveProductAction] image delete warning:", delErr);
      }
    }

    if (sanitizedImages.length > 0) {
      const existingImgsToUpdate: Array<{ id: string; record: Record<string, any> }> = [];
      const newImgsToInsert: Array<Record<string, any>> = [];

      for (const img of sanitizedImages) {
        const imgRecord: Record<string, any> = {
          product_id: targetProductId,
          url: img.image_url,
          sort_order: img.display_order,
          is_primary: Boolean(img.is_primary),
        };
        if (img.color_name !== undefined) {
          imgRecord.color_name = img.color_name || null;
        }
        if ((img as any).storage_path) {
          imgRecord.storage_path = (img as any).storage_path;
        }
        if (img.id && isValidUUID(img.id)) {
          existingImgsToUpdate.push({ id: img.id, record: imgRecord });
        } else {
          newImgsToInsert.push(imgRecord);
        }
      }

      try {
        await Promise.all([
          ...existingImgsToUpdate.map(async ({ id, record }) => {
            let { error: imgErr } = await (writeClient as any)
              .from("product_images")
              .update(record)
              .eq("id", id);
            if (imgErr && String(imgErr.message || "").includes("color_name")) {
              const { color_name: _omitted, ...safeRecord } = record;
              const retryUpd = await (writeClient as any)
                .from("product_images")
                .update(safeRecord)
                .eq("id", id);
              imgErr = retryUpd.error;
            }
            if (imgErr) {
              const { color_name: _omitted, ...safeRecord } = record;
              await (writeClient as any).from("product_images").insert(safeRecord);
            }
          }),
          newImgsToInsert.length > 0
            ? (async () => {
                const { error: insErr } = await (writeClient as any)
                  .from("product_images")
                  .insert(newImgsToInsert);
                if (insErr && String(insErr.message || "").includes("color_name")) {
                  const safeInserts = newImgsToInsert.map(
                    ({ color_name: _omitted, ...rest }) => rest
                  );
                  await (writeClient as any).from("product_images").insert(safeInserts);
                }
              })()
            : Promise.resolve(),
        ]);
      } catch (imgErr) {
        console.warn("[saveProductAction] image write warning:", imgErr);
      }
    }

    // 7. Synchronize product_variants (if table exists)
    const persistedVariants = await syncProductVariants(
      writeClient,
      targetProductId,
      Boolean(payload.id),
      sanitizedVariants
    );

    revalidateProductStorefront(slug);

    const primaryImgUrl =
      sanitizedImages.find((i) => i.is_primary)?.image_url ||
      sanitizedImages[0]?.image_url ||
      null;

    return {
      success: true,
      message: `Product "${name}" saved successfully.`,
      productId: targetProductId,
      product: {
        ...payload,
        id: targetProductId,
        category_id: safeCategoryId,
        subcategory_id: safeSubcategoryId || null,
        sub_subcategory_id: safeSubSubcategoryId || null,
        name,
        slug,
        sku: productRecord.sku,
        batch_no: productRecord.batch_no,
        batch_number: productRecord.batch_no,
        brand: payload.brand || "Kanhaiya Collection",
        base_price: Number(payload.base_price),
        stock_quantity: Number(payload.stock_quantity),
        image_url: primaryImgUrl,
        images: sanitizedImages,
        variants: persistedVariants,
      },
    };
  } catch (err: any) {
    return { error: err.message || "An error occurred while saving product." };
  }
}

/**
 * Toggles product active/archive state.
 * Validates that unarchiving (is_active -> true) requires at least one primary image.
 */
export async function archiveProductAction(productId: string, shouldArchive: boolean) {
  const authCheck = await verifyAdminCaller();
  if (!authCheck.authorized) {
    return { error: authCheck.error };
  }

  const { supabase, isDemo } = authCheck;

  if (isDemo) {
    const { archiveProductInStore } = await import("@/lib/mock-data/admin-store");
    const res = archiveProductInStore(productId, shouldArchive);
    if (!res.success) {
      return { error: res.error || "Failed to update product status." };
    }

    revalidatePath("/admin/products");
    revalidatePath("/shop");
    revalidatePath("/categories");
    revalidatePath("/");
    return {
      success: true,
      message: shouldArchive
        ? "Product archived. It is now hidden from public store browse and search."
        : "Product restored to active catalog.",
    };
  }

  try {
    const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;

    // If activating, verify product has at least one primary image
    if (!shouldArchive) {
      const { data: primaryImage } = await (dbClient as any)
        .from("product_images")
        .select("id")
        .eq("product_id", productId)
        .eq("is_primary", true)
        .maybeSingle();

      if (!primaryImage) {
        return {
          error:
            "Cannot activate product: No primary image is assigned. Please edit the product and select a primary image first.",
        };
      }
    }

    const { error: updateError } = await (dbClient as any)
      .from("products")
      .update({ is_active: !shouldArchive })
      .eq("id", productId);

    if (updateError) {
      return { error: updateError.message };
    }

    revalidateProductStorefront();
    revalidatePath("/shop/product", "layout");

    return {
      success: true,
      message: shouldArchive
        ? "Product archived. It is now hidden from public store browse and search."
        : "Product restored to active catalog.",
    };
  } catch (err: any) {
    return { error: err.message || "Failed to update product archive status." };
  }
}

/**
 * Adjusts product stock quantity by a relative delta.
 * Can call admin_adjust_stock RPC or directly update the products table.
 */
export async function adjustProductStockAction(productId: string, delta: number) {
  const authCheck = await verifyAdminCaller();
  if (!authCheck.authorized) {
    return { error: authCheck.error };
  }

  const { supabase, isDemo } = authCheck;

  if (isDemo) {
    return {
      success: true,
      message: `[Demo] Stock adjusted by ${delta}.`,
    };
  }

  try {
    // Check if admin_adjust_stock RPC exists and call it
    const { data: rpcProduct, error: rpcError } = await (supabase.rpc as any)("admin_adjust_stock", {
      p_product_id: productId,
      p_delta: delta,
    });

    if (!rpcError && rpcProduct) {
      revalidatePath("/admin/products");
      revalidatePath("/admin/inventory");
      revalidatePath("/shop");
      return {
        success: true,
        message: `Stock updated successfully (new stock: ${rpcProduct.stock}).`,
        stock: rpcProduct.stock,
      };
    }

    // Admin-verified fallback via service role (direct writes on products are revoked for authenticated JWT)
    const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
    const { data: currentProduct, error: fetchErr } = await (dbClient as any)
      .from("products")
      .select("id, stock")
      .eq("id", productId)
      .single();

    if (fetchErr || !currentProduct) {
      return { error: "Product not found." };
    }

    const currentStock = Number(
      (currentProduct as any).stock ?? (currentProduct as any).stock_quantity ?? 0
    );
    const newStock = Math.max(0, currentStock + delta);

    const { error: updateError } = await (dbClient as any)
      .from("products")
      .update({ stock: newStock })
      .eq("id", productId);

    if (updateError) {
      return { error: updateError.message };
    }

    revalidateProductStorefront();

    return {
      success: true,
      message: `Stock updated successfully (new stock: ${newStock}).`,
      stock: newStock,
    };
  } catch (err: any) {
    return { error: err.message || "Failed to adjust stock." };
  }
}

/**
 * Permanently deletes a product and its associated media from the catalog and database.
 */
export async function deleteProductAction(
  productId: string,
  options?: { forceArchive?: boolean }
) {
  if (!productId || typeof productId !== "string") {
    return { error: "Valid product ID is required." };
  }

  const authCheck = await verifyAdminCaller();
  if (!authCheck.authorized) {
    return { error: authCheck.error };
  }

  const { supabase, isDemo } = authCheck;
  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId);

  // If running in demo mode or passed a synthetic/local ID, route to the mock store
  if (isDemo || !isUUID) {
    const { deleteProductFromStore } = await import("@/lib/mock-data/admin-store");
    const delRes = deleteProductFromStore(productId);
    if (!delRes.success) {
      return { error: delRes.error || `Product '${productId}' not found in catalog store.` };
    }

    revalidatePath("/admin/products");
    revalidatePath("/shop");
    revalidatePath("/categories");
    revalidatePath("/");
    revalidatePath("/", "layout");
    return {
      success: true,
      deleted: true,
      message: `Product has been permanently deleted from catalog.`,
    };
  }

  try {
    // 1. Try atomic RPC public.admin_delete_product()
    const { error: rpcError } = await supabase.rpc("admin_delete_product", {
      p_id: productId,
    });

    if (rpcError) {
      const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
      await (dbClient as any)
        .from("product_images")
        .delete()
        .eq("product_id", productId);

      const { error: delError } = await (dbClient as any)
        .from("products")
        .delete()
        .eq("id", productId);

      if (delError) {
        if (delError.code === "23503") {
          return {
            error:
              "This product is referenced by existing customer orders or invoices and cannot be permanently deleted. Please archive it instead.",
          };
        }
        return { error: `Failed to delete product: ${delError.message}` };
      }
    }

    revalidateProductStorefront();
    revalidatePath("/shop/product", "layout");

    return {
      success: true,
      deleted: true,
      message: "Product has been permanently deleted from database and store catalog.",
    };
  } catch (err: any) {
    return { error: err.message || "Failed to delete product." };
  }
}
