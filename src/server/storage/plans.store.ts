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

export type SubscriptionPlanPatch = Partial<
  Pick<
    SubscriptionPlanMeta,
    | "tierLabel"
    | "title"
    | "description"
    | "monthlyPrice"
    | "annualPrice"
    | "popular"
    | "ctaLabel"
    | "benefits"
    | "maxTherapies"
  >
>;

function applyPlanPatch(
  current: SubscriptionPlanMeta,
  patch: Partial<SubscriptionPlanMeta>
): SubscriptionPlanMeta {
  const cleanBenefits = Array.isArray(patch.benefits)
    ? patch.benefits.map((b) => b.trim()).filter(Boolean)
    : null;

  return {
    ...current,
    tierLabel:
      typeof patch.tierLabel === "string" && patch.tierLabel.trim()
        ? patch.tierLabel.trim()
        : current.tierLabel,
    title:
      typeof patch.title === "string" && patch.title.trim()
        ? patch.title.trim()
        : current.title,
    description:
      typeof patch.description === "string" && patch.description.trim()
        ? patch.description.trim()
        : current.description,
    monthlyPrice:
      typeof patch.monthlyPrice === "number" &&
      Number.isFinite(patch.monthlyPrice)
        ? Math.max(0, Math.round(patch.monthlyPrice * 100) / 100)
        : current.monthlyPrice,
    annualPrice:
      typeof patch.annualPrice === "number" &&
      Number.isFinite(patch.annualPrice)
        ? Math.max(0, Math.round(patch.annualPrice * 100) / 100)
        : current.annualPrice,
    popular:
      typeof patch.popular === "boolean" ? patch.popular : current.popular,
    ctaLabel:
      typeof patch.ctaLabel === "string" && patch.ctaLabel.trim()
        ? patch.ctaLabel.trim()
        : current.ctaLabel,
    benefits:
      cleanBenefits && cleanBenefits.length > 0
        ? cleanBenefits
        : current.benefits,
    maxTherapies:
      patch.maxTherapies === null
        ? null
        : typeof patch.maxTherapies === "number" &&
            Number.isFinite(patch.maxTherapies)
          ? Math.max(1, Math.round(patch.maxTherapies))
          : current.maxTherapies,
  };
}

function mergeWithBasePlans(
  stored: Partial<SubscriptionPlanMeta>[]
): SubscriptionPlanMeta[] {
  return SUBSCRIPTION_PLANS.map((base) => {
    const override = stored.find((item) => item.id === base.id);
    if (!override) return base;
    return applyPlanPatch(base, override);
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
  patch: SubscriptionPlanPatch
): Promise<{
  updated: SubscriptionPlanMeta;
  plans: SubscriptionPlanMeta[];
} | null> {
  if (isSupabaseConfigured()) {
    const plans = await listSubscriptionPlans();
    const current = plans.find((p) => p.id === planId);
    if (!current) return null;

    const updatedItem = applyPlanPatch(current, patch);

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

    updatedItem = applyPlanPatch(state.plans[idx], patch);

    return {
      plans: state.plans.map((p, i) => (i === idx ? updatedItem! : p)),
    };
  });

  if (!updatedItem) return null;
  return { updated: updatedItem, plans: nextState.plans };
}

export const updateSubscriptionPlan = updateSubscriptionPlanPricing;

export function resetPlansStoreCache(): void {
  plansStore.invalidateCache();
}
