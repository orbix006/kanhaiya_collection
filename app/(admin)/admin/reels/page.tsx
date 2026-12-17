import React from "react";
import type { Metadata } from "next";
import { Film } from "lucide-react";
import { getAllProducts } from "@/lib/store";
import { getAllStoreReelsAdmin } from "@/lib/data/store-reels";
import { ReelsManager } from "@/components/admin/reels/reels-manager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Watch & Shop Reels Manager | Kanhaiya Admin",
  description:
    "Manage 9:16 vertical Watch & Shop reels, video URLs, thumbnails, and linked catalog products.",
};

export default async function AdminReelsPage() {
  const [{ reels, tableMissing, queryError }, products] = await Promise.all([
    getAllStoreReelsAdmin(),
    getAllProducts(),
  ]);

  return (
    <div className="space-y-8 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/60">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold tracking-wide uppercase mb-2">
            <Film className="h-3.5 w-3.5" />
            <span>Watch &amp; Shop Carousel</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Storefront Reels Manager
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl">
            Add 9:16 vertical reels, upload or paste MP4/Instagram URLs, link catalog products, and reorder your Watch &amp; Shop homepage carousel.
          </p>
        </div>
      </div>

      <ReelsManager
        initialReels={reels}
        products={products}
        tableMissing={tableMissing}
        queryError={queryError}
      />
    </div>
  );
}
