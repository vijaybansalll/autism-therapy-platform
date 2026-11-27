import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deletePlatformUser,
  updatePlatformUser,
} from "@/lib/platform-users-store";

export const runtime = "nodejs";

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().optional(),
  role: z.string().max(120).optional(),
  childName: z.string().max(120).optional(),
  childAge: z.string().max(60).optional(),
  subscriptionPlan: z
    .enum(["basic", "intermediate", "advance", "ultra"])
    .optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid user update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updated = await updatePlatformUser(id, (curr) => ({
      ...curr,
      name: d.name ?? curr.name,
      email: d.email ?? curr.email,
      role: d.role ?? curr.role,
      childName: d.childName ?? curr.childName,
      childAge: d.childAge ?? curr.childAge,
      subscriptionPlan: d.subscriptionPlan ?? curr.subscriptionPlan,
      status: d.status ?? curr.status,
    }));

    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error("Failed to update user:", error);
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ok = await deletePlatformUser(id);
  if (!ok) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
