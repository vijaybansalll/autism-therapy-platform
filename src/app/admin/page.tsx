import { AdminDashboardView } from "@/components/features/admin/AdminDashboardView";
import { listSubscriptionPlans } from "@/server/storage/plans.store";
import { listPracticeSubmissions } from "@/server/storage/practice.store";
import { listPlatformUsers } from "@/server/storage/users.store";
import { listVideosForUI } from "@/server/storage/videos.store";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [videos, users, submissions, plans] = await Promise.all([
    listVideosForUI(),
    listPlatformUsers(),
    listPracticeSubmissions(),
    listSubscriptionPlans(),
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
