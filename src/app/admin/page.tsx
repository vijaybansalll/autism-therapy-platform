import { AdminStudioClient } from "@/components/admin/AdminStudioClient";
import { listPracticeSubmissions } from "@/lib/practice-store";
import { listVideosForUI } from "@/lib/video-store";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [videos, submissions] = await Promise.all([
    listVideosForUI(),
    listPracticeSubmissions(),
  ]);
  return (
    <AdminStudioClient
      initialVideos={videos}
      initialSubmissions={submissions}
    />
  );
}
