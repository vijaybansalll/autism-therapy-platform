import { notFound } from "next/navigation";
import { AdminTherapyWorkspace } from "@/components/features/admin/AdminTherapyWorkspace";
import { parseSafeId } from "@/server/http/api-response";
import { getVideoById, listVideosForUI } from "@/server/storage/videos.store";

export const dynamic = "force-dynamic";

export default async function AdminEditTherapyPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await props.params;
  const id = parseSafeId(rawId);
  if (!id) notFound();

  const [video, allVideos] = await Promise.all([
    getVideoById(id),
    listVideosForUI(),
  ]);
  if (!video) notFound();

  return <AdminTherapyWorkspace initialVideo={video} allVideos={allVideos} />;
}
