import { AdminSubscriptionsTab } from "@/components/features/admin/AdminSubscriptionsTab";
import {
  fetchPlatformUsersFromBackend,
  fetchSubscriptionPlansFromBackend,
} from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function AdminSubscriptionsPage() {
  const [plans, users] = await Promise.all([
    fetchSubscriptionPlansFromBackend(),
    fetchPlatformUsersFromBackend(),
  ]);

  return <AdminSubscriptionsTab initialPlans={plans} initialUsers={users} />;
}
