"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminCaller } from "@/lib/auth/admin";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";

export interface SaveStoreReelInput {
  id?: string;
  title?: string | null;
  video_url: string;
  thumbnail_url?: string | null;
  linked_product_id?: string | null;
  product_slug?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

function revalidateReelsStorefront() {
  revalidatePath("/");
  revalidatePath("/admin/reels");
}

function extractReelsBucketPath(url?: string | null): string | null {
  if (!url) return null;
  const marker = "/storage/v1/object/public/reels/";
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + marker.length).split("?")[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

export async function saveStoreReelAction(input: SaveStoreReelInput) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Unauthorized" };
  }

  const title = input.title?.trim() || null;
  const videoUrl = input.video_url?.trim();

  if (!videoUrl) {
    return { error: "Please upload a video file or provide a video URL." };
  }

  const client = isSupabaseServiceConfigured()
    ? createServiceClient()
    : auth.supabase;

  const record = {
    title,
    video_url: videoUrl,
    thumbnail_url: input.thumbnail_url?.trim() || null,
    linked_product_id: input.linked_product_id?.trim() || null,
    product_slug: input.product_slug?.trim() || null,
    sort_order: Number.isFinite(Number(input.sort_order))
      ? Number(input.sort_order)
      : 0,
    is_active: input.is_active !== false,
  };

  try {
    if (input.id) {
      const { data, error } = await (client as any)
        .from("store_reels")
        .update(record)
        .eq("id", input.id)
        .select("*")
        .single();

      if (error) return { error: error.message };
      revalidateReelsStorefront();
      return { success: true, reel: data };
    }

    const { data, error } = await (client as any)
      .from("store_reels")
      .insert(record)
      .select("*")
      .single();

    if (error) return { error: error.message };
    revalidateReelsStorefront();
    return { success: true, reel: data };
  } catch (err: any) {
    return { error: err?.message || "Failed to save reel." };
  }
}

export async function toggleStoreReelVisibilityAction(
  id: string,
  isActive: boolean
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Unauthorized" };
  }

  const client = isSupabaseServiceConfigured()
    ? createServiceClient()
    : auth.supabase;

  const { error } = await (client as any)
    .from("store_reels")
    .update({ is_active: isActive })
    .eq("id", id);

  if (error) return { error: error.message };
  revalidateReelsStorefront();
  return { success: true };
}

export async function deleteStoreReelAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Unauthorized" };
  }

  const client = isSupabaseServiceConfigured()
    ? createServiceClient()
    : auth.supabase;

  // Fetch existing row so we can clean up any uploaded files in the `reels` bucket
  const { data: existing } = await (client as any)
    .from("store_reels")
    .select("video_url, thumbnail_url")
    .eq("id", id)
    .maybeSingle();

  if (existing) {
    const storagePaths = [
      extractReelsBucketPath(existing.video_url),
      extractReelsBucketPath(existing.thumbnail_url),
    ].filter((p): p is string => Boolean(p));

    if (storagePaths.length > 0) {
      await (client as any).storage.from("reels").remove(storagePaths);
    }
  }

  const { error } = await (client as any)
    .from("store_reels")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidateReelsStorefront();
  return { success: true };
}
