import { AdminSubscriptionsTab } from "@/components/features/admin/AdminSubscriptionsTab";
import { listSubscriptionPlans } from "@/server/storage/plans.store";
import { listPlatformUsers } from "@/server/storage/users.store";

export const dynamic = "force-dynamic";

export default async function AdminSubscriptionsPage() {
  const [plans, users] = await Promise.all([
    listSubscriptionPlans(),
    listPlatformUsers(),
  ]);

  return <AdminSubscriptionsTab initialPlans={plans} initialUsers={users} />;
}
