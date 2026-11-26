import { AdminStudioClient } from "@/components/admin/AdminStudioClient";
import { listPracticeSubmissions } from "@/lib/practice-store";
import { listVideos } from "@/lib/video-store";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [videos, submissions] = await Promise.all([
    listVideos(),
    listPracticeSubmissions(),
  ]);
  return (
    <AdminStudioClient
      initialVideos={videos}
      initialSubmissions={submissions}
    />
  );
}
