"use server";

import crypto from "crypto";
import { revalidatePath as nextRevalidatePath } from "next/cache";
import { verifyAdminCaller } from "@/lib/auth/admin";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import {
  clampCoordinate,
  isCombosTableMissingError,
  readLocalShringarCombos,
  writeLocalShringarCombos,
  type LocalComboRecord,
  type SaveShringarComboInput,
} from "@/lib/data/shringar-combos";

function revalidateComboPaths() {
  try {
    nextRevalidatePath("/");
    nextRevalidatePath("/admin/combos");
  } catch {
    // Ignore outside Next.js request context
  }
}

export async function saveShringarComboAction(input: SaveShringarComboInput): Promise<{
  success?: boolean;
  comboId?: string;
  message?: string;
  error?: string;
  storageMode?: "supabase" | "local";
}> {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  const title = (input.title || "").trim();
  const subtitle = input.subtitle ? input.subtitle.trim() : null;
  const imageUrl = (input.image_url || "").trim();
  const imagePath = input.image_path ? input.image_path.trim() : null;
  const displayOrder = Number.isFinite(Number(input.display_order))
    ? Number(input.display_order)
    : 0;
  const isActive = Boolean(input.is_active);
  const rawItems = Array.isArray(input.items) ? input.items : [];

  if (!title) {
    return { error: "Combo title is required." };
  }
  if (!imageUrl) {
    return { error: "Lookbook ensemble photo is required." };
  }
  if (rawItems.length === 0) {
    return { error: "Please attach at least one product to this Shringar combo." };
  }

  const normalizedItems = rawItems
    .filter((it) => it && typeof it.product_id === "string" && it.product_id.trim().length > 0)
    .map((it, idx) => ({
      product_id: it.product_id.trim(),
      custom_label: it.custom_label ? it.custom_label.trim() : null,
      size_info: it.size_info ? it.size_info.trim() : null,
      hotspot_x: clampCoordinate(it.hotspot_x, 50),
      hotspot_y: clampCoordinate(it.hotspot_y, 50),
      display_order: Number.isFinite(Number(it.display_order)) ? Number(it.display_order) : idx + 1,
    }));

  if (normalizedItems.length === 0) {
    return { error: "Please attach at least one valid product." };
  }

  // Attempt Supabase persistence when configured and caller is not local-demo
  if (isSupabaseConfigured() && !auth.isDemo) {
    const db = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
    const nowIso = new Date().toISOString();

    if (input.id) {
      const { error: updateErr } = await (db as any)
        .from("shringar_combos")
        .update({
          title,
          subtitle,
          image_url: imageUrl,
          image_path: imagePath,
          display_order: displayOrder,
          is_active: isActive,
          updated_at: nowIso,
        })
        .eq("id", input.id);

      if (updateErr) {
        if (!isCombosTableMissingError(updateErr)) {
          return { error: `Failed to update combo: ${updateErr.message}` };
        }
      } else {
        await (db as any).from("shringar_combo_items").delete().eq("combo_id", input.id);

        const rowsToInsert = normalizedItems.map((item) => ({
          combo_id: input.id,
          ...item,
        }));
        const { error: itemsErr } = await (db as any)
          .from("shringar_combo_items")
          .insert(rowsToInsert);

        if (itemsErr) {
          return { error: `Combo saved, but failed to update linked items: ${itemsErr.message}` };
        }

        revalidateComboPaths();
        return {
          success: true,
          comboId: input.id,
          storageMode: "supabase",
          message: `Updated "${title}" with ${normalizedItems.length} pinned item(s).`,
        };
      }
    } else {
      const { data: createdCombo, error: insertErr } = await (db as any)
        .from("shringar_combos")
        .insert({
          title,
          subtitle,
          image_url: imageUrl,
          image_path: imagePath,
          display_order: displayOrder,
          is_active: isActive,
        })
        .select("id")
        .single();

      if (insertErr) {
        if (!isCombosTableMissingError(insertErr)) {
          return { error: `Failed to create combo: ${insertErr.message}` };
        }
      } else if (createdCombo?.id) {
        const rowsToInsert = normalizedItems.map((item) => ({
          combo_id: createdCombo.id,
          ...item,
        }));
        const { error: itemsErr } = await (db as any)
          .from("shringar_combo_items")
          .insert(rowsToInsert);

        if (itemsErr) {
          await (db as any).from("shringar_combos").delete().eq("id", createdCombo.id);
          return { error: `Failed to link combo products: ${itemsErr.message}` };
        }

        revalidateComboPaths();
        return {
          success: true,
          comboId: String(createdCombo.id),
          storageMode: "supabase",
          message: `Created "${title}" with ${normalizedItems.length} pinned item(s).`,
        };
      }
    }
  }

  // Local persistence fallback (for offline dev / before 007 migration is applied)
  const existing = readLocalShringarCombos();
  const comboId = input.id || crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const prevEntry = existing.find((c) => c.id === comboId);

  const record: LocalComboRecord = {
    id: comboId,
    title,
    subtitle,
    image_url: imageUrl,
    image_path: imagePath,
    display_order: displayOrder,
    is_active: isActive,
    created_at: prevEntry?.created_at || nowIso,
    updated_at: nowIso,
    items: normalizedItems.map((item) => ({
      id: crypto.randomUUID(),
      combo_id: comboId,
      ...item,
    })),
  };

  const next = prevEntry
    ? existing.map((c) => (c.id === comboId ? record : c))
    : [...existing, record];

  writeLocalShringarCombos(next);
  revalidateComboPaths();

  return {
    success: true,
    comboId,
    storageMode: "local",
    message: `Saved "${title}" with ${normalizedItems.length} pinned item(s).`,
  };
}

export async function toggleShringarComboStatusAction(
  comboId: string,
  isActive: boolean
): Promise<{ success?: boolean; error?: string }> {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (isSupabaseConfigured() && !auth.isDemo) {
    const db = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
    const { error } = await (db as any)
      .from("shringar_combos")
      .update({ is_active: Boolean(isActive), updated_at: new Date().toISOString() })
      .eq("id", comboId);

    if (!error) {
      revalidateComboPaths();
      return { success: true };
    }
    if (!isCombosTableMissingError(error)) {
      return { error: `Failed to update status: ${error.message}` };
    }
  }

  const existing = readLocalShringarCombos();
  const updated = existing.map((c) =>
    c.id === comboId ? { ...c, is_active: Boolean(isActive), updated_at: new Date().toISOString() } : c
  );
  writeLocalShringarCombos(updated);
  revalidateComboPaths();
  return { success: true };
}

export async function deleteShringarComboAction(
  comboId: string
): Promise<{ success?: boolean; error?: string }> {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (isSupabaseConfigured() && !auth.isDemo) {
    const db = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
    const { error } = await (db as any)
      .from("shringar_combos")
      .delete()
      .eq("id", comboId);

    if (!error) {
      revalidateComboPaths();
      return { success: true };
    }
    if (!isCombosTableMissingError(error)) {
      return { error: `Failed to delete combo: ${error.message}` };
    }
  }

  const existing = readLocalShringarCombos();
  writeLocalShringarCombos(existing.filter((c) => c.id !== comboId));
  revalidateComboPaths();
  return { success: true };
}

export async function reorderShringarCombosAction(
  orderedIds: string[]
): Promise<{ success?: boolean; error?: string }> {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return { error: "Invalid ordering list." };
  }

  if (isSupabaseConfigured() && !auth.isDemo) {
    const db = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
    let tableMissing = false;
    for (let i = 0; i < orderedIds.length; i++) {
      const { error } = await (db as any)
        .from("shringar_combos")
        .update({ display_order: i + 1, updated_at: new Date().toISOString() })
        .eq("id", orderedIds[i]);

      if (error) {
        if (isCombosTableMissingError(error)) {
          tableMissing = true;
          break;
        }
        return { error: `Failed to reorder combos: ${error.message}` };
      }
    }
    if (!tableMissing) {
      revalidateComboPaths();
      return { success: true };
    }
  }

  const existing = readLocalShringarCombos();
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
  const updated = existing.map((c) => ({
    ...c,
    display_order: orderMap.get(c.id) ?? c.display_order,
  }));
  writeLocalShringarCombos(updated);
  revalidateComboPaths();
  return { success: true };
}
