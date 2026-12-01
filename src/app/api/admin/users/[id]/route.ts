import { NextResponse } from "next/server";
import { updateUserSchema } from "@/shared/validation/schemas";
import { apiError, parseSafeId, readJsonBody } from "@/server/http/api-response";
import {
  deletePlatformUser,
  updatePlatformUser,
} from "@/server/storage/users.store";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid user ID", 400);

    const bodyResult = await readJsonBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = updateUserSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError("Invalid user update", 400, parsed.error.flatten());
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

    if (!updated) return apiError("User not found", 404);
    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error("Failed to update user:", error);
    return apiError("Failed to update user", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = parseSafeId(rawId);
    if (!id) return apiError("Invalid user ID", 400);

    const ok = await deletePlatformUser(id);
    if (!ok) return apiError("User not found", 404);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete user:", error);
    return apiError("Failed to delete user.", 500);
  }
}
