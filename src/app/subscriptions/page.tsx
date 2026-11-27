import { SubscriptionsClient } from "@/components/features/account/SubscriptionsClient";
import { listSubscriptionPlans } from "@/server/storage/plans.store";

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage() {
  const plans = await listSubscriptionPlans();
  return <SubscriptionsClient initialPlans={plans} />;
}
