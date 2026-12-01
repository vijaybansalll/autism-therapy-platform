import { AdminTherapiesClient } from "@/components/features/admin/AdminTherapiesClient";
import { fetchVideosFromBackend } from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function AdminTherapiesPage() {
  const videos = await fetchVideosFromBackend({ ui: true });
  return <AdminTherapiesClient initialVideos={videos} />;
}
