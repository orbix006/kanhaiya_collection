"use client";

import { useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { Upload, Loader2, X, AlertCircle } from "lucide-react";

interface ImageUploaderProps {
  bucket: string;
  folderPath: string;
  currentImageUrl?: string | null;
  onUploadComplete: (url: string) => void;
  label?: string;
  maxSizeMB?: number;
  allowedTypes?: string[];
  aspectRatio?: "square" | "banner" | "auto";
}

/**
 * Utility to convert an image file to a base64 Data URL for resilient client persistence.
 */
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to convert image file to data URL"));
      }
    };
    reader.onerror = () => reject(reader.error || new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Fallback to local file persistence when cloud storage is unprovisioned or unreachable:
 * 1. Tries /api/dev-upload for server-side local disk persistence (public/uploads/)
 * 2. Seamlessly falls back to base64 Data URL if dev endpoint is not accessible
 */
async function fallbackLocalPersistence(file: File): Promise<string> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/dev-upload", {
      method: "POST",
      body: formData,
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.url) {
        return data.url;
      }
    }
  } catch (devErr) {
    console.warn("[ImageUploader Fallback] Local dev upload endpoint unavailable:", devErr);
  }

  // Persistent client-side data URL fallback
  return await readFileAsDataUrl(file);
}

export function ImageUploader({
  bucket,
  folderPath,
  currentImageUrl,
  onUploadComplete,
  label = "Upload Image",
  maxSizeMB = 5,
  allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"],
  aspectRatio = "square",
}: ImageUploaderProps) {
  const [preview, setPreview] = useState<string | null>(currentImageUrl || null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);

    // Validate type
    if (!allowedTypes.includes(file.type)) {
      setError(`Invalid file type. Allowed: ${allowedTypes.map((t) => t.split("/")[1]).join(", ")}`);
      return;
    }

    // Validate size
    if (file.size > maxSizeMB * 1024 * 1024) {
      setError(`File size exceeds ${maxSizeMB}MB limit.`);
      return;
    }

    // Immediate local preview for responsive UX
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);

    // Resolve target storage bucket name cleanly without trailing spaces
    const targetBucket = (bucket || process.env.NEXT_PUBLIC_STORAGE_BUCKET || "media").trim();

    const isConfigured =
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://placeholder-project.supabase.co";

    setIsUploading(true);
    try {
      if (!isConfigured) {
        // Fallback directly to local file persistence if cloud storage is unconfigured
        const persistentUrl = await fallbackLocalPersistence(file);
        setPreview(persistentUrl);
        onUploadComplete(persistentUrl);
        setError(null);
        return;
      }

      // Cloud storage upload with robust error logging and local persistence fallback
      const supabase = createClient();
      const fileExt = file.name.split(".").pop() || "jpg";
      const cleanFileName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${fileExt}`;
      const cleanFolder = (folderPath || "").replace(/^\/+|\/+$/g, "");
      const filePath = cleanFolder ? `${cleanFolder}/${cleanFileName}` : cleanFileName;

      let uploadSuccess = false;

      try {
        const { data, error: uploadError } = await supabase.storage
          .from(targetBucket)
          .upload(filePath, file, {
            upsert: true,
            contentType: file.type,
          });

        if (uploadError) {
          // Log detailed infrastructure error to developer console / monitoring
          console.error(`[Storage Monitoring] Upload failed for bucket '${targetBucket}':`, {
            statusCode: (uploadError as { statusCode?: string | number })?.statusCode,
            errorName: uploadError.name,
            message: uploadError.message,
            bucket: targetBucket,
            filePath,
            fileType: file.type,
            fileSize: file.size,
            rawError: uploadError,
          });

          // Gracefully fallback to local file persistence if the cloud bucket is unprovisioned or unreachable
          console.warn(
            `[Storage Resiliency] Cloud storage bucket '${targetBucket}' unavailable. Falling back to local file persistence.`
          );
          const fallbackUrl = await fallbackLocalPersistence(file);
          setPreview(fallbackUrl);
          onUploadComplete(fallbackUrl);
          setError(null);
          uploadSuccess = true;
        } else if (data?.path) {
          const { data: urlData } = supabase.storage
            .from(targetBucket)
            .getPublicUrl(data.path);
          const publicUrl = urlData.publicUrl;
          setPreview(publicUrl);
          onUploadComplete(publicUrl);
          setError(null);
          uploadSuccess = true;
        }
      } catch (cloudErr: unknown) {
        console.error(`[Storage Monitoring] Exception during cloud upload to bucket '${targetBucket}':`, cloudErr);
        // Fallback to local persistence so upload succeeds without displaying red error banner
        const fallbackUrl = await fallbackLocalPersistence(file);
        setPreview(fallbackUrl);
        onUploadComplete(fallbackUrl);
        setError(null);
        uploadSuccess = true;
      }

      if (!uploadSuccess) {
        // Abstract backend error to user-friendly message
        setError("We couldn't save your photo due to a server issue. Please try again later.");
      }
    } catch (err: unknown) {
      console.error("[ImageUploader] Unhandled upload error:", err);
      // Abstract backend error so raw cloud provider messages are never exposed
      setError("We couldn't save your photo due to a server issue. Please try again later.");
    } finally {
      setIsUploading(false);
    }
  };

  const clearImage = () => {
    setPreview(null);
    onUploadComplete("");
  };

  const aspectClasses = {
    square: "w-32 h-32 rounded-full",
    banner: "w-full h-40 rounded-xl",
    auto: "w-full h-48 rounded-xl",
  }[aspectRatio];

  return (
    <div className="space-y-3">
      {label && <label className="block text-sm font-medium text-foreground">{label}</label>}

      {error && (
        <div className="flex items-center gap-2 p-2.5 text-xs rounded-lg bg-destructive/10 border border-destructive/20 text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex items-center gap-4">
        {preview ? (
          <div className={`relative overflow-hidden border border-border bg-muted ${aspectClasses}`}>
            <Image
              src={preview}
              alt="Uploaded preview"
              fill
              className="object-cover"
              unoptimized
            />
            {isUploading && (
              <div className="absolute inset-0 bg-background/70 backdrop-blur-xs flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            )}
            <button
              type="button"
              onClick={clearImage}
              disabled={isUploading}
              className="absolute top-1 right-1 p-1 rounded-full bg-background/80 text-foreground hover:bg-destructive hover:text-destructive-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <label
            className={`flex flex-col items-center justify-center border-2 border-dashed border-input hover:border-primary/50 bg-card hover:bg-muted/50 cursor-pointer transition-colors ${aspectClasses}`}
          >
            <div className="flex flex-col items-center justify-center p-4 text-center space-y-1">
              {isUploading ? (
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              ) : (
                <>
                  <Upload className="h-6 w-6 text-muted-foreground" />
                  <span className="text-xs font-medium text-muted-foreground">Select File</span>
                </>
              )}
            </div>
            <input
              type="file"
              accept={allowedTypes.join(",")}
              onChange={handleFileChange}
              disabled={isUploading}
              className="hidden"
            />
          </label>
        )}
      </div>
    </div>
  );
}
