"use server";

import { revalidatePath } from "next/cache";
import { verifyAdminCaller } from "@/lib/auth/admin";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import type { SevaEventType } from "@/lib/data/seva-events";

export interface SaveSevaEventInput {
  id?: string;
  title: string;
  event_date: string;
  end_date?: string | null;
  event_type: SevaEventType;
  short_note?: string | null;
  discount_label?: string | null;
  discount_code?: string | null;
  offer_valid_until?: string | null;
  linked_collection_slug?: string | null;
  campaign_url?: string | null;
  campaign_label?: string | null;
  is_featured?: boolean;
  is_published?: boolean;
}

const VALID_TYPES = new Set<SevaEventType>([
  "ekadashi",
  "major_festival",
  "puja",
  "utsav",
  "seasonal",
]);

function revalidateSevaPaths() {
  revalidatePath("/");
  revalidatePath("/seva-calendar");
  revalidatePath("/admin/seva-calendar");
}

function normalizeRecord(input: SaveSevaEventInput) {
  const eventType = VALID_TYPES.has(input.event_type)
    ? input.event_type
    : "utsav";

  return {
    title: input.title.trim(),
    event_date: input.event_date.trim(),
    end_date: input.end_date?.trim() || null,
    event_type: eventType,
    short_note: input.short_note?.trim() || null,
    discount_label: input.discount_label?.trim() || null,
    discount_code: input.discount_code?.trim().toUpperCase() || null,
    offer_valid_until: input.offer_valid_until?.trim() || null,
    linked_collection_slug: input.linked_collection_slug?.trim() || null,
    campaign_url: input.campaign_url?.trim() || null,
    campaign_label: input.campaign_label?.trim() || null,
    is_featured: Boolean(input.is_featured),
    is_published: input.is_published !== false,
  };
}

export async function saveSevaEventAction(input: SaveSevaEventInput) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Unauthorized" };
  }

  if (!input.title?.trim()) {
    return { error: "Event title is required." };
  }
  if (!input.event_date?.trim()) {
    return { error: "Event date is required." };
  }

  const client = isSupabaseServiceConfigured()
    ? createServiceClient()
    : auth.supabase;

  const record = normalizeRecord(input);

  if (input.id) {
    const { data, error } = await client
      .from("seva_events")
      .update(record)
      .eq("id", input.id)
      .select("*")
      .single();

    if (error) {
      if (String(error.code) === "42703") {
        return {
          error:
            "Campaign columns (campaign_url / campaign_label) are missing in Supabase (42703). Run supabase/migrations/add_seva_event_campaign_fields.sql in your Supabase SQL Editor.",
        };
      }
      return { error: `${error.message}${error.code ? ` (${error.code})` : ""}` };
    }
    revalidateSevaPaths();
    return { event: data, error: null };
  }

  const { data, error } = await client
    .from("seva_events")
    .insert(record)
    .select("*")
    .single();

  if (error) {
    if (String(error.code) === "42703") {
      return {
        error:
          "Campaign columns (campaign_url / campaign_label) are missing in Supabase (42703). Run supabase/migrations/add_seva_event_campaign_fields.sql in your Supabase SQL Editor.",
      };
    }
    return { error: `${error.message}${error.code ? ` (${error.code})` : ""}` };
  }

  revalidateSevaPaths();
  return { event: data, error: null };
}

export async function bulkImportSevaEventsAction(rows: SaveSevaEventInput[]) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { insertedCount: 0, error: auth.error || "Unauthorized" };
  }

  const validRows = rows
    .filter((r) => r.title?.trim() && r.event_date?.trim())
    .map(normalizeRecord);

  if (validRows.length === 0) {
    return { insertedCount: 0, error: "No valid rows found to import." };
  }

  const client = isSupabaseServiceConfigured()
    ? createServiceClient()
    : auth.supabase;

  const { data, error } = await client
    .from("seva_events")
    .insert(validRows)
    .select("*");

  if (error) {
    return {
      insertedCount: 0,
      error: `${error.message}${error.code ? ` (${error.code})` : ""}`,
    };
  }

  revalidateSevaPaths();
  return { insertedCount: data?.length || validRows.length, events: data || [], error: null };
}

export async function toggleSevaEventPublishedAction(id: string, isPublished: boolean) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Unauthorized" };
  }

  const client = isSupabaseServiceConfigured()
    ? createServiceClient()
    : auth.supabase;

  const { error } = await client
    .from("seva_events")
    .update({ is_published: isPublished })
    .eq("id", id);

  if (error) {
    return { error: error.message };
  }

  revalidateSevaPaths();
  return { error: null };
}

export async function deleteSevaEventAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Unauthorized" };
  }

  const client = isSupabaseServiceConfigured()
    ? createServiceClient()
    : auth.supabase;

  const { error } = await client
    .from("seva_events")
    .delete()
    .eq("id", id);

  if (error) {
    return { error: error.message };
  }

  revalidateSevaPaths();
  return { error: null };
}
