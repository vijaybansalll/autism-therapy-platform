import {
  SUBSCRIPTION_PLANS,
  type PlanId,
  type SubscriptionPlanMeta,
} from "@/shared/constants/plans";
import { JsonFileStore } from "@/server/storage/json-store";
import { getIndexFilePath } from "@/server/storage/paths";

interface PlansIndex {
  plans: SubscriptionPlanMeta[];
}

const plansStore = new JsonFileStore<PlansIndex>({
  getFilePath: () => getIndexFilePath("plans.json"),
  createDefault: () => ({ plans: SUBSCRIPTION_PLANS }),
  normalize: (raw) => {
    const obj = raw as { plans?: Partial<SubscriptionPlanMeta>[] };
    const stored = Array.isArray(obj?.plans) ? obj.plans : [];
    const merged = SUBSCRIPTION_PLANS.map((base) => {
      const override = stored.find((item) => item.id === base.id);
      if (!override) return base;
      return {
        ...base,
        monthlyPrice:
          typeof override.monthlyPrice === "number" &&
          Number.isFinite(override.monthlyPrice)
            ? override.monthlyPrice
            : base.monthlyPrice,
        annualPrice:
          typeof override.annualPrice === "number" &&
          Number.isFinite(override.annualPrice)
            ? override.annualPrice
            : base.annualPrice,
      };
    });
    return { plans: merged };
  },
});

export async function listSubscriptionPlans(): Promise<SubscriptionPlanMeta[]> {
  const { plans } = await plansStore.read();
  return plans;
}

export async function updateSubscriptionPlanPricing(
  planId: PlanId,
  patch: { monthlyPrice?: number; annualPrice?: number }
): Promise<{ updated: SubscriptionPlanMeta; plans: SubscriptionPlanMeta[] } | null> {
  let updatedItem: SubscriptionPlanMeta | null = null;
  const nextState = await plansStore.update((state) => {
    const idx = state.plans.findIndex((p) => p.id === planId);
    if (idx === -1) return state;

    const current = state.plans[idx];
    updatedItem = {
      ...current,
      monthlyPrice:
        patch.monthlyPrice !== undefined
          ? Math.max(0, Math.round(patch.monthlyPrice * 100) / 100)
          : current.monthlyPrice,
      annualPrice:
        patch.annualPrice !== undefined
          ? Math.max(0, Math.round(patch.annualPrice * 100) / 100)
          : current.annualPrice,
    };

    return {
      plans: state.plans.map((p, i) => (i === idx ? updatedItem! : p)),
    };
  });

  if (!updatedItem) return null;
  return { updated: updatedItem, plans: nextState.plans };
}

export function resetPlansStoreCache(): void {
  plansStore.invalidateCache();
}
