export type SevaEventType =
  | "ekadashi"
  | "major_festival"
  | "puja"
  | "utsav"
  | "seasonal";

export interface SevaEvent {
  id: string;
  title: string;
  event_date: string;
  end_date: string | null;
  event_type: SevaEventType;
  short_note: string | null;
  discount_label: string | null;
  discount_code: string | null;
  offer_valid_until: string | null;
  linked_collection_slug: string | null;
  is_featured: boolean;
  is_published: boolean;
  created_at: string;
}

export interface SevaEventQueryError {
  code?: string;
  message: string;
  details?: string;
}

export const SEVA_EVENT_TYPES: { value: SevaEventType; label: string }[] = [
  { value: "ekadashi", label: "Ekadashi" },
  { value: "major_festival", label: "Major Festival" },
  { value: "puja", label: "Puja" },
  { value: "utsav", label: "Utsav" },
  { value: "seasonal", label: "Seasonal" },
];

export function getSevaEventTypeLabel(type: string): string {
  return SEVA_EVENT_TYPES.find((t) => t.value === type)?.label || "Utsav";
}

export function resolveEventShopHref(linkedCollectionSlug?: string | null): string {
  const raw = (linkedCollectionSlug || "").trim();
  if (!raw) return "/shop";
  if (raw.startsWith("/products?")) {
    return `/shop?${raw.slice("/products?".length)}`;
  }
  if (raw.startsWith("/")) return raw;
  return `/collections/${encodeURIComponent(raw)}`;
}
