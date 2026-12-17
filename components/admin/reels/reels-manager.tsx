"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Film,
  Loader2,
  Plus,
  Save,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import type { StoreReel } from "@/lib/data/store-reels";
import type { Product } from "@/lib/store";
import {
  deleteStoreReelAction,
  saveStoreReelAction,
  toggleStoreReelVisibilityAction,
} from "@/app/(admin)/admin/reels/actions";

interface ReelsManagerProps {
  initialReels: StoreReel[];
  products: Product[];
  tableMissing?: boolean;
}

export function ReelsManager({
  initialReels,
  products,
  tableMissing = false,
}: ReelsManagerProps) {
  const [reels, setReels] = useState<StoreReel[]>(initialReels);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [linkedProductId, setLinkedProductId] = useState("");
  const [sortOrder, setSortOrder] = useState<number>(initialReels.length);
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setVideoUrl("");
    setThumbnailUrl("");
    setInstagramUrl("");
    setLinkedProductId("");
    setSortOrder(reels.length);
    setIsActive(true);
  };

  const handleEdit = (reel: StoreReel) => {
    setEditingId(reel.id);
    setTitle(reel.title);
    setVideoUrl(reel.video_url);
    setThumbnailUrl(reel.thumbnail_url || "");
    setInstagramUrl(reel.instagram_url || "");
    setLinkedProductId(reel.linked_product_id || "");
    setSortOrder(reel.sort_order);
    setIsActive(reel.is_active);
    setFeedback(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    try {
      const res = await saveStoreReelAction({
        id: editingId || undefined,
        title,
        video_url: videoUrl,
        thumbnail_url: thumbnailUrl || null,
        instagram_url: instagramUrl || null,
        linked_product_id: linkedProductId || null,
        sort_order: sortOrder,
        is_active: isActive,
      });

      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }

      if (res.reel) {
        const linkedProd = linkedProductId
          ? products.find((p) => p.id === linkedProductId) || null
          : null;
        const hydrated: StoreReel = {
          ...res.reel,
          linked_product: linkedProd
            ? {
                id: linkedProd.id,
                name: linkedProd.name,
                slug: linkedProd.slug,
                price: Number(linkedProd.base_price ?? 0),
                image_url: linkedProd.image_url || null,
              }
            : null,
        };

        setReels((prev) => {
          const exists = prev.some((r) => r.id === hydrated.id);
          const next = exists
            ? prev.map((r) => (r.id === hydrated.id ? hydrated : r))
            : [...prev, hydrated];
          return [...next].sort((a, b) => a.sort_order - b.sort_order);
        });
      }

      setFeedback({
        type: "success",
        text: editingId ? "Reel updated successfully." : "Reel added successfully.",
      });
      resetForm();
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (reel: StoreReel) => {
    const nextState = !reel.is_active;
    setReels((prev) =>
      prev.map((r) => (r.id === reel.id ? { ...r, is_active: nextState } : r))
    );
    const res = await toggleStoreReelVisibilityAction(reel.id, nextState);
    if (res.error) {
      setReels((prev) =>
        prev.map((r) => (r.id === reel.id ? { ...r, is_active: reel.is_active } : r))
      );
      setFeedback({ type: "error", text: res.error });
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= reels.length) return;
    const copy = [...reels];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    const reordered = copy.map((r, i) => ({ ...r, sort_order: i }));
    setReels(reordered);

    await Promise.all([
      saveStoreReelAction({
        id: reordered[index].id,
        title: reordered[index].title,
        video_url: reordered[index].video_url,
        thumbnail_url: reordered[index].thumbnail_url,
        instagram_url: reordered[index].instagram_url,
        linked_product_id: reordered[index].linked_product_id,
        sort_order: reordered[index].sort_order,
        is_active: reordered[index].is_active,
      }),
      saveStoreReelAction({
        id: reordered[targetIdx].id,
        title: reordered[targetIdx].title,
        video_url: reordered[targetIdx].video_url,
        thumbnail_url: reordered[targetIdx].thumbnail_url,
        instagram_url: reordered[targetIdx].instagram_url,
        linked_product_id: reordered[targetIdx].linked_product_id,
        sort_order: reordered[targetIdx].sort_order,
        is_active: reordered[targetIdx].is_active,
      }),
    ]);
  };

  const handleDelete = async (id: string) => {
    const res = await deleteStoreReelAction(id);
    if (res.error) {
      setFeedback({ type: "error", text: res.error });
      return;
    }
    setReels((prev) => prev.filter((r) => r.id !== id));
    if (editingId === id) resetForm();
    setFeedback({ type: "success", text: "Reel deleted." });
  };

  return (
    <div className="space-y-8">
      {tableMissing && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Supabase table `store_reels` not found yet</p>
            <p className="mt-1">
              Run{" "}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">
                supabase/migrations/add_store_reels.sql
              </code>{" "}
              in your Supabase SQL Editor to enable saving and displaying reels.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-red-300 bg-red-50 text-red-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-bold text-foreground">
              {editingId ? "Edit Reel" : "Add New Reel"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                + New Reel
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Reel Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Janmashtami Velvet Poshak Showcase"
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Direct MP4 / Supabase Storage Video URL *
            </label>
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://.../storage/v1/object/public/reels/poshak.mp4"
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Cover Thumbnail URL
            </label>
            <input
              type="url"
              value={thumbnailUrl}
              onChange={(e) => setThumbnailUrl(e.target.value)}
              placeholder="https://.../cover.jpg"
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Instagram Reel URL (Optional Fallback)
            </label>
            <input
              type="url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="https://www.instagram.com/reel/..."
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Linked Catalog Product
            </label>
            <select
              value={linkedProductId}
              onChange={(e) => setLinkedProductId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
            >
              <option value="">No linked product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (₹{Number(p.base_price ?? 0).toLocaleString("en-IN")})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
                Sort Order
              </label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
              />
            </div>

            <label className="flex items-center gap-2 pt-6 cursor-pointer text-xs font-semibold">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              <span>Visible on Storefront</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground py-2.5 px-4 text-xs font-bold uppercase tracking-wider hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : editingId ? (
              <Save className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{editingId ? "Update Reel" : "Save Reel"}</span>
          </button>
        </form>

        {/* Existing Reels List */}
        <div className="lg:col-span-7 space-y-3">
          <h2 className="font-serif text-xl font-bold text-foreground">
            Configured Reels ({reels.length})
          </h2>

          {reels.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              <Film className="h-8 w-8 mx-auto mb-2 opacity-50" />
              No reels added yet. Create your first 9:16 Watch &amp; Shop reel on the left.
            </div>
          ) : (
            <div className="space-y-3">
              {reels.map((reel, idx) => (
                <div
                  key={reel.id}
                  className="rounded-2xl border border-border bg-card p-4 flex items-center justify-between gap-4 shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative h-16 w-10 rounded-lg overflow-hidden border border-border bg-muted shrink-0 flex items-center justify-center">
                      {reel.thumbnail_url ? (
                        <Image
                          src={reel.thumbnail_url}
                          alt={reel.title}
                          fill
                          sizes="40px"
                          unoptimized={reel.thumbnail_url.startsWith("http")}
                          className="object-cover"
                        />
                      ) : (
                        <Film className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-foreground truncate">
                        {reel.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {reel.linked_product
                          ? `Linked: ${reel.linked_product.name} (₹${reel.linked_product.price.toLocaleString("en-IN")})`
                          : "No linked product"}
                      </p>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          reel.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {reel.is_active ? "Active" : "Hidden"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMove(idx, -1)}
                      aria-label="Move up"
                      className="p-2 rounded-lg hover:bg-muted disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === reels.length - 1}
                      onClick={() => void handleMove(idx, 1)}
                      aria-label="Move down"
                      className="p-2 rounded-lg hover:bg-muted disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggle(reel)}
                      aria-label="Toggle visibility"
                      className="p-2 rounded-lg hover:bg-muted cursor-pointer"
                    >
                      {reel.is_active ? (
                        <Eye className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <EyeOff className="h-4 w-4 text-muted-foreground" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(reel)}
                      className="px-2.5 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(reel.id)}
                      aria-label="Delete reel"
                      className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
