import { SubscriptionsClient } from "@/components/user/SubscriptionsClient";
import { listSubscriptionPlans } from "@/lib/plans-store";

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage() {
  const plans = await listSubscriptionPlans();
  return <SubscriptionsClient initialPlans={plans} />;
}
