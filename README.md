# Autism Therapy Platform

A full-stack **Next.js 15 + React 19** frontend paired with a **Python Starlette ASGI** backend (`backend/`) for structured autism therapy video lessons, automated step segmentation, live webcam practice alignment, and multimodal AI chat & voice support.

## Architecture

```text
├── backend/                  # Python ASGI backend service (Starlette + Uvicorn + HTTPX)
│   ├── pytest.ini            # Pytest configuration
│   ├── ruff.toml             # Ruff linter configuration
│   ├── requirements.txt      # Pip runtime dependency manifest
│   ├── vercel.json           # Vercel Python serverless routing config
│   ├── api/
│   │   └── index.py          # Vercel ASGI entrypoint
│   ├── app/
│   │   ├── main.py           # Starlette entry point, CORS & error handlers
│   │   ├── config.py         # Dynamic env settings (.env / .env.local)
│   │   ├── models/           # Typed domain models & strict validators
│   │   ├── http/             # Non-cacheable JSON errors & RFC 9110 byte-range streaming
│   │   ├── db/               # Supabase PostgREST client & row mappers
│   │   ├── storage/          # Atomic JSON stores, safe disk media & Supabase Storage
│   │   ├── ai/               # Gemini & OpenAI REST integrations, RAG, analyzer & support
│   │   ├── services/         # Practice-vs-lesson comparison engine
│   │   └── routes/           # /api/health, /api/videos, /api/practice, /api/admin, /api/ai
│   └── tests/                # Pytest unit & API contract suite
└── src/
    ├── app/                  # Next.js App Router pages & loading/error boundaries
    ├── shared/               # Frontend TypeScript types, constants, Zod schemas & formatters
    ├── server/               # Thin Next.js SSR client (`backend-client.ts`) querying Python API
    ├── client/               # Browser-only canvas telemetry, image compression & local state
    ├── components/           # Domain-grouped React UI components & Radix primitives
    └── tests/                # Node.js TypeScript unit & integration tests
```

Look at [`docs/API_COMPATIBILITY_MAP.md`](docs/API_COMPATIBILITY_MAP.md) for the complete endpoint contract matrix and architecture notes.

## Local Development (Both Services)

1. **Install frontend dependencies & copy environment template**:
   ```bash
   bun install
   ```
   Copy `.env.example` to `.env.local` and set any optional API keys (`GOOGLE_API_KEY`, `OPENAI_API_KEY`, Supabase credentials, `PYTHON_BACKEND_URL=http://127.0.0.1:8000`).

2. **Start the Python backend (`port 8000`) in Terminal 1**:
   ```bash
   bun run dev:backend
   ```
   *(Or manually on Windows: `cd backend && .venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`; on macOS/Linux: `cd backend && .venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`. First-time setup: `python -m venv backend/.venv` then `pip install -r backend/requirements.txt`.)*

3. **Start the Next.js frontend (`port 3000`) in Terminal 2**:
   ```bash
   bun run dev
   ```

Next.js `rewrites()` in `next.config.ts` forwards `/api/*` directly to `PYTHON_BACKEND_URL` (default `http://127.0.0.1:8000`), and Server Components read SSR data from the Python backend via `src/server/backend-client.ts`.

## Scripts & Verification

```bash
# Frontend (TypeScript, Node tests, Next.js build)
bun run typecheck
bun run test
bun run build
bun run check

# Python backend (Ruff lint & Pytest unit/endpoint suite)
bun run check:backend
```

## Environment Variables

- `PYTHON_BACKEND_URL`: URL of the Python backend used by Next.js SSR and `/api/*` proxy/rewrites (defaults to `http://127.0.0.1:8000`).
- `PYTHON_PORT`: Port for the Python ASGI service (defaults to `8000`).
- `CORS_ORIGINS`: Comma-separated allowed browser origins (defaults to `http://localhost:3000,http://127.0.0.1:3000`).
- `GOOGLE_API_KEY`: Optional server-only Gemini API key for RAG embeddings, multimodal video analysis, AI support, and voice transcription.
- `OPENAI_API_KEY`: Optional fallback OpenAI API key for GPT JSON completions and Whisper transcription.
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SERVICE_ROLE_KEY`: Optional Supabase Postgres & Storage credentials (falls back to `./storage` JSON indexes when unset). Keep `SUPABASE_SERVICE_ROLE_KEY` strictly on the server.
- `STORAGE_DIR`: Custom directory for local media and JSON indexes (defaults to `./storage`).
- `MAX_UPLOAD_MB`: Maximum upload size in MB (defaults to `500`).
