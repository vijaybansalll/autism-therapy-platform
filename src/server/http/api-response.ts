import { NextResponse } from "next/server";
import { safeIdSchema } from "@/shared/validation/schemas";

export function apiError(
  message: string,
  status: number,
  details?: unknown
): NextResponse {
  return NextResponse.json(
    details !== undefined ? { error: message, details } : { error: message },
    { status }
  );
}

export function parseSafeId(rawId: string): string | null {
  const parsed = safeIdSchema.safeParse(rawId);
  return parsed.success ? parsed.data : null;
}

export async function readJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: apiError("Malformed JSON request body.", 400),
    };
  }
}
