import { AdminTablePageSkeleton } from "@/components/admin/loading-skeleton";

export default function AdminOffersLoading() {
  return (
    <AdminTablePageSkeleton
      rows={5}
      cols={5}
      statsCount={3}
      label="Loading offers and campaigns..."
    />
  );
}
