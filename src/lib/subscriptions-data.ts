export type BillingCycle = "monthly" | "annual";
export type PlanId = "basic" | "intermediate" | "advance" | "ultra";

export interface SubscriptionPlanMeta {
  id: PlanId;
  tierLabel: string;
  title: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  popular?: boolean;
  ctaLabel: string;
  benefits: string[];
  maxTherapies: number | null; // null = unlimited access to all therapies
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanMeta[] = [
  {
    id: "basic",
    tierLabel: "Tier 01 · Starter",
    title: "Basic",
    description:
      "Essential guided therapy videos and step-by-step playback for families getting started at home.",
    monthlyPrice: 19,
    annualPrice: 15,
    ctaLabel: "Enroll in Basic",
    benefits: [
      "Access to foundational therapy video library",
      "Auto-synced Video Steps & chapter navigation",
      "Standard AI Support text chat assistance",
      "Single learner profile with session history",
    ],
    maxTherapies: 4,
  },
  {
    id: "intermediate",
    tierLabel: "Tier 02 · Popular",
    title: "Intermediate",
    description:
      "Interactive video practice, voice-enabled AI coaching, and step-level progress feedback.",
    monthlyPrice: 39,
    annualPrice: 31,
    popular: true,
    ctaLabel: "Enroll in Intermediate",
    benefits: [
      "Full library of structured therapy modules",
      "AI Support with Voice & image-based Q&A",
      "Practice recording with automated step ratings",
      "Timestamped visual breakpoints & focus cues",
      "Weekly progress summary for caregivers",
    ],
    maxTherapies: null,
  },
  {
    id: "advance",
    tierLabel: "Tier 03 · Clinical",
    title: "Advance",
    description:
      "Deep skill comparison, unlimited practice uploads, and personalized therapy pacing insights.",
    monthlyPrice: 69,
    annualPrice: 55,
    ctaLabel: "Enroll in Advance",
    benefits: [
      "Unlimited practice video submissions & scoring",
      "Priority multimodal AI Support for photos & clips",
      "Detailed chapter-by-chapter accuracy breakdowns",
      "Up to 3 learner profiles under one family account",
      "Therapist review notes & milestone tracking",
    ],
    maxTherapies: null,
  },
  {
    id: "ultra",
    tierLabel: "Tier 04 · All-Access",
    title: "Ultra",
    description:
      "Complete clinical-grade suite with dedicated therapist collaboration and priority support.",
    monthlyPrice: 119,
    annualPrice: 95,
    ctaLabel: "Enroll in Ultra",
    benefits: [
      "Everything in Advance with unlimited learner profiles",
      "1-on-1 monthly clinician review & custom step plans",
      "Custom therapy playlists tailored to child goals",
      "Downloadable progress reports for schools & specialists",
      "24/7 priority AI & specialist care concierge",
    ],
    maxTherapies: null,
  },
];

export function getPlanById(planId: PlanId | null | undefined): SubscriptionPlanMeta {
  return (
    SUBSCRIPTION_PLANS.find((p) => p.id === planId) ?? SUBSCRIPTION_PLANS[0]
  );
}

const PLAN_RANK: Record<PlanId, number> = {
  basic: 1,
  intermediate: 2,
  advance: 3,
  ultra: 4,
};

export function canPlanAccessTier(
  userPlan: PlanId | null | undefined,
  requiredTier: PlanId | null | undefined
): boolean {
  const userRank = PLAN_RANK[userPlan ?? "basic"] ?? 1;
  const reqRank = PLAN_RANK[requiredTier ?? "basic"] ?? 1;
  return userRank >= reqRank;
}
