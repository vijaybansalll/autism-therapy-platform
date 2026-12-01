import { SubscriptionsClient } from "@/components/features/account/SubscriptionsClient";
import { fetchSubscriptionPlansFromBackend } from "@/server/backend-client";

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage() {
  const plans = await fetchSubscriptionPlansFromBackend();
  return <SubscriptionsClient initialPlans={plans} />;
}
