import * as React from "react";
import { AdminSidebar } from "@/components/features/admin/AdminSidebar";
import { listSubscriptionPlans } from "@/server/storage/plans.store";
import { listPlatformUsers } from "@/server/storage/users.store";
import { listVideosForUI } from "@/server/storage/videos.store";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [videos, users, plans] = await Promise.all([
    listVideosForUI(),
    listPlatformUsers(),
    listSubscriptionPlans(),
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
