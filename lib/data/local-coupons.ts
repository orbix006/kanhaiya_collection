import fs from "node:fs";
import path from "node:path";

export interface LocalCouponRecord {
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

export interface LocalCouponInput {
  code: string;
  description?: string | null;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order_amount?: number;
  max_discount?: number | null;
  usage_limit?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
  is_active?: boolean;
}

const LOCAL_COUPONS_PATH = path.join(process.cwd(), "data", "coupons.json");

export function getLocalCouponsPath(): string {
  return LOCAL_COUPONS_PATH;
}

/**
 * Reads Admin-created promo codes from local fallback storage.
 * Returns an empty list when no promo codes have been created in Admin Panel.
 */
export function readLocalCoupons(): LocalCouponRecord[] {
  try {
    if (!fs.existsSync(LOCAL_COUPONS_PATH)) {
      return [];
    }
    const raw = fs.readFileSync(LOCAL_COUPONS_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalCouponRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalCoupons(coupons: LocalCouponRecord[]): void {
  const dir = path.dirname(LOCAL_COUPONS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(LOCAL_COUPONS_PATH, JSON.stringify(coupons, null, 2), "utf8");
}

export function createLocalCoupon(input: LocalCouponInput): {
  success?: boolean;
  coupon?: LocalCouponRecord;
  error?: string;
} {
  const normalizedCode = (input.code || "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{2,32}$/.test(normalizedCode)) {
    return {
      error: "Coupon code must be 2–32 characters using letters, numbers, or hyphens.",
    };
  }
  const existing = readLocalCoupons();
  if (existing.some((c) => c.code.trim().toUpperCase() === normalizedCode)) {
    return { error: `Promo code "${normalizedCode}" already exists.` };
  }

  const discountType: "percent" | "fixed" =
    input.discount_type === "fixed" ? "fixed" : "percent";
  const created: LocalCouponRecord = {
    id: `cpn_local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    code: normalizedCode,
    description: input.description?.trim() || null,
    discount_type: discountType,
    discount_value: Number(input.discount_value),
    min_order_amount: Math.max(0, Number(input.min_order_amount || 0) || 0),
    max_discount:
      discountType === "percent" &&
      input.max_discount !== null &&
      input.max_discount !== undefined &&
      Number(input.max_discount) > 0
        ? Number(input.max_discount)
        : null,
    usage_limit:
      input.usage_limit !== null &&
      input.usage_limit !== undefined &&
      Number(input.usage_limit) > 0
        ? Math.floor(Number(input.usage_limit))
        : null,
    used_count: 0,
    starts_at: input.starts_at || null,
    expires_at:
      input.expires_at && input.expires_at.trim()
        ? new Date(input.expires_at).toISOString()
        : null,
    is_active: input.is_active !== false,
    created_at: new Date().toISOString(),
  };

  writeLocalCoupons([created, ...existing]);
  return { success: true, coupon: created };
}

export function toggleLocalCouponActive(
  id: string,
  isActive: boolean
): { success?: boolean; error?: string } {
  const existing = readLocalCoupons();
  const idx = existing.findIndex((c) => c.id === id);
  if (idx === -1) {
    return { error: "Promo code not found or could not be updated." };
  }
  existing[idx] = { ...existing[idx], is_active: isActive };
  writeLocalCoupons(existing);
  return { success: true };
}

export function deleteLocalCoupon(
  id: string
): { success?: boolean; error?: string } {
  const existing = readLocalCoupons();
  const filtered = existing.filter((c) => c.id !== id);
  if (filtered.length === existing.length) {
    return { error: "Promo code not found or could not be deleted." };
  }
  writeLocalCoupons(filtered);
  return { success: true };
}
