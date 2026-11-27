import {
  SUBSCRIPTION_PLANS,
  type PlanId,
  type SubscriptionPlanMeta,
} from "@/shared/constants/plans";
import {
  fromPlanRow,
  toPlanRow,
  type SubscriptionPlanRow,
} from "@/server/db/mappers";
import {
  getSupabaseServerClient,
  isSupabaseConfigured,
} from "@/server/db/supabase";
import { JsonFileStore } from "@/server/storage/json-store";
import { getIndexFilePath } from "@/server/storage/paths";

interface PlansIndex {
  plans: SubscriptionPlanMeta[];
}

function mergeWithBasePlans(
  stored: Partial<SubscriptionPlanMeta>[]
): SubscriptionPlanMeta[] {
  return SUBSCRIPTION_PLANS.map((base) => {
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
}

const plansStore = new JsonFileStore<PlansIndex>({
  getFilePath: () => getIndexFilePath("plans.json"),
  createDefault: () => ({ plans: SUBSCRIPTION_PLANS }),
  normalize: (raw) => {
    const obj = raw as { plans?: Partial<SubscriptionPlanMeta>[] };
    const stored = Array.isArray(obj?.plans) ? obj.plans : [];
    return { plans: mergeWithBasePlans(stored) };
  },
});

export async function listSubscriptionPlans(): Promise<
  SubscriptionPlanMeta[]
> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("subscription_plans")
      .select("*");

    if (error) {
      throw new Error(
        `Supabase listSubscriptionPlans failed: ${error.message}`
      );
    }

    const mapped = ((data ?? []) as SubscriptionPlanRow[]).map(fromPlanRow);
    return mergeWithBasePlans(mapped);
  }

  const { plans } = await plansStore.read();
  return plans;
}

export async function updateSubscriptionPlanPricing(
  planId: PlanId,
  patch: { monthlyPrice?: number; annualPrice?: number }
): Promise<{
  updated: SubscriptionPlanMeta;
  plans: SubscriptionPlanMeta[];
} | null> {
  if (isSupabaseConfigured()) {
    const plans = await listSubscriptionPlans();
    const current = plans.find((p) => p.id === planId);
    if (!current) return null;

    const updatedItem: SubscriptionPlanMeta = {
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

    const supabase = getSupabaseServerClient();
    const { error } = await supabase
      .from("subscription_plans")
      .upsert(toPlanRow(updatedItem), { onConflict: "id" });

    if (error) {
      throw new Error(
        `Supabase updateSubscriptionPlanPricing failed: ${error.message}`
      );
    }

    return {
      updated: updatedItem,
      plans: plans.map((p) => (p.id === planId ? updatedItem : p)),
    };
  }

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
