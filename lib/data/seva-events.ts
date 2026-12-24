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
    campaign_url: row.campaign_url ? String(row.campaign_url) : null,
    campaign_label: row.campaign_label ? String(row.campaign_label) : null,
    is_featured: Boolean(row.is_featured),
    is_published: row.is_published !== false,
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

const FALLBACK_2027_SEVA_EVENTS: SevaEvent[] = [
  { id: "2027-01-15-makar-sankranti", title: "Makar Sankranti", event_date: "2027-01-15", end_date: "2027-01-15", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-02-11-vasant-panchami", title: "Vasant Panchami / Saraswati Puja", event_date: "2027-02-11", end_date: "2027-02-11", event_type: "puja", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-03-06-maha-shivaratri", title: "Maha Shivaratri", event_date: "2027-03-06", end_date: "2027-03-06", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-03-21-holika-dahan", title: "Holika Dahan", event_date: "2027-03-21", end_date: "2027-03-21", event_type: "utsav", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-03-22-holi", title: "Holi (Rangwali Holi / Dol Purnima)", event_date: "2027-03-22", end_date: "2027-03-22", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: true, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-04-07-chaitra-navratri", title: "Chaitra Navratri Begins", event_date: "2027-04-07", end_date: "2027-04-07", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-04-14-baisakhi", title: "Baisakhi / Pohela Boishakh", event_date: "2027-04-14", end_date: "2027-04-14", event_type: "utsav", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-04-15-rama-navami", title: "Rama Navami", event_date: "2027-04-15", end_date: "2027-04-15", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-04-20-hanuman-jayanti", title: "Hanuman Jayanti", event_date: "2027-04-20", end_date: "2027-04-20", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-05-09-akshaya-tritiya", title: "Akshaya Tritiya", event_date: "2027-05-09", end_date: "2027-05-09", event_type: "puja", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-06-14-nirjala-ekadashi", title: "Nirjala Ekadashi", event_date: "2027-06-14", end_date: "2027-06-14", event_type: "ekadashi", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-07-05-rath-yatra", title: "Jagannath Rath Yatra", event_date: "2027-07-05", end_date: "2027-07-05", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-07-14-devshayani-ekadashi", title: "Devshayani Ekadashi", event_date: "2027-07-14", end_date: "2027-07-14", event_type: "ekadashi", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-07-18-guru-purnima", title: "Guru Purnima", event_date: "2027-07-18", end_date: "2027-07-18", event_type: "puja", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-08-17-raksha-bandhan", title: "Raksha Bandhan", event_date: "2027-08-17", end_date: "2027-08-17", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-08-25-krishna-janmashtami", title: "Krishna Janmashtami", event_date: "2027-08-25", end_date: "2027-08-25", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: true, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-09-04-ganesh-chaturthi", title: "Ganesh Chaturthi", event_date: "2027-09-04", end_date: "2027-09-04", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-09-16-pitru-paksha", title: "Pitru Paksha (Ends with Sarva Pitru Amavasya on Sep 29)", event_date: "2027-09-16", end_date: "2027-09-29", event_type: "puja", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-09-30-sharad-navratri", title: "Sharad Navratri Begins / Mahalaya Amavasya", event_date: "2027-09-30", end_date: "2027-09-30", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-07-durga-ashtami", title: "Durga Ashtami", event_date: "2027-10-07", end_date: "2027-10-07", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: true, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-08-maha-navami", title: "Maha Navami", event_date: "2027-10-08", end_date: "2027-10-08", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-09-dussehra", title: "Dussehra / Vijayadashami", event_date: "2027-10-09", end_date: "2027-10-09", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-14-sharad-purnima", title: "Sharad Purnima / Kojagari Lakshmi Puja", event_date: "2027-10-14", end_date: "2027-10-14", event_type: "puja", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-18-karwa-chauth", title: "Karwa Chauth", event_date: "2027-10-18", end_date: "2027-10-18", event_type: "puja", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-27-dhanteras", title: "Dhanteras", event_date: "2027-10-27", end_date: "2027-10-27", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-29-diwali", title: "Diwali / Kali Puja / Lakshmi Puja", event_date: "2027-10-29", end_date: "2027-10-29", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: true, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-30-govardhan-puja", title: "Govardhan Puja", event_date: "2027-10-30", end_date: "2027-10-30", event_type: "major_festival", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-10-31-bhai-dooj", title: "Bhai Dooj / Bhai Phonta", event_date: "2027-10-31", end_date: "2027-10-31", event_type: "utsav", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
  { id: "2027-11-02-chhath-puja", title: "Chhath Puja (Main Sandhya Arghya on Nov 4)", event_date: "2027-11-02", end_date: "2027-11-05", event_type: "puja", short_note: null, discount_label: null, discount_code: null, offer_valid_until: null, linked_collection_slug: null, is_featured: false, is_published: true, created_at: "2027-01-01T00:00:00.000Z" },
];

export async function getPublishedSevaEvents(): Promise<SevaEvent[]> {
  if (!isSupabaseConfigured) return FALLBACK_2027_SEVA_EVENTS;
  try {
    const supabase = await createClient();
    const primary = await supabase
      .from("seva_events")
      .select(
        "id, title, event_date, end_date, event_type, short_note, discount_label, discount_code, offer_valid_until, linked_collection_slug, campaign_url, campaign_label, is_featured, is_published, created_at"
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
      return FALLBACK_2027_SEVA_EVENTS;
    }

    const mapped = (data || []).map(mapSevaEventRow);
    return mapped.length > 0 ? mapped : FALLBACK_2027_SEVA_EVENTS;
  } catch (err) {
    console.error("[getPublishedSevaEvents] unexpected error:", err);
    return FALLBACK_2027_SEVA_EVENTS;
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

    const primary = await client
      .from("seva_events")
      .select(
        "id, title, event_date, end_date, event_type, short_note, discount_label, discount_code, offer_valid_until, linked_collection_slug, campaign_url, campaign_label, is_featured, is_published, created_at"
      )
      .order("event_date", { ascending: true });

    let data: any[] | null = primary.data;
    let error = primary.error;

    if (error && String(error.code) === "42703") {
      const fallback = await client
        .from("seva_events")
        .select("*")
        .order("event_date", { ascending: true });
      data = fallback.data;
      error = fallback.error;
    }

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
