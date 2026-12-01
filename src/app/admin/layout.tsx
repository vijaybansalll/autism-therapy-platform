import * as React from "react";
import { AdminSidebar } from "@/components/features/admin/AdminSidebar";
import {
  fetchPlatformUsersFromBackend,
  fetchSubscriptionPlansFromBackend,
  fetchVideosFromBackend,
} from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [videos, users, plans] = await Promise.all([
    fetchVideosFromBackend({ ui: true }),
    fetchPlatformUsersFromBackend(),
    fetchSubscriptionPlansFromBackend(),
  ]);

  return (
    <div className="pb-12">
      <AdminSidebar
        counts={{
          videos: videos.length,
          users: users.length,
          plans: plans.length,
        }}
      />
      <div className="min-w-0 space-y-6">{children}</div>
    </div>
  );
}
