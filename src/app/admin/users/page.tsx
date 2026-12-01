import { AdminUsersTab } from "@/components/features/admin/AdminUsersTab";
import { fetchPlatformUsersFromBackend } from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const users = await fetchPlatformUsersFromBackend();
  return <AdminUsersTab initialUsers={users} />;
}
