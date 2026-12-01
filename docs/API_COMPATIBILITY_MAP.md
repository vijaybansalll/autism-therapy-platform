# API Compatibility Map & Python Backend Migration

## Framework Choice

The Python backend uses **Starlette** with **Uvicorn**, **HTTPX**, and pure-Python typed schema models:

- **Starlette** (the ASGI core beneath FastAPI) provides async request/response handling, multipart uploads, middleware, and byte-range streaming without compiled C/Rust native extensions (`.pyd` DLLs), keeping it portable even under strict Windows Application Control policies.
- **Typed Schema Models** enforce strict validation matching the TypeScript Zod schemas while preserving exact `camelCase` JSON request and response contracts.
- **HTTPX** handles async communication with Supabase PostgREST/Storage, Google Gemini (`v1beta` Interactions + Embeddings), and OpenAI APIs with explicit timeouts.

---

## Endpoint Inventory & Parity Contract

All endpoints preserve the existing `/api/...` paths, HTTP methods, status codes, `Cache-Control: no-store` error headers, and JSON shapes expected by the Next.js frontend.

| Method | Path | Request Shape | Response Shape & Status | Side Effects & Error Semantics |
| --- | --- | --- | --- | --- |
| `GET` | `/` & `/api/health` | — | `200` (ok) / `503` (degraded): `{ status, timestamp, storageReady, supabaseConfigured, supabaseReady, supabaseError?, geminiConfigured, ragEnabled, ragIndexedChunks, ragIndexedVideos, aiConfigured }` | Ensures local `STORAGE_DIR` (or Vercel `/tmp`) exists; probes Supabase `subscription_plans` and local RAG stats. |
| `GET` | `/api/videos` | Query: `published=true`, `ui=true` (optional lightweight SSR mode) | `200`: `{ videos: VideoRecord[] }` | Auto-promotes due `scheduledPublishAt` videos to `published=true` and clears `scheduledPublishAt`. |
| `POST` | `/api/videos/upload-url` | JSON: `{ fileName, contentType?, fileSize }` | `200`: `{ cloudUpload: false }` or `{ cloudUpload: true, id, storedFileName, signedUrl, token }` | Rejects non-video formats (`400`), oversized files (`413`). Creates signed Supabase upload URL when configured. |
| `POST` | `/api/videos` | JSON (`cloudVideoMetadataSchema`) **or** `multipart/form-data` (`file`, `title`, `description`, `category`, `subscriptionType`, `targetAge`, `therapyGoal`, `duration`, `width`, `height`, `published`, `posterDataUrl`, `sceneSamples`) | `201`: `{ video: VideoRecord }` | Saves video & poster, runs multimodal/deterministic analysis, persists record, indexes RAG chunks. Rolls back stored media on error. `400`/`413`/`500`. |
| `GET` | `/api/videos/{id}` | Path: `id` (`^[a-zA-Z0-9_-]{1,80}$`) | `200`: `{ video: VideoRecord }` | `400` on invalid ID, `404` when missing. |
| `PATCH` | `/api/videos/{id}` | Path: `id`; JSON: `VideoPatchRequest` (`title`, `description`, `category`, `subscriptionType`, `targetAge`, `therapyGoal`, `faqs`, `published`, `scheduledPublishAt`, `chapters`, `action: "reanalyze"`) | `200`: `{ video: VideoRecord }` | Optional AI reanalysis or chapter breakpoint recount; updates RAG index. `400`/`404`/`500`. |
| `DELETE` | `/api/videos/{id}` | Path: `id` | `200`: `{ ok: true }` | Deletes record, stored video/poster objects (local & cloud), and RAG chunks. `400`/`404`/`500`. |
| `GET` | `/api/videos/{id}/stream` | Path: `id`; Header: optional `Range` | `200`, `206` Partial Content, or `416` Range Not Satisfiable | Proxies Supabase signed URL range requests when configured; otherwise streams local disk with 2 MB chunk cap & `Cache-Control: private, max-age=3600`. |
| `GET` | `/api/practice` | Query: optional `videoId` | `200`: `{ submissions: PracticeSubmission[] }` | Filtered by valid `videoId` when provided, sorted `createdAt` desc. |
| `POST` | `/api/practice` | `multipart/form-data`: `file`, `videoId`, `learnerName?`, `notes?`, `duration?`, `posterDataUrl?`, `sceneSamples?` | `201`: `{ submission: PracticeSubmission }` | Validates video exists (`404`), size (`413`), compares practice telemetry vs lesson chapters, saves file/poster/submission. |
| `GET` | `/api/practice/{id}` | Path: `id` | `200`: `{ submission }` | `400` on invalid ID, `404` when missing. |
| `PATCH` | `/api/practice/{id}` | Path: `id`; JSON: `{ adminNote?, chapterRatings? }` | `200`: `{ submission }` | Recomputes chapter scores (`poor=35, average=58, good=78, excellent=94`), overall score/tier, sets `reviewedByAdmin=true`. |
| `DELETE` | `/api/practice/{id}` | Path: `id` | `200`: `{ ok: true }` | Removes submission record and stored video/poster media. |
| `GET` | `/api/practice/{id}/stream` | Path: `id`; Header: optional `Range` | `200`, `206`, or `416` | Streams from Supabase Storage signed URL or local disk (`video/webm` fallback). |
| `GET` | `/api/admin/plans` | — | `200`: `{ plans: SubscriptionPlanMeta[] }` | Merges stored overrides with canonical 4-tier defaults (`basic`, `intermediate`, `advance`, `ultra`). |
| `PATCH` | `/api/admin/plans` | JSON: `PlanPatchRequest` (`id` + partial tier fields) | `200`: `{ plan, plans }` | Updates plan pricing/metadata (`400` validation, `404` unknown tier). |
| `GET` | `/api/admin/users` | — | `200`: `{ users: PlatformUser[] }` | Seeds 4 demo users in local mode; returns sorted `joinedAt` desc. |
| `POST` | `/api/admin/users` | JSON: `CreateUserRequest` | `201`: `{ user: PlatformUser }` | Generates SVG data URL avatar when `avatarUrl` is omitted. |
| `PATCH` | `/api/admin/users/{id}` | Path: `id`; JSON: `UpdateUserRequest` | `200`: `{ user: PlatformUser }` | Partial update (`400`/`404`). |
| `DELETE` | `/api/admin/users/{id}` | Path: `id` | `200`: `{ ok: true }` | Removes user record (`400`/`404`). |
| `POST` | `/api/ai/support` | JSON: `SupportRequest` (`videoId`, `message` or `images`, `currentTime`, `history`, `practiceSession?`) | `200`: `{ reply, voiceSummary, citations, followUps }` | Strict single-video RAG + Gemini -> OpenAI -> deterministic fallback. |
| `POST` | `/api/ai/transcribe` | `multipart/form-data`: `audio` (`1 B .. 25 MB`) | `200`: `{ transcript, transcribed, reason? }` | Tries Gemini transcription, falls back to OpenAI Whisper. Returns `400` (missing), `413` (too large). |
| `POST` | `/api/ai/practice-session` | JSON: `PracticeSessionRequest` | `200`: `{ analysis: LivePracticeAnalysis }` | Multimodal comparison + RAG similarity weighting (`0.5 * visual + 0.3 * rag + 0.2 * movement`); enforces `0%` match when webcam activity is unrelated (`isSameActivity = false`), and filters improper checkpoints (`score < 75` or missing elements) with proof snapshots. |

---

## Frontend Integration

1. **Next.js `rewrites()` (`next.config.ts`)**: All `/api/:path*` browser and client requests are proxied directly to `${PYTHON_BACKEND_URL}/api/:path*` (default `http://127.0.0.1:8000`).
2. **Next.js Server Components (`src/server/backend-client.ts`)**: SSR pages (`src/app/page.tsx`, `src/app/subscriptions/page.tsx`, `src/app/admin/**`) fetch initial data from Python over HTTP, eliminating duplicate TypeScript backend implementations.
3. **Removed Legacy Next.js Backend**: All legacy `src/app/api/**` handlers and `src/server/{ai,config,db,http,services,storage}` modules have been removed now that the Python ASGI backend is active.

---

## Database Schema & Security Notes

- **Database Schema**: Preserves `supabase/schema.sql` (`videos`, `platform_users`, `practice_submissions`, `subscription_plans`, buckets `videos` & `practice-uploads`) with zero breaking SQL changes.
- **Secret Handling**: `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_API_KEY`, and `OPENAI_API_KEY` remain server-side only in `.env.local` / environment variables and are never sent to the browser or logged.
- **Validation & Path Safety**: Path traversal is blocked by strict regex resource IDs (`^[a-zA-Z0-9_-]{1,80}$`) and `Path.resolve()` containment checks inside `STORAGE_DIR`.
