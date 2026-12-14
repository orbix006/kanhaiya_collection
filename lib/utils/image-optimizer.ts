/**
 * Client-side browser Canvas image optimizer.
 * Proportionally resizes oversized photos and compresses to WebP/JPEG before upload
 * so smartphone photos (4MB-10MB) upload 5x-15x faster without degrading visual clarity.
 */

export interface ImageOptimizeOptions {
  maxDimension?: number;
  quality?: number;
  skipThresholdBytes?: number;
}

const SKIP_COMPRESS_TYPES = new Set(["image/gif", "image/svg+xml"]);

export async function optimizeImageForUpload(
  file: File,
  options: ImageOptimizeOptions = {}
): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  const {
    maxDimension = 1600,
    quality = 0.82,
    skipThresholdBytes = 120 * 1024,
  } = options;

  if (SKIP_COMPRESS_TYPES.has(file.type) || file.size <= skipThresholdBytes) {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Failed to decode image"));
        el.src = objectUrl;
      });

      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) return file;

      const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      ctx.drawImage(img, 0, 0, targetW, targetH);

      const targetMime =
        file.type === "image/avif" ? "image/avif" : "image/webp";

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), targetMime, quality);
      });

      if (!blob || blob.size === 0) return file;

      // Only swap in compressed version when it actually reduces payload size
      if (blob.size >= file.size * 0.95 && scale === 1) {
        return file;
      }

      const ext = blob.type === "image/avif" ? "avif" : blob.type === "image/webp" ? "webp" : "jpg";
      const baseName = file.name.replace(/\.[^/.]+$/, "");
      return new File([blob], `${baseName}.${ext}`, {
        type: blob.type || targetMime,
        lastModified: Date.now(),
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}
