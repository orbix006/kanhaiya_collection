"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  SEVA_EVENT_TYPES,
  getSevaEventTypeLabel,
  type SevaEvent,
  type SevaEventQueryError,
  type SevaEventType,
} from "@/lib/data/seva-events-types";
import {
  bulkImportSevaEventsAction,
  deleteSevaEventAction,
  saveSevaEventAction,
  toggleSevaEventPublishedAction,
  type SaveSevaEventInput,
} from "@/app/(admin)/admin/seva-calendar/actions";

interface AdminCampaignOption {
  id: string;
  name: string;
  is_active: boolean;
  href: string;
}

interface SevaCalendarManagerProps {
  initialEvents: SevaEvent[];
  campaigns?: AdminCampaignOption[];
  tableMissing?: boolean;
  queryError?: SevaEventQueryError | null;
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const SAMPLE_CSV = `title,event_date,end_date,event_type,short_note,discount_label,discount_code,offer_valid_until,linked_collection_slug,is_featured
Pausha Putrada Ekadashi,2027-12-20,,ekadashi,Yellow silk or saffron poshak with tulsi mala,10% OFF,EKADASHI10,2027-12-20,/shop?category=poshak,false
Makar Sankranti Utsav,2027-01-14,,utsav,Warm velvet poshak & til-gur bhog thali,15% OFF,SANKRANTI15,2027-01-15,/shop?category=poshak,true
Basant Panchami Shringar,2027-02-11,,major_festival,Bright marigold yellow zari poshak & bansuri,Free Mukut,BASANTMUKUT,2027-02-12,/shop?category=sringar,true
Shri Krishna Janmashtami,2027-08-25,2027-08-26,major_festival,Royal peacock mukut & midnight abhishek shringar,20% Off Pre-Order,KANHA20,2027-08-26,/collections/janmashtami,true`;

interface ParsedCsvRow {
  rowIndex: number;
  data: SaveSevaEventInput;
  error: string | null;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeEventType(raw: string): SevaEventType {
  const val = raw.trim().toLowerCase().replace(/\s+/g, "_");
  if (
    val === "ekadashi" ||
    val === "major_festival" ||
    val === "puja" ||
    val === "utsav" ||
    val === "seasonal"
  ) {
    return val;
  }
  if (val.includes("festival")) return "major_festival";
  if (val.includes("ekadashi")) return "ekadashi";
  if (val.includes("puja")) return "puja";
  if (val.includes("season")) return "seasonal";
  return "utsav";
}

function parseBulkCsv(text: string): ParsedCsvRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.includes("title") || firstCols.includes("event_date");

  const headers = hasHeader
    ? firstCols
    : [
        "title",
        "event_date",
        "end_date",
        "event_type",
        "short_note",
        "discount_label",
        "discount_code",
        "offer_valid_until",
        "linked_collection_slug",
        "is_featured",
      ];

  const startIdx = hasHeader ? 1 : 0;
  const parsed: ParsedCsvRow[] = [];

  for (let i = startIdx; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const get = (key: string) => {
      const idx = headers.indexOf(key);
      return idx >= 0 ? (cols[idx] ?? "").trim() : "";
    };

    const title = get("title");
    const event_date = get("event_date");
    const end_date = get("end_date") || null;
    const event_type = normalizeEventType(get("event_type") || "utsav");
    const short_note = get("short_note") || null;
    const discount_label = get("discount_label") || null;
    const discount_code = get("discount_code") || null;
    const offer_valid_until = get("offer_valid_until") || null;
    const linked_collection_slug = get("linked_collection_slug") || null;
    const featuredRaw = get("is_featured").toLowerCase();
    const is_featured =
      featuredRaw === "true" || featuredRaw === "1" || featuredRaw === "yes";

    let error: string | null = null;
    if (!title) error = "Missing title";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(event_date)) {
      error = "Invalid event_date (use YYYY-MM-DD)";
    } else if (end_date && !/^\d{4}-\d{2}-\d{2}$/.test(end_date)) {
      error = "Invalid end_date (use YYYY-MM-DD)";
    }

    parsed.push({
      rowIndex: i + 1,
      data: {
        title,
        event_date,
        end_date,
        event_type,
        short_note,
        discount_label,
        discount_code,
        offer_valid_until,
        linked_collection_slug,
        is_featured,
        is_published: true,
      },
      error,
    });
  }

  return parsed;
}

const EMPTY_FORM: SaveSevaEventInput = {
  title: "",
  event_date: "",
  end_date: "",
  event_type: "ekadashi",
  short_note: "",
  discount_label: "",
  discount_code: "",
  offer_valid_until: "",
  linked_collection_slug: "",
  campaign_url: "",
  campaign_label: "",
  is_featured: false,
  is_published: true,
};

export function SevaCalendarManager({
  initialEvents,
  campaigns = [],
  tableMissing = false,
  queryError = null,
}: SevaCalendarManagerProps) {
  const [events, setEvents] = useState<SevaEvent[]>(initialEvents);
  const [form, setForm] = useState<SaveSevaEventInput>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Bulk CSV state
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [importingCsv, setImportingCsv] = useState(false);

  // Filters
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const parsedCsvRows = useMemo(() => parseBulkCsv(csvText), [csvText]);
  const validCsvRows = useMemo(
    () => parsedCsvRows.filter((r) => !r.error).map((r) => r.data),
    [parsedCsvRows]
  );

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const ev of events) {
      if (ev.event_date?.length >= 4) years.add(ev.event_date.slice(0, 4));
    }
    return Array.from(years).sort();
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events
      .filter((ev) => {
        if (yearFilter !== "all" && !ev.event_date.startsWith(yearFilter)) {
          return false;
        }
        if (monthFilter !== "all") {
          const m = Number(ev.event_date.slice(5, 7));
          if (m !== Number(monthFilter)) return false;
        }
        if (typeFilter !== "all" && ev.event_type !== typeFilter) {
          return false;
        }
        if (
          q &&
          !ev.title.toLowerCase().includes(q) &&
          !(ev.short_note || "").toLowerCase().includes(q) &&
          !(ev.discount_code || "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.event_date.localeCompare(b.event_date));
  }, [events, yearFilter, monthFilter, typeFilter, searchQuery]);

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setSaving(true);
    try {
      const res = await saveSevaEventAction({
        ...form,
        id: editingId || undefined,
      });
      if (res.error || !res.event) {
        setStatusMsg({
          type: "error",
          text: res.error || "Failed to save event.",
        });
      } else {
        const saved = res.event as SevaEvent;
        setEvents((prev) => {
          const exists = prev.some((item) => item.id === saved.id);
          const next = exists
            ? prev.map((item) => (item.id === saved.id ? saved : item))
            : [...prev, saved];
          return next.sort((a, b) => a.event_date.localeCompare(b.event_date));
        });
        setStatusMsg({
          type: "success",
          text: editingId
            ? `Updated "${saved.title}".`
            : `Added "${saved.title}" to Calendar.`,
        });
        setForm(EMPTY_FORM);
        setEditingId(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (ev: SevaEvent) => {
    setEditingId(ev.id);
    setForm({
      title: ev.title,
      event_date: ev.event_date,
      end_date: ev.end_date || "",
      event_type: ev.event_type,
      short_note: ev.short_note || "",
      discount_label: ev.discount_label || "",
      discount_code: ev.discount_code || "",
      offer_valid_until: ev.offer_valid_until || "",
      linked_collection_slug: ev.linked_collection_slug || "",
      campaign_url: ev.campaign_url || "",
      campaign_label: ev.campaign_label || "",
      is_featured: ev.is_featured,
      is_published: ev.is_published,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDuplicate = (ev: SevaEvent) => {
    setEditingId(null);
    setForm({
      title: ev.title,
      event_date: ev.event_date,
      end_date: ev.end_date || "",
      event_type: ev.event_type,
      short_note: ev.short_note || "",
      discount_label: ev.discount_label || "",
      discount_code: ev.discount_code || "",
      offer_valid_until: ev.offer_valid_until || "",
      linked_collection_slug: ev.linked_collection_slug || "",
      campaign_url: ev.campaign_url || "",
      campaign_label: ev.campaign_label || "",
      is_featured: ev.is_featured,
      is_published: ev.is_published,
    });
    setStatusMsg({
      type: "success",
      text: `Duplicated "${ev.title}" into the form — update the date and save.`,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleTogglePublished = async (ev: SevaEvent) => {
    const nextVal = !ev.is_published;
    setEvents((prev) =>
      prev.map((item) =>
        item.id === ev.id ? { ...item, is_published: nextVal } : item
      )
    );
    const res = await toggleSevaEventPublishedAction(ev.id, nextVal);
    if (res.error) {
      setEvents((prev) =>
        prev.map((item) =>
          item.id === ev.id ? { ...item, is_published: !nextVal } : item
        )
      );
      setStatusMsg({ type: "error", text: res.error });
    }
  };

  const handleDelete = async (ev: SevaEvent) => {
    if (!window.confirm(`Delete "${ev.title}" (${ev.event_date})?`)) return;
    const res = await deleteSevaEventAction(ev.id);
    if (res.error) {
      setStatusMsg({ type: "error", text: res.error });
      return;
    }
    setEvents((prev) => prev.filter((item) => item.id !== ev.id));
    setStatusMsg({ type: "success", text: `Deleted "${ev.title}".` });
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "seva-calendar-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || "");
      setCsvText(content);
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (validCsvRows.length === 0) return;
    setImportingCsv(true);
    setStatusMsg(null);
    try {
      const res = await bulkImportSevaEventsAction(validCsvRows);
      if (res.error) {
        setStatusMsg({ type: "error", text: res.error });
      } else {
        const inserted = (res.events || []) as SevaEvent[];
        setEvents((prev) =>
          [...prev, ...inserted].sort((a, b) =>
            a.event_date.localeCompare(b.event_date)
          )
        );
        setCsvText("");
        setShowCsvPanel(false);
        setStatusMsg({
          type: "success",
          text: `Imported ${res.insertedCount} events into Calendar.`,
        });
      }
    } finally {
      setImportingCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      {(tableMissing || queryError) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 text-xs sm:text-sm space-y-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">
                {tableMissing
                  ? "Supabase table `public.seva_events` not found yet."
                  : "Supabase query error on `seva_events`:"}
              </p>
              {queryError && (
                <p className="font-mono text-xs text-amber-900">
                  {queryError.code ? `[${queryError.code}] ` : ""}
                  {queryError.message}
                  {queryError.details ? ` — ${queryError.details}` : ""}
                </p>
              )}
              <p className="text-xs text-amber-900">
                Run{" "}
                <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono">
                  supabase/migrations/add_seva_events.sql
                </code>{" "}
                in your Supabase SQL Editor, then refresh this page.
              </p>
            </div>
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            statusMsg.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {statusMsg.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Top Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          Total Events: <strong className="text-foreground">{events.length}</strong>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold hover:bg-muted transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Sample CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCsvPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3.5 py-2 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>{showCsvPanel ? "Hide Bulk CSV Import" : "Bulk CSV / Paste Import"}</span>
          </button>
        </div>
      </div>

      {/* Bulk CSV Import Panel */}
      {showCsvPanel && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <UploadCloud className="h-4 w-4 text-primary" />
                <span>Bulk Upload Full-Year Events (CSV)</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Columns:{" "}
                <code className="font-mono text-[11px]">
                  title,event_date,end_date,event_type,short_note,discount_label,discount_code,offer_valid_until,linked_collection_slug,is_featured
                </code>
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-muted">
              <UploadCloud className="h-3.5 w-3.5" />
              <span>Choose .CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={6}
            placeholder="Paste CSV rows here (with or without header row)..."
            className="w-full rounded-xl border border-border bg-background p-3 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/40"
          />

          {parsedCsvRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span>
                  Parsed <strong>{parsedCsvRows.length}</strong> rows —{" "}
                  <strong className="text-emerald-700">
                    {validCsvRows.length} valid
                  </strong>
                  ,{" "}
                  <strong className="text-red-600">
                    {parsedCsvRows.length - validCsvRows.length} with errors
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={importingCsv || validCsvRows.length === 0}
                  onClick={handleImportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {importingCsv ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Import {validCsvRows.length} Valid Events</span>
                </button>
              </div>

              <div className="max-h-56 overflow-auto rounded-xl border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/60 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Discount</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {parsedCsvRows.map((row) => (
                      <tr key={row.rowIndex}>
                        <td className="px-3 py-1.5 font-mono">{row.rowIndex}</td>
                        <td className="px-3 py-1.5 font-medium">{row.data.title || "—"}</td>
                        <td className="px-3 py-1.5 font-mono">{row.data.event_date || "—"}</td>
                        <td className="px-3 py-1.5">{getSevaEventTypeLabel(row.data.event_type)}</td>
                        <td className="px-3 py-1.5">
                          {row.data.discount_label || "—"}
                          {row.data.discount_code ? ` (${row.data.discount_code})` : ""}
                        </td>
                        <td className="px-3 py-1.5">
                          {row.error ? (
                            <span className="text-red-600 font-semibold">{row.error}</span>
                          ) : (
                            <span className="text-emerald-700 font-semibold">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Single Event Form */}
      <form
        onSubmit={handleSaveSingle}
        className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-xs"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            <span>{editingId ? "Edit Seva Event" : "Add Single Event"}</span>
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Event Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Mokshada Ekadashi, Janmashtami"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Event Date *</label>
            <input
              type="date"
              required
              value={form.event_date}
              onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">End Date (Optional)</label>
            <input
              type="date"
              value={form.end_date || ""}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Event Type *</label>
            <select
              value={form.event_type}
              onChange={(e) =>
                setForm({ ...form, event_type: e.target.value as SevaEventType })
              }
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            >
              {SEVA_EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Discount Label</label>
            <input
              type="text"
              value={form.discount_label || ""}
              onChange={(e) => setForm({ ...form, discount_label: e.target.value })}
              placeholder="e.g., 15% OFF, Free Mukut"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Coupon Code</label>
            <input
              type="text"
              value={form.discount_code || ""}
              onChange={(e) => setForm({ ...form, discount_code: e.target.value })}
              placeholder="e.g., UTSAV15"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Offer Valid Until</label>
            <input
              type="date"
              value={form.offer_valid_until || ""}
              onChange={(e) => setForm({ ...form, offer_valid_until: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">
              Short Note / Shringar Color Tip
            </label>
            <input
              type="text"
              value={form.short_note || ""}
              onChange={(e) => setForm({ ...form, short_note: e.target.value })}
              placeholder="e.g., Yellow silk poshak with tulsi mala & butter-mishri bhog"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">
              Linked Collection / Category URL or Slug
            </label>
            <input
              type="text"
              value={form.linked_collection_slug || ""}
              onChange={(e) =>
                setForm({ ...form, linked_collection_slug: e.target.value })
              }
              placeholder="e.g., /shop?category=poshak or janmashtami"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Select Festive Campaign
            </label>
            <select
              value={form.campaign_url || ""}
              onChange={(e) => {
                const nextUrl = e.target.value;
                const matched = campaigns.find((c) => c.href === nextUrl);
                const shouldPrefillLabel =
                  Boolean(nextUrl) && !(form.campaign_label || "").trim() && matched;
                setForm({
                  ...form,
                  campaign_url: nextUrl,
                  ...(shouldPrefillLabel
                    ? { campaign_label: `Explore ${matched.name}` }
                    : {}),
                });
              }}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            >
              <option value="">— No Festive Campaign —</option>
              {campaigns.length === 0 ? (
                <option value="" disabled>
                  No campaigns created yet
                </option>
              ) : (
                campaigns.map((c) => (
                  <option key={c.id} value={c.href}>
                    {c.name}
                    {!c.is_active ? " (Inactive)" : ""} ({c.href})
                  </option>
                ))
              )}
              {form.campaign_url &&
                !campaigns.some((c) => c.href === form.campaign_url) && (
                  <option value={form.campaign_url}>
                    Custom URL: {form.campaign_url}
                  </option>
                )}
            </select>
            {campaigns.length === 0 && (
              <Link
                href="/admin/cms/homepage?tab=offers"
                className="inline-block mt-1 text-[11px] font-medium text-primary underline underline-offset-2"
              >
                Create a campaign in Admin →
              </Link>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Campaign Button Label (Optional)
            </label>
            <input
              type="text"
              value={form.campaign_label || ""}
              onChange={(e) => setForm({ ...form, campaign_label: e.target.value })}
              placeholder="e.g., Shop Vasant Panchami"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
            />
          </div>

          <p className="sm:col-span-2 text-[11px] text-muted-foreground -mt-2">
            When set, clicking this event&apos;s campaign button on /seva-calendar redirects visitors directly here.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.is_featured)}
                onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                className="rounded border-border"
              />
              <span className="flex items-center gap-1">
                <Star className="h-3.5 w-3.5 text-amber-600" />
                Featured Event
              </span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_published !== false}
                onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                className="rounded border-border"
              />
              <span>Published on Storefront</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground px-5 py-2.5 text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{editingId ? "Update Event" : "Save Event"}</span>
          </button>
        </div>
      </form>

      {/* Filter & Event List */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            <span>Scheduled Events ({filteredEvents.length})</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, note, code..."
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs w-44"
            />
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Years</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Months</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1)}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Types</option>
              {SEVA_EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs sm:text-sm text-muted-foreground">
            No events match the current filters. Add an event above or import a CSV.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredEvents.map((ev) => (
              <div
                key={ev.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-muted text-foreground">
                      {ev.event_date}
                      {ev.end_date ? ` → ${ev.end_date}` : ""}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      {getSevaEventTypeLabel(ev.event_type)}
                    </span>
                    {ev.is_featured && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        <Sparkles className="h-3 w-3" />
                        Featured
                      </span>
                    )}
                    {!ev.is_published && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-stone-200 text-stone-700">
                        Draft
                      </span>
                    )}
                    {ev.discount_label && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        {ev.discount_label}
                        {ev.discount_code ? ` · ${ev.discount_code}` : ""}
                      </span>
                    )}
                    {ev.campaign_url && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Campaign Linked
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-foreground truncate">
                    {ev.title}
                  </p>
                  {ev.short_note && (
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {ev.short_note}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEdit(ev)}
                    title="Edit"
                    className="p-2 rounded-lg border border-border hover:bg-muted cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(ev)}
                    title="Duplicate into form"
                    className="p-2 rounded-lg border border-border hover:bg-muted cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePublished(ev)}
                    title={ev.is_published ? "Unpublish" : "Publish"}
                    className="p-2 rounded-lg border border-border hover:bg-muted cursor-pointer"
                  >
                    {ev.is_published ? (
                      <Eye className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(ev)}
                    title="Delete"
                    className="p-2 rounded-lg border border-border text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
