import { AdminStudioClient } from "@/components/admin/AdminStudioClient";
import { listSubscriptionPlans } from "@/lib/plans-store";
import { listPlatformUsers } from "@/lib/platform-users-store";
import { listPracticeSubmissions } from "@/lib/practice-store";
import { listVideosForUI } from "@/lib/video-store";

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
