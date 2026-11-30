import { NextResponse } from "next/server";
import { planPatchSchema } from "@/shared/validation/schemas";
import { apiError, readJsonBody } from "@/server/http/api-response";
import {
  listSubscriptionPlans,
  updateSubscriptionPlan,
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
      return apiError(
        "Invalid subscription plan payload",
        400,
        parsed.error.flatten()
      );
    }

    const { id, ...patch } = parsed.data;
    const result = await updateSubscriptionPlan(id, patch);

    if (!result) return apiError("Plan not found", 404);
    return NextResponse.json({ plan: result.updated, plans: result.plans });
  } catch (error) {
    console.error("Failed to update subscription plan:", error);
    return apiError("Failed to update subscription plan", 500);
  }
}
