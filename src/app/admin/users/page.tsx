import { AdminUsersTab } from "@/components/features/admin/AdminUsersTab";
import { listPlatformUsers } from "@/server/storage/users.store";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const users = await listPlatformUsers();
  return <AdminUsersTab initialUsers={users} />;
}
