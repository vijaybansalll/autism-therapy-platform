import { UserPortalClient } from "@/components/user/UserPortalClient";
import { listVideos } from "@/lib/video-store";

export const dynamic = "force-dynamic";

export default async function UserHomePage(props: {
  searchParams: Promise<{ video?: string }>;
}) {
  const searchParams = await props.searchParams;
  const videos = await listVideos({ publishedOnly: true });

  return (
    <UserPortalClient
      initialVideos={videos}
      initialVideoId={searchParams.video}
    />
  );
}
