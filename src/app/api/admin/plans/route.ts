import { NextResponse } from "next/server";
import { z } from "zod";
import {
  listSubscriptionPlans,
  updateSubscriptionPlanPricing,
} from "@/lib/plans-store";

export const runtime = "nodejs";

const patchPlanSchema = z.object({
  id: z.enum(["basic", "intermediate", "advance", "ultra"]),
  monthlyPrice: z.number().min(0).max(99999).optional(),
  annualPrice: z.number().min(0).max(99999).optional(),
});

export async function GET() {
  const plans = await listSubscriptionPlans();
  return NextResponse.json({ plans });
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const parsed = patchPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid plan pricing payload" },
        { status: 400 }
      );
    }

    const result = await updateSubscriptionPlanPricing(parsed.data.id, {
      monthlyPrice: parsed.data.monthlyPrice,
      annualPrice: parsed.data.annualPrice,
    });

    if (!result) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    return NextResponse.json({ plan: result.updated, plans: result.plans });
  } catch (error) {
    console.error("Failed to update plan pricing:", error);
    return NextResponse.json(
      { error: "Failed to update plan pricing" },
      { status: 500 }
    );
  }
}
