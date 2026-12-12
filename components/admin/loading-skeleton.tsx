import React from "react";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";

export function AdminPageHeaderSkeleton({ withAction = true }: { withAction?: boolean }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/70">
      <div className="space-y-2">
        <Skeleton className="h-5 w-32 rounded-full" />
        <Skeleton className="h-8 w-56 sm:w-72 rounded-xl" />
        <Skeleton className="h-4 w-72 sm:w-96 max-w-full rounded-md" />
      </div>
      {withAction && (
        <div className="flex gap-2 shrink-0">
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
      )}
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
      <div className="flex items-center justify-between mb-3">
        <Skeleton className="h-3.5 w-24 rounded-md" />
        <Skeleton className="h-10 w-10 rounded-xl" />
      </div>
      <Skeleton className="h-8 w-28 rounded-lg mb-2" />
      <Skeleton className="h-3 w-36 rounded-md" />
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-border/60">
        <Skeleton className="h-9 w-64 max-w-full rounded-xl" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28 rounded-xl" />
          <Skeleton className="h-9 w-24 rounded-xl" />
        </div>
      </div>

      {/* Column Headers */}
      <div className="hidden sm:flex items-center gap-4 pb-3 mb-2 border-b border-border/40">
        {Array.from({ length: cols }).map((_, cIdx) => (
          <Skeleton
            key={cIdx}
            className="h-3.5 rounded-md"
            style={{ width: `${Math.max(12, 100 / cols - 4)}%` }}
          />
        ))}
      </div>

      <div className="divide-y divide-border/40">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="flex items-center gap-4 py-3.5">
            <Skeleton className="h-10 w-10 rounded-lg shrink-0" />
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Array.from({ length: Math.max(2, cols - 1) }).map((_, cIdx) => (
                <Skeleton
                  key={cIdx}
                  className={`h-4 rounded-md ${cIdx === 0 ? "w-4/5" : "w-3/5"}`}
                />
              ))}
            </div>
            <Skeleton className="h-8 w-16 rounded-lg shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center gap-3 p-3.5 rounded-xl border border-border/50 bg-card"
        >
          <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-40 rounded-md" />
            <Skeleton className="h-2.5 w-24 rounded-md" />
          </div>
          <Skeleton className="h-5 w-14 rounded-md shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton({ label = "Loading admin dashboard..." }: { label?: string }) {
  return (
    <SkeletonRegion label={label} className="space-y-8">
      <AdminPageHeaderSkeleton />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-8">
          <TableSkeleton rows={5} cols={5} />
          <TableSkeleton rows={3} cols={4} />
        </div>
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
            <Skeleton className="h-5 w-40 rounded-md" />
            <ListSkeleton count={5} />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function AdminTablePageSkeleton({
  rows = 7,
  cols = 5,
  statsCount = 4,
  label = "Loading management table...",
}: {
  rows?: number;
  cols?: number;
  statsCount?: number;
  label?: string;
}) {
  return (
    <SkeletonRegion label={label} className="space-y-8">
      <AdminPageHeaderSkeleton />

      {statsCount > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: statsCount }).map((_, idx) => (
            <StatCardSkeleton key={idx} />
          ))}
        </div>
      )}

      <TableSkeleton rows={rows} cols={cols} />
    </SkeletonRegion>
  );
}

export function AdminOrdersPageSkeleton() {
  return (
    <AdminTablePageSkeleton
      rows={8}
      cols={6}
      statsCount={4}
      label="Loading customer orders..."
    />
  );
}

export function AdminOrderDetailSkeleton() {
  return (
    <SkeletonRegion label="Loading admin order details..." className="space-y-8">
      <AdminPageHeaderSkeleton />
      <div className="rounded-2xl border border-border/70 bg-card p-5 flex flex-wrap gap-3 justify-between items-center">
        <div className="flex gap-2">
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-28 rounded-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-36 rounded-xl" />
          <Skeleton className="h-9 w-28 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8">
          <TableSkeleton rows={4} cols={4} />
        </div>
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-3">
            <Skeleton className="h-5 w-36 rounded-md" />
            <Skeleton className="h-4 w-full rounded-md" />
            <Skeleton className="h-4 w-4/5 rounded-md" />
            <Skeleton className="h-4 w-3/5 rounded-md" />
          </div>
          <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-3">
            <Skeleton className="h-5 w-32 rounded-md" />
            <Skeleton className="h-4 w-full rounded-md" />
            <Skeleton className="h-4 w-2/3 rounded-md" />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}

export function AdminCategoriesPageSkeleton() {
  return (
    <SkeletonRegion label="Loading category hierarchy..." className="space-y-8">
      <AdminPageHeaderSkeleton />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <StatCardSkeleton key={idx} />
        ))}
      </div>
      <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/60">
          <Skeleton className="h-9 w-64 max-w-full rounded-xl" />
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>
        <ListSkeleton count={6} />
      </div>
    </SkeletonRegion>
  );
}

export function AdminInboxSkeleton() {
  return (
    <SkeletonRegion label="Loading inbox inquiries..." className="space-y-8">
      <AdminPageHeaderSkeleton withAction={false} />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-28 rounded-xl" />
        <Skeleton className="h-9 w-32 rounded-xl" />
        <Skeleton className="h-9 w-32 rounded-xl" />
      </div>
      <TableSkeleton rows={6} cols={5} />
    </SkeletonRegion>
  );
}

export function AdminCmsPageSkeleton() {
  return (
    <SkeletonRegion label="Loading CMS content manager..." className="space-y-8">
      <AdminPageHeaderSkeleton />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-2xl border border-border/70 bg-card p-5 space-y-4">
            <Skeleton className="aspect-[16/9] w-full rounded-xl" />
            <Skeleton className="h-5 w-2/3 rounded-md" />
            <Skeleton className="h-4 w-1/2 rounded-md" />
            <div className="flex gap-2">
              <Skeleton className="h-9 w-24 rounded-xl" />
              <Skeleton className="h-9 w-24 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
