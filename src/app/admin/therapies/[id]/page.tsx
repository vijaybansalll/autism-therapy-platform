import { notFound } from "next/navigation";
import { AdminTherapyWorkspace } from "@/components/features/admin/AdminTherapyWorkspace";
import { isSafeResourceId } from "@/shared/utils/format";
import {
  fetchVideoByIdFromBackend,
  fetchVideosFromBackend,
} from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function AdminEditTherapyPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await props.params;
  if (!isSafeResourceId(rawId)) notFound();

  const [video, allVideos] = await Promise.all([
    fetchVideoByIdFromBackend(rawId),
    fetchVideosFromBackend({ ui: true }),
  ]);
  if (!video) notFound();

  return <AdminTherapyWorkspace initialVideo={video} allVideos={allVideos} />;
}
