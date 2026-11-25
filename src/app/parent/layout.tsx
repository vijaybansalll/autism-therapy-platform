'use client';

import { ParentPortalProvider, useParentPortal } from '@/components/ParentPortalProvider';
import { PortalNav } from '@/components/PortalNav';
import { PortalPageSkeleton } from '@/components/ui/skeleton';

function ParentShell({ children }: { children: React.ReactNode }) {
  const { loading, user, activeChild } = useParentPortal();

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-background">
        <div className="h-14 border-b border-border bg-card" />
        <PortalPageSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalNav
        userName={user.fullName}
        role={user.role}
        activeChildName={activeChild?.first_name}
        activeChildId={activeChild?.id}
      />
      <div className="animate-page-enter">{children}</div>
    </div>
  );
}

export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return (
    <ParentPortalProvider>
      <ParentShell>{children}</ParentShell>
    </ParentPortalProvider>
  );
}
