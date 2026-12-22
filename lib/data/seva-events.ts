import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import {
  SEVA_EVENT_TYPES,
  getSevaEventTypeLabel,
  resolveEventShopHref,
  type SevaEvent,
  type SevaEventQueryError,
  type SevaEventType,
} from "./seva-events-types";

export {
  SEVA_EVENT_TYPES,
  getSevaEventTypeLabel,
  resolveEventShopHref,
  type SevaEvent,
  type SevaEventQueryError,
  type SevaEventType,
};

function isSevaTableMissingError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || "");
  const msg = String(error.message || "").toLowerCase();
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    (msg.includes("relation") && msg.includes("does not exist")) ||
    (msg.includes("could not find the table") && msg.includes("seva_events"))
  );
}

function mapSevaEventRow(row: any): SevaEvent {
  const validType = SEVA_EVENT_TYPES.some((t) => t.value === row.event_type)
    ? (row.event_type as SevaEventType)
    : "utsav";

  return {
    id: String(row.id),
    title: String(row.title || ""),
    event_date: String(row.event_date || ""),
    end_date: row.end_date ? String(row.end_date) : null,
    event_type: validType,
    short_note: row.short_note ? String(row.short_note) : null,
    discount_label: row.discount_label ? String(row.discount_label) : null,
    discount_code: row.discount_code ? String(row.discount_code) : null,
    offer_valid_until: row.offer_valid_until ? String(row.offer_valid_until) : null,
    linked_collection_slug: row.linked_collection_slug
      ? String(row.linked_collection_slug)
      : null,
    is_featured: Boolean(row.is_featured),
    is_published: row.is_published !== false,
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

export async function getPublishedSevaEvents(): Promise<SevaEvent[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const primary = await supabase
      .from("seva_events")
      .select(
        "id, title, event_date, end_date, event_type, short_note, discount_label, discount_code, offer_valid_until, linked_collection_slug, is_featured, is_published, created_at"
      )
      .eq("is_published", true)
      .order("event_date", { ascending: true });

    let data: any[] | null = primary.data;
    let error = primary.error;

    if (error && String(error.code) === "42703") {
      const fallback = await supabase
        .from("seva_events")
        .select("*")
        .order("event_date", { ascending: true });
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      if (!isSevaTableMissingError(error)) {
        console.error("[getPublishedSevaEvents] Supabase query failed:", {
          code: error.code,
          message: error.message,
        });
      }
      return [];
    }

    return (data || []).map(mapSevaEventRow);
  } catch (err) {
    console.error("[getPublishedSevaEvents] unexpected error:", err);
    return [];
  }
}

export async function getAllSevaEventsAdmin(): Promise<{
  events: SevaEvent[];
  tableMissing: boolean;
  queryError: SevaEventQueryError | null;
}> {
  if (!isSupabaseConfigured) {
    return {
      events: [],
      tableMissing: false,
      queryError: { message: "Supabase is not configured." },
    };
  }

  try {
    const client = isSupabaseServiceConfigured()
      ? createServiceClient()
      : await createClient();

    const { data, error } = await client
      .from("seva_events")
      .select(
        "id, title, event_date, end_date, event_type, short_note, discount_label, discount_code, offer_valid_until, linked_collection_slug, is_featured, is_published, created_at"
      )
      .order("event_date", { ascending: true });

    if (error) {
      const missing = isSevaTableMissingError(error);
      return {
        events: [],
        tableMissing: missing,
        queryError: {
          code: error.code ? String(error.code) : undefined,
          message: String(error.message || "Query failed"),
          details: error.details ? String(error.details) : undefined,
        },
      };
    }

    return {
      events: (data || []).map(mapSevaEventRow),
      tableMissing: false,
      queryError: null,
    };
  } catch (err: any) {
    return {
      events: [],
      tableMissing: false,
      queryError: { message: err?.message || "Unexpected error fetching seva_events" },
    };
  }
}
