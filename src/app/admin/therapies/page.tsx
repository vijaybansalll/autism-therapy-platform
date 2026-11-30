import { AdminTherapiesClient } from "@/components/features/admin/AdminTherapiesClient";
import { listVideosForUI } from "@/server/storage/videos.store";

export const dynamic = "force-dynamic";

export default async function AdminTherapiesPage() {
  const videos = await listVideosForUI();
  return <AdminTherapiesClient initialVideos={videos} />;
}
