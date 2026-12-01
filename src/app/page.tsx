import { UserPortalClient } from "@/components/features/therapy/UserPortalClient";
import {
  fetchPracticeSubmissionsFromBackend,
  fetchVideosFromBackend,
} from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function UserHomePage(props: {
  searchParams: Promise<{ video?: string }>;
}) {
  const searchParams = await props.searchParams;
  const [videos, submissions] = await Promise.all([
    fetchVideosFromBackend({ publishedOnly: true, ui: true }),
    fetchPracticeSubmissionsFromBackend(),
  ]);

  return (
    <UserPortalClient
      initialVideos={videos}
      initialVideoId={searchParams.video}
      initialSubmissions={submissions}
    />
  );
}
