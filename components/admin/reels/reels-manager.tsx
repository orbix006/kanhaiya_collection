"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { StoreReel, StoreReelQueryError } from "@/lib/data/store-reels";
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
  queryError?: StoreReelQueryError | null;
}

const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export function ReelsManager({
  initialReels,
  products,
  tableMissing = false,
  queryError = null,
}: ReelsManagerProps) {
  const [reels, setReels] = useState<StoreReel[]>(initialReels);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [linkedProductId, setLinkedProductId] = useState("");
  const [sortOrder, setSortOrder] = useState<number>(initialReels.length);
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [isDraggingVideo, setIsDraggingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState<string | null>(null);
  const [posterUploadProgress, setPosterUploadProgress] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setVideoUrl("");
    setThumbnailUrl("");
    setLinkedProductId("");
    setSortOrder(reels.length);
    setIsActive(true);
    setUploadError(null);
    setVideoUploadProgress(null);
    setPosterUploadProgress(null);
  };

  const handleEdit = (reel: StoreReel) => {
    setEditingId(reel.id);
    setTitle(reel.title || "");
    setVideoUrl(reel.video_url);
    setThumbnailUrl(reel.thumbnail_url || "");
    setLinkedProductId(reel.linked_product_id || "");
    setSortOrder(reel.sort_order);
    setIsActive(reel.is_active);
    setFeedback(null);
    setUploadError(null);
  };

  const uploadToReelsBucket = async (
    file: File,
    folder: "videos" | "posters"
  ): Promise<string | null> => {
    const supabase = createClient();
    const ext = file.name.split(".").pop()?.toLowerCase() || (folder === "videos" ? "mp4" : "jpg");
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const objectPath = `${folder}/${safeName}`;

    const { error } = await supabase.storage
      .from("reels")
      .upload(objectPath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type,
      });

    if (error) {
      const msg = error.message || "Upload failed.";
      const lower = msg.toLowerCase();
      if (lower.includes("bucket") && lower.includes("not found")) {
        throw new Error(
          'Storage bucket "reels" not found. Please run supabase/migrations/add_store_reels.sql in your Supabase SQL Editor.'
        );
      }
      if (lower.includes("row-level security") || lower.includes("policy") || lower.includes("unauthorized")) {
        throw new Error(
          'Upload blocked by Supabase Storage RLS policy. Ensure you are signed in as an admin (`profiles.role = \'admin\'`) and have run `supabase/migrations/add_store_reels.sql`.'
        );
      }
      throw new Error(msg);
    }

    const { data } = supabase.storage.from("reels").getPublicUrl(objectPath);
    return data?.publicUrl || null;
  };

  const handleVideoFile = async (file: File | null | undefined) => {
    if (!file) return;
    setUploadError(null);
    setFeedback(null);

    if (!ALLOWED_VIDEO_TYPES.has(file.type)) {
      setUploadError("Invalid video format. Please upload an .mp4 or .webm file.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setUploadError("Video file exceeds the 50 MB limit.");
      return;
    }

    setVideoUploadProgress(`Uploading ${file.name}...`);
    try {
      const publicUrl = await uploadToReelsBucket(file, "videos");
      if (publicUrl) {
        setVideoUrl(publicUrl);
        if (!title.trim()) {
          setTitle(file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " "));
        }
        setVideoUploadProgress("Video uploaded");
      }
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload video.");
      setVideoUploadProgress(null);
    }
  };

  const handlePosterFile = async (file: File | null | undefined) => {
    if (!file) return;
    setUploadError(null);
    setFeedback(null);

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setUploadError("Invalid poster format. Please upload a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError("Poster image exceeds the 5 MB limit.");
      return;
    }

    setPosterUploadProgress(`Uploading ${file.name}...`);
    try {
      const publicUrl = await uploadToReelsBucket(file, "posters");
      if (publicUrl) {
        setThumbnailUrl(publicUrl);
        setPosterUploadProgress("Poster uploaded");
      }
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload poster image.");
      setPosterUploadProgress(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    try {
      const linkedProd = linkedProductId
        ? products.find((p) => p.id === linkedProductId) || null
        : null;

      const res = await saveStoreReelAction({
        id: editingId || undefined,
        title: title.trim() || null,
        video_url: videoUrl,
        thumbnail_url: thumbnailUrl || null,
        linked_product_id: linkedProductId || null,
        product_slug: linkedProd?.slug || null,
        sort_order: sortOrder,
        is_active: isActive,
      });

      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }

      if (res.reel) {
        const hydrated: StoreReel = {
          ...res.reel,
          title: res.reel.title || "",
          product_slug: res.reel.product_slug || linkedProd?.slug || null,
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
        title: reordered[index].title || null,
        video_url: reordered[index].video_url,
        thumbnail_url: reordered[index].thumbnail_url,
        linked_product_id: reordered[index].linked_product_id,
        product_slug: reordered[index].product_slug,
        sort_order: reordered[index].sort_order,
        is_active: reordered[index].is_active,
      }),
      saveStoreReelAction({
        id: reordered[targetIdx].id,
        title: reordered[targetIdx].title || null,
        video_url: reordered[targetIdx].video_url,
        thumbnail_url: reordered[targetIdx].thumbnail_url,
        linked_product_id: reordered[targetIdx].linked_product_id,
        product_slug: reordered[targetIdx].product_slug,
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
    setFeedback({ type: "success", text: "Reel and storage files deleted." });
  };

  return (
    <div className="space-y-8">
      {tableMissing ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Supabase table `store_reels` not found yet</p>
            <p className="mt-1">
              Run{" "}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">
                supabase/migrations/add_store_reels.sql
              </code>{" "}
              in your Supabase SQL Editor to create the table and `reels` Storage bucket.
            </p>
          </div>
        </div>
      ) : queryError ? (
        <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-xs sm:text-sm text-red-900 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              Supabase query error on `store_reels`
              {queryError.code ? ` (${queryError.code})` : ""}
            </p>
            <p>{queryError.message}</p>
            {queryError.details && (
              <p className="text-xs opacity-85">{queryError.details}</p>
            )}
          </div>
        </div>
      ) : null}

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
        {/* Upload & Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-bold text-foreground">
              {editingId ? "Edit Reel" : "Upload New Reel"}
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

          {uploadError && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-800">
              {uploadError}
            </div>
          )}

          {/* Drag-and-Drop Video Upload */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Upload Video (.mp4 or .webm, max 50 MB) *
            </label>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingVideo(true);
              }}
              onDragLeave={() => setIsDraggingVideo(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingVideo(false);
                void handleVideoFile(e.dataTransfer.files?.[0]);
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer ${
                isDraggingVideo
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/60 bg-background"
              }`}
            >
              <input
                type="file"
                accept="video/mp4,video/webm"
                onChange={(e) => void handleVideoFile(e.target.files?.[0])}
                className="hidden"
              />
              {videoUploadProgress === "Video uploaded" ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600 mb-1.5" />
              ) : videoUploadProgress ? (
                <Loader2 className="h-6 w-6 animate-spin text-primary mb-1.5" />
              ) : (
                <UploadCloud className="h-6 w-6 text-muted-foreground mb-1.5" />
              )}
              <span className="text-xs font-semibold text-foreground">
                {videoUploadProgress || "Click or drag & drop 9:16 vertical video"}
              </span>
              <span className="text-[11px] text-muted-foreground mt-0.5">
                H.264 MP4 (AAC audio) or WebM up to 50 MB
              </span>
            </label>

            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Or paste Supabase Storage video URL..."
              className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs"
            />
          </div>

          {/* Optional Poster Upload */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Poster Image (Optional)
            </label>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold hover:bg-muted cursor-pointer shrink-0">
                <ImagePlus className="h-4 w-4 text-primary" />
                <span>
                  {posterUploadProgress || "Upload Poster"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handlePosterFile(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
              <input
                type="url"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="Or paste poster image URL..."
                className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Title (Optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Janmashtami Velvet Poshak Showcase"
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              Linked Product (Optional)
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
            disabled={isSaving || !videoUrl.trim()}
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

        {/* Uploaded Reels List */}
        <div className="lg:col-span-7 space-y-3">
          <h2 className="font-serif text-xl font-bold text-foreground">
            Uploaded Reels ({reels.length})
          </h2>

          {reels.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              <Film className="h-8 w-8 mx-auto mb-2 opacity-50" />
              No videos uploaded yet. Upload your first 9:16 `.mp4` or `.webm` video on the left.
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
                      {reel.video_url ? (
                        <video
                          src={reel.video_url}
                          poster={reel.thumbnail_url || undefined}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : reel.thumbnail_url ? (
                        <Image
                          src={reel.thumbnail_url}
                          alt={reel.title || "Reel poster"}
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
                        {reel.title || `Reel #${idx + 1}`}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {reel.linked_product
                          ? `Linked: ${reel.linked_product.name} (₹${reel.linked_product.price.toLocaleString("en-IN")})`
                          : reel.product_slug
                            ? `Slug: ${reel.product_slug}`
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
