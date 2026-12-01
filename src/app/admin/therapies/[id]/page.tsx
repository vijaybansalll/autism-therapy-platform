import { notFound } from "next/navigation";
import { AdminTherapyWorkspace } from "@/components/features/admin/AdminTherapyWorkspace";
import { safeIdSchema } from "@/shared/validation/schemas";
import {
  fetchVideoByIdFromBackend,
  fetchVideosFromBackend,
} from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function AdminEditTherapyPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await props.params;
  const parsed = safeIdSchema.safeParse(rawId);
  if (!parsed.success) notFound();

  const [video, allVideos] = await Promise.all([
    fetchVideoByIdFromBackend(parsed.data),
    fetchVideosFromBackend({ ui: true }),
  ]);
  if (!video) notFound();

  return <AdminTherapyWorkspace initialVideo={video} allVideos={allVideos} />;
}
