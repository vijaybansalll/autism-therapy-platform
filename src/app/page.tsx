import { UserPortalClient } from "@/components/user/UserPortalClient";
import { listPracticeSubmissions } from "@/lib/practice-store";
import { listVideosForUI } from "@/lib/video-store";

export const dynamic = "force-dynamic";

export default async function UserHomePage(props: {
  searchParams: Promise<{ video?: string; tab?: string }>;
}) {
  const searchParams = await props.searchParams;
  const [videos, submissions] = await Promise.all([
    listVideosForUI({ publishedOnly: true }),
    listPracticeSubmissions(),
  ]);

  const initialTab = searchParams.tab === "practice" ? "practice" : "watch";

  return (
    <UserPortalClient
      initialVideos={videos}
      initialVideoId={searchParams.video}
      initialTab={initialTab}
      initialSubmissions={submissions}
    />
  );
}
