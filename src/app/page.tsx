import { UserPortalClient } from "@/components/features/therapy/UserPortalClient";
import { listPracticeSubmissions } from "@/server/storage/practice.store";
import { listVideosForUI } from "@/server/storage/videos.store";

export const dynamic = "force-dynamic";

export default async function UserHomePage(props: {
  searchParams: Promise<{ video?: string }>;
}) {
  const searchParams = await props.searchParams;
  const [videos, submissions] = await Promise.all([
    listVideosForUI({ publishedOnly: true }),
    listPracticeSubmissions(),
  ]);

  return (
    <UserPortalClient
      initialVideos={videos}
      initialVideoId={searchParams.video}
      initialSubmissions={submissions}
    />
  );
}
