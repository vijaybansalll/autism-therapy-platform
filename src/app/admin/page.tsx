import { AdminStudioClient } from "@/components/features/admin/AdminStudioClient";
import { listSubscriptionPlans } from "@/server/storage/plans.store";
import { listPracticeSubmissions } from "@/server/storage/practice.store";
import { listPlatformUsers } from "@/server/storage/users.store";
import { listVideosForUI } from "@/server/storage/videos.store";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [videos, users, submissions, plans] = await Promise.all([
    listVideosForUI(),
    listPlatformUsers(),
    listPracticeSubmissions(),
    listSubscriptionPlans(),
  ]);
  return (
    <AdminStudioClient
      initialVideos={videos}
      initialUsers={users}
      initialSubmissions={submissions}
      initialPlans={plans}
    />
  );
}
