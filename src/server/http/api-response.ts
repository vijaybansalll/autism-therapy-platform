import { NextResponse } from "next/server";
import { safeIdSchema } from "@/shared/validation/schemas";

export function apiError(
  message: string,
  status: number,
  details?: unknown
): NextResponse {
  return NextResponse.json(
    details !== undefined ? { error: message, details } : { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export function apiJson<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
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

export async function readFormData(
  request: Request
): Promise<{ ok: true; formData: FormData } | { ok: false; response: NextResponse }> {
  try {
    const formData = await request.formData();
    return { ok: true, formData };
  } catch {
    return {
      ok: false,
      response: apiError("Malformed multipart form data.", 400),
    };
  }
}

export function handleUploadError(
  error: unknown,
  fallbackMessage: string
): NextResponse {
  const isSizeLimit =
    error instanceof Error && error.message.includes("file size limit");
  return apiError(
    isSizeLimit && error instanceof Error ? error.message : fallbackMessage,
    isSizeLimit ? 413 : 500
  );
}
