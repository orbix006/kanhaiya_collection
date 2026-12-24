"use client";

import React, { useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Crosshair,
  Edit2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { Product } from "@/lib/store";
import type { ShringarCombo, ShringarComboQueryError } from "@/lib/data/shringar-combos";
import { ImageUploader } from "@/components/ui/image-uploader";
import {
  deleteShringarComboAction,
  reorderShringarCombosAction,
  saveShringarComboAction,
  toggleShringarComboStatusAction,
} from "@/app/(admin)/admin/combos/actions";

interface DraftComboItem {
  localId: string;
  product_id: string;
  custom_label: string;
  size_info: string;
  hotspot_x: number;
  hotspot_y: number;
}

interface ComboBuilderManagerProps {
  initialCombos: ShringarCombo[];
  products: Product[];
  storageMode: "supabase" | "local";
  tableMissing: boolean;
  queryError?: ShringarComboQueryError | null;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function resolveProductThumb(product: Product): string | null {
  if (product.image_url) return product.image_url;
  const imgs = Array.isArray(product.images) ? product.images : [];
  const primary = imgs.find((i) => i.is_primary) || imgs[0];
  return primary?.image_url || null;
}

export function ComboBuilderManager({
  initialCombos,
  products,
  storageMode,
  tableMissing,
  queryError = null,
}: ComboBuilderManagerProps) {
  const [combos, setCombos] = useState<ShringarCombo[]>(initialCombos);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Builder Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [displayOrder, setDisplayOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);
  const [draftItems, setDraftItems] = useState<DraftComboItem[]>([]);
  const [selectedPinLocalId, setSelectedPinLocalId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const filteredCatalogProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const activeOnly = products.filter((p) => p.is_active !== false);
    if (!q) return activeOnly.slice(0, 24);
    return activeOnly
      .filter((p) =>
        `${p.name} ${p.sku || ""} ${p.brand || ""}`.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [products, productSearch]);

  const draftTotalPrice = useMemo(() => {
    return draftItems.reduce((sum, item) => {
      const prod = productMap.get(item.product_id);
      return sum + Number(prod?.base_price || 0);
    }, 0);
  }, [draftItems, productMap]);

  const openCreateModal = () => {
    setEditingId(null);
    setTitle("");
    setSubtitle("");
    setImageUrl("");
    setImagePath(null);
    setDisplayOrder(combos.length + 1);
    setIsActive(true);
    setDraftItems([]);
    setSelectedPinLocalId(null);
    setProductSearch("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (combo: ShringarCombo) => {
    setEditingId(combo.id);
    setTitle(combo.title);
    setSubtitle(combo.subtitle || "");
    setImageUrl(combo.image_url);
    setImagePath(combo.image_path || null);
    setDisplayOrder(combo.display_order || 1);
    setIsActive(combo.is_active);
    const itemsCopy: DraftComboItem[] = combo.items.map((it, idx) => ({
      localId: it.id || `item_${idx}_${Date.now()}`,
      product_id: it.product_id,
      custom_label: it.custom_label || "",
      size_info: it.size_info || "",
      hotspot_x: Number(it.hotspot_x ?? 50),
      hotspot_y: Number(it.hotspot_y ?? 50),
    }));
    setDraftItems(itemsCopy);
    setSelectedPinLocalId(itemsCopy[0]?.localId || null);
    setProductSearch("");
    setFormError(null);
    setModalOpen(true);
  };

  const handleAddProductToDraft = (product: Product) => {
    if (draftItems.some((it) => it.product_id === product.id)) {
      const existing = draftItems.find((it) => it.product_id === product.id);
      if (existing) setSelectedPinLocalId(existing.localId);
      return;
    }

    const idx = draftItems.length;
    const defaultX = 28 + ((idx * 17) % 48);
    const defaultY = 24 + ((idx * 19) % 52);
    const localId = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const nextItem: DraftComboItem = {
      localId,
      product_id: product.id,
      custom_label: "",
      size_info: product.size_label || "",
      hotspot_x: defaultX,
      hotspot_y: defaultY,
    };

    setDraftItems((prev) => [...prev, nextItem]);
    setSelectedPinLocalId(localId);
  };

  const handleRemoveDraftItem = (localId: string) => {
    setDraftItems((prev) => {
      const next = prev.filter((it) => it.localId !== localId);
      if (selectedPinLocalId === localId) {
        setSelectedPinLocalId(next[0]?.localId || null);
      }
      return next;
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canvasRef.current || !selectedPinLocalId) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const clampedX = Math.round(Math.min(96, Math.max(4, rawX)) * 10) / 10;
    const clampedY = Math.round(Math.min(96, Math.max(4, rawY)) * 10) / 10;

    setDraftItems((prev) =>
      prev.map((it) =>
        it.localId === selectedPinLocalId
          ? { ...it, hotspot_x: clampedX, hotspot_y: clampedY }
          : it
      )
    );
  };

  const handleSaveCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError("Please enter a combo ensemble title.");
      return;
    }
    if (!imageUrl.trim()) {
      setFormError("Please upload the full Shringar lookbook ensemble image.");
      return;
    }
    if (draftItems.length === 0) {
      setFormError("Please add at least 1 product from your catalog to this combo.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await saveShringarComboAction({
        id: editingId || undefined,
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        image_url: imageUrl.trim(),
        image_path: imagePath,
        display_order: displayOrder,
        is_active: isActive,
        items: draftItems.map((it, idx) => ({
          product_id: it.product_id,
          custom_label: it.custom_label.trim() || null,
          size_info: it.size_info.trim() || null,
          hotspot_x: it.hotspot_x,
          hotspot_y: it.hotspot_y,
          display_order: idx + 1,
        })),
      });

      if (!res.success || !res.comboId) {
        setFormError(res.error || "Failed to save combo.");
        return;
      }

      const hydratedItems = draftItems
        .map((it, idx) => {
          const p = productMap.get(it.product_id);
          if (!p) return null;
          return {
            id: it.localId,
            combo_id: res.comboId!,
            product_id: it.product_id,
            custom_label: it.custom_label.trim() || null,
            size_info: it.size_info.trim() || null,
            hotspot_x: it.hotspot_x,
            hotspot_y: it.hotspot_y,
            display_order: idx + 1,
            product_name: p.name,
            product_slug: p.slug,
            product_price: Number(p.base_price || 0),
            product_compare_at_price: p.compare_at_price ?? null,
            product_image_url: resolveProductThumb(p),
            product_stock: Number(p.stock_quantity || 0),
            product_is_active: Boolean(p.is_active !== false),
            product_size_label: p.size_label || null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const savedCombo: ShringarCombo = {
        id: res.comboId,
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        image_url: imageUrl.trim(),
        image_path: imagePath,
        display_order: displayOrder,
        is_active: isActive,
        items: hydratedItems,
        total_price: hydratedItems.reduce((sum, x) => sum + x.product_price, 0),
      };

      setCombos((prev) => {
        const exists = prev.some((c) => c.id === savedCombo.id);
        const list = exists
          ? prev.map((c) => (c.id === savedCombo.id ? savedCombo : c))
          : [...prev, savedCombo];
        return [...list].sort((a, b) => a.display_order - b.display_order);
      });

      setModalOpen(false);
      showToast("success", res.message || "Shringar combo saved cleanly.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (combo: ShringarCombo) => {
    const nextState = !combo.is_active;
    const res = await toggleShringarComboStatusAction(combo.id, nextState);
    if (res.success) {
      setCombos((prev) =>
        prev.map((c) => (c.id === combo.id ? { ...c, is_active: nextState } : c))
      );
      showToast(
        "success",
        `"${combo.title}" is now ${nextState ? "live on homepage" : "hidden"}.`
      );
    } else {
      showToast("error", res.error || "Failed to update visibility.");
    }
  };

  const handleDelete = async (combo: ShringarCombo) => {
    const res = await deleteShringarComboAction(combo.id);
    if (res.success) {
      setCombos((prev) => prev.filter((c) => c.id !== combo.id));
      showToast("success", `Deleted "${combo.title}".`);
    } else {
      showToast("error", res.error || "Failed to delete combo.");
    }
  };

  const handleMove = async (comboId: string, dir: "up" | "down") => {
    const sorted = [...combos].sort((a, b) => a.display_order - b.display_order);
    const idx = sorted.findIndex((c) => c.id === comboId);
    if (idx < 0) return;
    if (dir === "up" && idx === 0) return;
    if (dir === "down" && idx === sorted.length - 1) return;

    const targetIdx = dir === "up" ? idx - 1 : idx + 1;
    const swap = sorted[idx];
    sorted[idx] = sorted[targetIdx];
    sorted[targetIdx] = swap;

    const orderedIds = sorted.map((c) => c.id);
    const res = await reorderShringarCombosAction(orderedIds);
    if (res.success) {
      setCombos(sorted.map((c, i) => ({ ...c, display_order: i + 1 })));
      showToast("success", "Combo order updated.");
    } else {
      showToast("error", res.error || "Failed to reorder combos.");
    }
  };

  const selectedPinItem = draftItems.find((it) => it.localId === selectedPinLocalId) || null;
  const selectedPinProduct = selectedPinItem ? productMap.get(selectedPinItem.product_id) : null;

  return (
    <div className="space-y-6 font-sans">
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[100] flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          <span>{toast.text}</span>
        </div>
      )}

      {tableMissing && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-950 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              Supabase tables <code>shringar_combos</code> &amp; <code>shringar_combo_items</code> not yet migrated
            </p>
            <p className="text-amber-900/90">
              Currently saving combos in local fallback storage (<code>data/shringar_combos.json</code>). Run{" "}
              <code>database/migrations/007_shringar_combos.sql</code> in Supabase SQL Editor to enable live Postgres storage &amp; RLS.
            </p>
          </div>
        </div>
      )}

      {!tableMissing && queryError && (
        <div className="rounded-2xl border border-destructive/35 bg-destructive/10 p-4 text-xs text-destructive flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              Supabase query error{queryError.code ? ` (${queryError.code})` : ""}: {queryError.message}
            </p>
            {queryError.hint && (
              <p className="text-destructive/90 font-mono text-[11px]">{queryError.hint}</p>
            )}
            <p className="text-destructive/85">
              If this is a permission error (<code>42501</code>), run{" "}
              <code>supabase/migrations/fix_shringar_combos_grants.sql</code> in Supabase SQL Editor.
            </p>
          </div>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-foreground">
            {combos.length} Curated Shringar {combos.length === 1 ? "Combo" : "Combos"}
          </p>
          <p className="text-xs text-muted-foreground">
            Storage: {storageMode === "supabase" ? "Supabase PostgreSQL (Live)" : "Local JSON Store (Dev Fallback)"}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-xs hover:bg-primary/90 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Create New Combo Look</span>
        </button>
      </div>

      {/* Empty State vs List */}
      {combos.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card/60 p-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-700">
            <Sparkles className="h-6 w-6" />
          </div>
          <h3 className="font-serif text-xl font-medium text-foreground">
            No Shringar Combos Created Yet
          </h3>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
            Upload a complete Thakur Ji lookbook photograph, attach individual catalog pieces (Poshak, Mukut, Mala, Bansuri), and click on the photo to place interactive hotspot pins.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-2 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:bg-primary/90 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Build First Lookbook Combo</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {combos.map((combo, index) => (
            <div
              key={combo.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xs"
            >
              <div className="relative aspect-[4/3] w-full bg-muted overflow-hidden">
                <Image
                  src={combo.image_url}
                  alt={combo.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  unoptimized
                  className="object-cover"
                />
                {combo.items.map((pin, pIdx) => (
                  <span
                    key={pin.id}
                    style={{ left: `${pin.hotspot_x}%`, top: `${pin.hotspot_y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-bold text-stone-900 shadow-md ring-2 ring-amber-400"
                    title={pin.custom_label || pin.product_name}
                  >
                    {pIdx + 1}
                  </span>
                ))}
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                  <span className="rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    #{index + 1}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      combo.is_active
                        ? "bg-emerald-600 text-white"
                        : "bg-stone-600 text-stone-100"
                    }`}
                  >
                    {combo.is_active ? "Active" : "Hidden"}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4 space-y-3">
                <div>
                  <h3 className="font-serif text-lg font-medium text-foreground truncate">
                    {combo.title}
                  </h3>
                  {combo.subtitle && (
                    <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                      {combo.subtitle}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs border-t border-border/60 pt-2.5">
                  <span className="text-muted-foreground">
                    {combo.items.length} pinned {combo.items.length === 1 ? "item" : "items"}
                  </span>
                  <span className="font-bold text-foreground tabular-nums">
                    {formatInr(combo.total_price)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 mt-auto">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMove(combo.id, "up")}
                      aria-label="Move earlier"
                      className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === combos.length - 1}
                      onClick={() => handleMove(combo.id, "down")}
                      aria-label="Move later"
                      className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(combo)}
                      title={combo.is_active ? "Hide from homepage" : "Show on homepage"}
                      className="p-2 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {combo.is_active ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(combo)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-muted cursor-pointer"
                    >
                      <Edit2 className="h-3 w-3" />
                      <span>Edit &amp; Pins</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(combo)}
                      aria-label={`Delete ${combo.title}`}
                      className="p-2 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* COMBO BUILDER & VISUAL HOTSPOT PIN EDITOR MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-6">
          <div className="relative flex flex-col w-full max-w-6xl max-h-[92vh] overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-foreground">
                  {editingId ? "Edit Shringar Combo & Hotspot Pins" : "Create Shringar Combo Look"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  1) Upload full combo photo • 2) Link catalog items • 3) Click any pin target then click on the photo to position its white hotspot dot
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCombo} className="flex-1 overflow-y-auto p-6">
              {formError && (
                <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* LEFT COLUMN: Metadata + Upload + Click-to-Pin Visual Hotspot Canvas */}
                <div className="lg:col-span-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        Combo Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Royal Janmashtami Peetambar Shringar"
                        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        Display Order &amp; Visibility
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          value={displayOrder}
                          onChange={(e) => setDisplayOrder(Number(e.target.value) || 1)}
                          className="w-20 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                        />
                        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isActive}
                            onChange={(e) => setIsActive(e.target.checked)}
                            className="rounded border-border"
                          />
                          <span>Active on Homepage</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Optional Ensemble Subtitle
                    </label>
                    <input
                      type="text"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder="Complete velvet zardozi poshak paired with kundan mukut & pearl mala"
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>

                  <ImageUploader
                    bucket="campaign-banners"
                    folderPath="shringar-combos"
                    label="Full Lookbook Ensemble Photo *"
                    currentImageUrl={imageUrl || null}
                    onUploadComplete={(url, storagePath) => {
                      setImageUrl(url);
                      setImagePath(storagePath || null);
                    }}
                    onRemoveSingle={() => {
                      setImageUrl("");
                      setImagePath(null);
                    }}
                  />

                  {/* Interactive Click-to-Pin Visual Canvas */}
                  {imageUrl && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          <Crosshair className="h-3.5 w-3.5 text-primary" />
                          <span>Visual Hotspot Placer (Click image to set pin)</span>
                        </span>
                        {selectedPinProduct && (
                          <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[11px] font-semibold truncate max-w-[200px]">
                            Pinning: {selectedPinProduct.name}
                          </span>
                        )}
                      </div>

                      <div
                        ref={canvasRef}
                        onClick={handleCanvasClick}
                        className="relative aspect-[4/5] max-h-[420px] w-full overflow-hidden rounded-2xl border-2 border-dashed border-amber-400/70 bg-stone-100 cursor-crosshair select-none"
                      >
                        <Image
                          src={imageUrl}
                          alt="Hotspot placement preview"
                          fill
                          sizes="540px"
                          unoptimized
                          className="object-cover pointer-events-none"
                        />

                        {draftItems.map((pin, idx) => {
                          const isSelected = pin.localId === selectedPinLocalId;
                          const prod = productMap.get(pin.product_id);
                          return (
                            <button
                              key={pin.localId}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPinLocalId(pin.localId);
                              }}
                              style={{
                                left: `${pin.hotspot_x}%`,
                                top: `${pin.hotspot_y}%`,
                              }}
                              title={`${prod?.name || "Item"} (${pin.hotspot_x}%, ${pin.hotspot_y}%)`}
                              className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold shadow-md transition-transform cursor-pointer ${
                                isSelected
                                  ? "scale-125 bg-[#7A1C24] text-white ring-4 ring-white"
                                  : "bg-white text-stone-900 ring-4 ring-white/50 hover:scale-110"
                              }`}
                            >
                              {idx + 1}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: Linked Products & Pin Coordinates */}
                <div className="lg:col-span-6 space-y-4">
                  {/* Pinned Items Editor */}
                  <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Linked Items &amp; Coordinates ({draftItems.length})
                      </h3>
                      <span className="text-xs font-bold text-primary tabular-nums">
                        Total: {formatInr(draftTotalPrice)}
                      </span>
                    </div>

                    {draftItems.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center">
                        Select products below to add Poshak, Mukut, Mala, or Bansuri pieces to this lookbook combo.
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
                        {draftItems.map((it, idx) => {
                          const prod = productMap.get(it.product_id);
                          const isSelected = it.localId === selectedPinLocalId;
                          return (
                            <div
                              key={it.localId}
                              onClick={() => setSelectedPinLocalId(it.localId)}
                              className={`rounded-xl border p-3 space-y-2 cursor-pointer transition-colors ${
                                isSelected
                                  ? "border-primary bg-amber-50/40"
                                  : "border-border bg-card hover:bg-muted/30"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold shrink-0 ${
                                      isSelected
                                        ? "bg-[#7A1C24] text-white"
                                        : "bg-muted text-foreground"
                                    }`}
                                  >
                                    {idx + 1}
                                  </span>
                                  <span className="text-xs font-semibold text-foreground truncate">
                                    {prod?.name || it.product_id}
                                  </span>
                                  <span className="text-[11px] font-bold text-primary shrink-0">
                                    {prod ? formatInr(Number(prod.base_price || 0)) : ""}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveDraftItem(it.localId);
                                  }}
                                  aria-label="Remove item from combo"
                                  className="text-muted-foreground hover:text-destructive cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                <input
                                  type="text"
                                  value={it.custom_label}
                                  onChange={(e) =>
                                    setDraftItems((prev) =>
                                      prev.map((row) =>
                                        row.localId === it.localId
                                          ? { ...row, custom_label: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder="Piece label (e.g. Mukut)"
                                  className="rounded-lg border border-border bg-background px-2 py-1 text-[11px]"
                                />
                                <input
                                  type="text"
                                  value={it.size_info}
                                  onChange={(e) =>
                                    setDraftItems((prev) =>
                                      prev.map((row) =>
                                        row.localId === it.localId
                                          ? { ...row, size_info: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder="Size/Variant note"
                                  className="rounded-lg border border-border bg-background px-2 py-1 text-[11px]"
                                />
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] text-muted-foreground">X%</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="0.5"
                                    value={it.hotspot_x}
                                    onChange={(e) =>
                                      setDraftItems((prev) =>
                                        prev.map((row) =>
                                          row.localId === it.localId
                                            ? { ...row, hotspot_x: Number(e.target.value) }
                                            : row
                                        )
                                      )
                                    }
                                    className="w-full rounded-lg border border-border bg-background px-2 py-1 text-[11px] tabular-nums"
                                  />
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] text-muted-foreground">Y%</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="0.5"
                                    value={it.hotspot_y}
                                    onChange={(e) =>
                                      setDraftItems((prev) =>
                                        prev.map((row) =>
                                          row.localId === it.localId
                                            ? { ...row, hotspot_y: Number(e.target.value) }
                                            : row
                                        )
                                      )
                                    }
                                    className="w-full rounded-lg border border-border bg-background px-2 py-1 text-[11px] tabular-nums"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Real Catalog Product Picker */}
                  <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Add Products From Real Catalog
                    </h3>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <input
                        type="text"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="Search Poshak, Mukut, Mala, Bansuri, Chitrapatt..."
                        className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-2 text-xs text-foreground"
                      />
                    </div>

                    <div className="max-h-[230px] overflow-y-auto divide-y divide-border/50 rounded-xl border border-border bg-card">
                      {filteredCatalogProducts.length === 0 ? (
                        <p className="p-4 text-center text-xs text-muted-foreground">
                          No matching active catalog products found.
                        </p>
                      ) : (
                        filteredCatalogProducts.map((prod) => {
                          const alreadyAdded = draftItems.some(
                            (it) => it.product_id === prod.id
                          );
                          const thumb = resolveProductThumb(prod);
                          return (
                            <button
                              key={prod.id}
                              type="button"
                              onClick={() => handleAddProductToDraft(prod)}
                              className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-muted/50 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded bg-muted">
                                  {thumb && (
                                    <Image
                                      src={thumb}
                                      alt={prod.name}
                                      fill
                                      sizes="36px"
                                      unoptimized
                                      className="object-cover"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-foreground truncate">
                                    {prod.name}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {formatInr(Number(prod.base_price || 0))} • Stock: {prod.stock_quantity}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                                  alreadyAdded
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-primary/10 text-primary"
                                }`}
                              >
                                {alreadyAdded ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    <span>Added</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" />
                                    <span>Add</span>
                                  </>
                                )}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-border px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                >
                  {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingId ? "Save Combo Updates" : "Publish Combo to Homepage"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
