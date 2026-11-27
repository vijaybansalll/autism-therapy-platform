import { NextResponse } from "next/server";
import { planPatchSchema } from "@/shared/validation/schemas";
import { apiError, readJsonBody } from "@/server/http/api-response";
import {
  listSubscriptionPlans,
  updateSubscriptionPlanPricing,
} from "@/server/storage/plans.store";

export const runtime = "nodejs";

export async function GET() {
  const plans = await listSubscriptionPlans();
  return NextResponse.json({ plans });
}

export async function PATCH(request: Request) {
  try {
    const bodyResult = await readJsonBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = planPatchSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError("Invalid plan pricing payload", 400);
    }

    const result = await updateSubscriptionPlanPricing(parsed.data.id, {
      monthlyPrice: parsed.data.monthlyPrice,
      annualPrice: parsed.data.annualPrice,
    });

    if (!result) return apiError("Plan not found", 404);
    return NextResponse.json({ plan: result.updated, plans: result.plans });
  } catch (error) {
    console.error("Failed to update plan pricing:", error);
    return apiError("Failed to update plan pricing", 500);
  }
}
