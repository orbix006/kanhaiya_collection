import { AdminTablePageSkeleton } from "@/components/admin/loading-skeleton";

export default function AdminProductsLoading() {
  return (
    <AdminTablePageSkeleton
      rows={8}
      cols={6}
      statsCount={4}
      label="Loading product catalog..."
    />
  );
}
