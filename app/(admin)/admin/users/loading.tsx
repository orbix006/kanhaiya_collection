import { AdminTablePageSkeleton } from "@/components/admin/loading-skeleton";

export default function AdminUsersLoading() {
  return (
    <AdminTablePageSkeleton
      rows={7}
      cols={5}
      statsCount={3}
      label="Loading users and roles..."
    />
  );
}
