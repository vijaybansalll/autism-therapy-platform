import { promises as fs } from "node:fs";
import path from "node:path";
import {
  SUBSCRIPTION_PLANS,
  type PlanId,
  type SubscriptionPlanMeta,
} from "./subscriptions-data";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const PLANS_FILE = path.join(STORAGE_ROOT, "plans.json");

let cachedPlans: SubscriptionPlanMeta[] | null = null;

async function ensurePlansStorage(): Promise<void> {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });
  try {
    await fs.access(PLANS_FILE);
  } catch {
    await fs.writeFile(
      PLANS_FILE,
      JSON.stringify({ plans: SUBSCRIPTION_PLANS }, null, 2),
      "utf8"
    );
  }
}

async function readPlans(): Promise<SubscriptionPlanMeta[]> {
  if (cachedPlans) return cachedPlans;
  await ensurePlansStorage();
  try {
    const raw = await fs.readFile(PLANS_FILE, "utf8");
    const parsed = JSON.parse(raw) as { plans?: Partial<SubscriptionPlanMeta>[] };
    const stored = Array.isArray(parsed.plans) ? parsed.plans : [];
    cachedPlans = SUBSCRIPTION_PLANS.map((base) => {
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
    return cachedPlans;
  } catch {
    cachedPlans = SUBSCRIPTION_PLANS;
    return cachedPlans;
  }
}

async function writePlans(plans: SubscriptionPlanMeta[]): Promise<void> {
  await ensurePlansStorage();
  const tempFile = `${PLANS_FILE}.${Date.now()}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify({ plans }, null, 2), "utf8");
  await fs.rename(tempFile, PLANS_FILE);
  cachedPlans = plans;
}

export async function listSubscriptionPlans(): Promise<SubscriptionPlanMeta[]> {
  return readPlans();
}

export async function updateSubscriptionPlanPricing(
  planId: PlanId,
  patch: { monthlyPrice?: number; annualPrice?: number }
): Promise<{ updated: SubscriptionPlanMeta; plans: SubscriptionPlanMeta[] } | null> {
  const plans = await readPlans();
  const idx = plans.findIndex((p) => p.id === planId);
  if (idx === -1) return null;

  const current = plans[idx];
  const updated: SubscriptionPlanMeta = {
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

  const nextPlans = plans.map((p, i) => (i === idx ? updated : p));
  await writePlans(nextPlans);
  return { updated, plans: nextPlans };
}
