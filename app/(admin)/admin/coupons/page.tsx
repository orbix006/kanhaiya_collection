import React from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { readLocalCoupons } from "@/lib/data/local-coupons";
import { CouponsManager } from "@/components/admin/coupons-manager";
import type { AdminCouponRow } from "@/app/(admin)/admin/coupons/actions";

export const dynamic = "force-dynamic";

export default async function AdminCouponsPage() {
  let initialCoupons: AdminCouponRow[] = [];
  let loadError: string | null = null;

  if (!isSupabaseConfigured()) {
    initialCoupons = readLocalCoupons().sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  } else {
    try {
      let db: any = isSupabaseServiceConfigured()
        ? createServiceClient()
        : await createClient();
      let { data, error } = await db
        .from("coupons")
        .select("*")
        .order("created_at", { ascending: false });

      if (
        error &&
        isSupabaseServiceConfigured() &&
        String(error.message || "").toLowerCase().includes("invalid api key")
      ) {
        db = await createClient();
        const retry = await db
          .from("coupons")
          .select("*")
          .order("created_at", { ascending: false });
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        loadError = `${error.code ? `${error.code}: ` : ""}${error.message}`;
      } else if (Array.isArray(data)) {
        initialCoupons = data as AdminCouponRow[];
      }
    } catch (err: any) {
      loadError = err?.message || "Failed to load promo codes.";
    }
  }

  return <CouponsManager initialCoupons={initialCoupons} loadError={loadError} />;
}
