import { AdminDashboardView } from "@/components/features/admin/AdminDashboardView";
import {
  fetchPlatformUsersFromBackend,
  fetchPracticeSubmissionsFromBackend,
  fetchSubscriptionPlansFromBackend,
  fetchVideosFromBackend,
} from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [videos, users, submissions, plans] = await Promise.all([
    fetchVideosFromBackend({ ui: true }),
    fetchPlatformUsersFromBackend(),
    fetchPracticeSubmissionsFromBackend(),
    fetchSubscriptionPlansFromBackend(),
  ]);

  return (
    <AdminDashboardView
      initialVideos={videos}
      initialUsers={users}
      initialSubmissions={submissions}
      initialPlans={plans}
    />
  );
}
