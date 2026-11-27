import { AdminStudioClient } from "@/components/admin/AdminStudioClient";
import { listPlatformUsers } from "@/lib/platform-users-store";
import { listVideosForUI } from "@/lib/video-store";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [videos, users] = await Promise.all([
    listVideosForUI(),
    listPlatformUsers(),
  ]);
  return (
    <AdminStudioClient
      initialVideos={videos}
      initialUsers={users}
    />
  );
}
