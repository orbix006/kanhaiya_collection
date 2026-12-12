import { AdminTablePageSkeleton } from "@/components/admin/loading-skeleton";

export default function AdminReviewsLoading() {
  return (
    <AdminTablePageSkeleton
      rows={6}
      cols={5}
      statsCount={3}
      label="Loading customer reviews..."
    />
  );
}
