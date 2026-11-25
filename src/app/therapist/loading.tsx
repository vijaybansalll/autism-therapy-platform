import { PortalPageSkeleton } from '@/components/ui/skeleton';
export default function TherapistLoading() {
  return (
    <div className="min-h-screen bg-background">
      <div className="h-14 border-b border-border bg-card" />
      <PortalPageSkeleton />
    </div>
  );
}
