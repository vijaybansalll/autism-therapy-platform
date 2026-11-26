import { AdminStudioClient } from "@/components/admin/AdminStudioClient";
import { listVideos } from "@/lib/video-store";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const videos = await listVideos();
  return <AdminStudioClient initialVideos={videos} />;
}
