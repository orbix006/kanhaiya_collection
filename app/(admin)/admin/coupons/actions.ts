"use server";

import { revalidatePath } from "next/cache";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { isUserAdmin } from "@/lib/auth/role-check";
import { verifyAdminCaller } from "@/lib/auth/admin";
import {
  createLocalCoupon,
  deleteLocalCoupon,
  toggleLocalCouponActive,
} from "@/lib/data/local-coupons";

export interface AdminCouponRow {
  id: string;
  code: string;
  description: string | null;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order_amount: number;
  max_discount: number | null;
  usage_limit: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface CreateCouponInput {
  code: string;
  description?: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order_amount?: number;
  max_discount?: number | null;
  usage_limit?: number | null;
  expires_at?: string | null;
  is_active?: boolean;
}

async function verifyAdminAndGetDb(): Promise<{
  ok: boolean;
  isDemo?: boolean;
  error?: string;
  sessionDb?: any;
  serviceDb?: any;
}> {
  if (!isSupabaseConfigured()) {
    const adminAuth = await verifyAdminCaller();
    if (!adminAuth.authorized) {
      return { ok: false, error: adminAuth.error || "Forbidden: Administrator privileges required." };
    }
    return { ok: true, isDemo: true };
  }
  const sessionDb = await createClient();
  const {
    data: { user },
  } = await sessionDb.auth.getUser();
  if (!user) {
    return { ok: false, error: "Authentication required." };
  }
  const { data: profile } = await sessionDb
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!isUserAdmin(user, profile)) {
    return { ok: false, error: "Forbidden: Administrator privileges required." };
  }

  const serviceDb = isSupabaseServiceConfigured()
    ? createServiceClient()
    : sessionDb;
  return { ok: true, isDemo: false, sessionDb, serviceDb };
}

function revalidateCouponPaths() {
  try {
    revalidatePath("/admin/coupons");
    revalidatePath("/checkout");
    revalidatePath("/cart");
  } catch {
    // Non-fatal outside Next.js request context
  }
}

export async function createCouponAction(input: CreateCouponInput): Promise<{
  success?: boolean;
  coupon?: AdminCouponRow;
  error?: string;
}> {
  const auth = await verifyAdminAndGetDb();
  if (!auth.ok || (!auth.isDemo && !auth.serviceDb)) {
    return { error: auth.error || "Unauthorized." };
  }

  const normalizedCode = (input.code || "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{2,32}$/.test(normalizedCode)) {
    return {
      error: "Coupon code must be 2–32 characters using letters, numbers, or hyphens.",
    };
  }

  const discountType: "percent" | "fixed" =
    input.discount_type === "fixed" ? "fixed" : "percent";
  const discountValue = Number(input.discount_value || 0);
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    return { error: "Discount value must be greater than 0." };
  }
  if (discountType === "percent" && discountValue > 100) {
    return { error: "Percentage discount cannot exceed 100%." };
  }

  const minOrder = Math.max(0, Number(input.min_order_amount || 0) || 0);
  const maxDiscount =
    input.max_discount !== null &&
    input.max_discount !== undefined &&
    Number(input.max_discount) > 0
      ? Number(input.max_discount)
      : null;
  const usageLimit =
    input.usage_limit !== null &&
    input.usage_limit !== undefined &&
    Number(input.usage_limit) > 0
      ? Math.floor(Number(input.usage_limit))
      : null;
  const expiresAt =
    input.expires_at && input.expires_at.trim()
      ? new Date(input.expires_at).toISOString()
      : null;

  const payload = {
    code: normalizedCode,
    description: input.description?.trim() || null,
    discount_type: discountType,
    discount_value: discountValue,
    min_order_amount: minOrder,
    max_discount: discountType === "percent" ? maxDiscount : null,
    usage_limit: usageLimit,
    expires_at: expiresAt,
    is_active: input.is_active !== false,
  };

  if (auth.isDemo) {
    const localRes = createLocalCoupon(payload);
    if (localRes.success) revalidateCouponPaths();
    return localRes;
  }

  let db = auth.serviceDb;
  let { data, error } = await db
    .from("coupons")
    .insert(payload)
    .select("*")
    .single();

  if (
    error &&
    isSupabaseServiceConfigured() &&
    String(error.message || "").toLowerCase().includes("invalid api key")
  ) {
    db = auth.sessionDb;
    const retry = await db.from("coupons").insert(payload).select("*").single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (error.code === "23505") {
      return { error: `Promo code "${normalizedCode}" already exists.` };
    }
    return {
      error: `${error.code ? `${error.code}: ` : ""}${error.message}`,
    };
  }

  revalidateCouponPaths();
  return { success: true, coupon: data as AdminCouponRow };
}

export async function toggleCouponActiveAction(
  id: string,
  isActive: boolean
): Promise<{ success?: boolean; error?: string }> {
  const auth = await verifyAdminAndGetDb();
  if (!auth.ok || (!auth.isDemo && !auth.serviceDb)) {
    return { error: auth.error || "Unauthorized." };
  }

  if (auth.isDemo) {
    const localRes = toggleLocalCouponActive(id, isActive);
    if (localRes.success) revalidateCouponPaths();
    return localRes;
  }

  let db = auth.serviceDb;
  let { data, error } = await db
    .from("coupons")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");

  if (
    error &&
    isSupabaseServiceConfigured() &&
    String(error.message || "").toLowerCase().includes("invalid api key")
  ) {
    db = auth.sessionDb;
    const retry = await db
      .from("coupons")
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("id");
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    return {
      error: `${error.code ? `${error.code}: ` : ""}${error.message}`,
    };
  }
  if (!Array.isArray(data) || data.length === 0) {
    return { error: "Promo code not found or could not be updated." };
  }

  revalidateCouponPaths();
  return { success: true };
}

export async function deleteCouponAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  const auth = await verifyAdminAndGetDb();
  if (!auth.ok || (!auth.isDemo && !auth.serviceDb)) {
    return { error: auth.error || "Unauthorized." };
  }

  if (auth.isDemo) {
    const localRes = deleteLocalCoupon(id);
    if (localRes.success) revalidateCouponPaths();
    return localRes;
  }

  let db = auth.serviceDb;
  let { data, error } = await db
    .from("coupons")
    .delete()
    .eq("id", id)
    .select("id");

  if (
    error &&
    isSupabaseServiceConfigured() &&
    String(error.message || "").toLowerCase().includes("invalid api key")
  ) {
    db = auth.sessionDb;
    const retry = await db
      .from("coupons")
      .delete()
      .eq("id", id)
      .select("id");
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    return {
      error: `${error.code ? `${error.code}: ` : ""}${error.message}`,
    };
  }
  if (!Array.isArray(data) || data.length === 0) {
    return { error: "Promo code not found or could not be deleted." };
  }

  revalidateCouponPaths();
  return { success: true };
}
