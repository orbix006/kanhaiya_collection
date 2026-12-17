"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminCaller } from "@/lib/auth/admin";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";

export interface SaveStoreReelInput {
  id?: string;
  title: string;
  video_url: string;
  thumbnail_url?: string | null;
  instagram_url?: string | null;
  linked_product_id?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

function revalidateReelsStorefront() {
  revalidatePath("/");
  revalidatePath("/admin/reels");
}

export async function saveStoreReelAction(input: SaveStoreReelInput) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Unauthorized" };
  }

  const title = input.title?.trim();
  const videoUrl = input.video_url?.trim();
  const instagramUrl = input.instagram_url?.trim() || null;

  if (!title) {
    return { error: "Reel title is required." };
  }
  if (!videoUrl && !instagramUrl) {
    return { error: "Please provide a direct video URL or an Instagram Reel URL." };
  }

  const client = isSupabaseServiceConfigured()
    ? createServiceClient()
    : auth.supabase;

  const record = {
    title,
    video_url: videoUrl || instagramUrl || "",
    thumbnail_url: input.thumbnail_url?.trim() || null,
    instagram_url: instagramUrl,
    linked_product_id: input.linked_product_id?.trim() || null,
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

  const { error } = await (client as any)
    .from("store_reels")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidateReelsStorefront();
  return { success: true };
}
