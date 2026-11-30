import { AdminAddTherapyClient } from "@/components/features/admin/AdminAddTherapyClient";
import type { SubscriptionTier } from "@/shared/types/domain";

export const dynamic = "force-dynamic";

function normalizeTier(raw?: string): SubscriptionTier {
  if (raw === "intermediate" || raw === "advance" || raw === "ultra") {
    return raw;
  }
  return "basic";
}

export default async function AdminAddTherapyPage(props: {
  searchParams: Promise<{ tier?: string }>;
}) {
  const searchParams = await props.searchParams;
  return (
    <AdminAddTherapyClient
      defaultSubscriptionType={normalizeTier(searchParams.tier)}
    />
  );
}
