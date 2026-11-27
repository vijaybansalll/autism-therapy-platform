import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createPlatformUser,
  listPlatformUsers,
} from "@/lib/platform-users-store";

export const runtime = "nodejs";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  avatarUrl: z.string().max(1_500_000).optional(),
  role: z.string().max(120).optional(),
  childName: z.string().max(120).optional(),
  childAge: z.string().max(60).optional(),
  subscriptionPlan: z
    .enum(["basic", "intermediate", "advance", "ultra"])
    .optional(),
});

export async function GET() {
  try {
    const users = await listPlatformUsers();
    return NextResponse.json({ users });
  } catch (error) {
    console.error("Failed to list platform users:", error);
    return NextResponse.json(
      { error: "Failed to load platform users" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid user details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const user = await createPlatformUser(parsed.data);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error("Failed to create platform user:", error);
    return NextResponse.json(
      { error: "Failed to create platform user" },
      { status: 500 }
    );
  }
}
