import { AdminStudioClient } from "@/components/admin/AdminStudioClient";
import { listPlatformUsers } from "@/lib/platform-users-store";
import { listPracticeSubmissions } from "@/lib/practice-store";
import { listVideosForUI } from "@/lib/video-store";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [videos, users, submissions] = await Promise.all([
    listVideosForUI(),
    listPlatformUsers(),
    listPracticeSubmissions(),
  ]);
  return (
    <AdminStudioClient
      initialVideos={videos}
      initialUsers={users}
      initialSubmissions={submissions}
    />
  );
}
