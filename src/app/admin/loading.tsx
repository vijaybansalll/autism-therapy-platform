import { PortalPageSkeleton } from '@/components/ui/skeleton';
export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-background">
      <div className="h-14 border-b border-border bg-card" />
      <PortalPageSkeleton />
    </div>
  );
}
