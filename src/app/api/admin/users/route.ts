import { NextResponse } from "next/server";
import { createUserSchema } from "@/shared/validation/schemas";
import { apiError, readJsonBody } from "@/server/http/api-response";
import {
  createPlatformUser,
  listPlatformUsers,
} from "@/server/storage/users.store";

export const runtime = "nodejs";

export async function GET() {
  try {
    const users = await listPlatformUsers();
    return NextResponse.json({ users });
  } catch (error) {
    console.error("Failed to list platform users:", error);
    return apiError("Failed to load platform users", 500);
  }
}

export async function POST(request: Request) {
  try {
    const bodyResult = await readJsonBody(request);
    if (!bodyResult.ok) return bodyResult.response;

    const parsed = createUserSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return apiError("Invalid user details", 400, parsed.error.flatten());
    }
    const user = await createPlatformUser(parsed.data);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error("Failed to create platform user:", error);
    return apiError("Failed to create platform user", 500);
  }
}
