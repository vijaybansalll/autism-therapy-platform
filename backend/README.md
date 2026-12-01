# Autism Therapy Platform — Python Backend

Self-contained Python ASGI backend powered by **Starlette**, **Uvicorn**, **HTTPX**, and typed pure-Python schemas.

## Directory Structure

```text
backend/
├── pytest.ini               # Pytest discovery & warning configuration
├── ruff.toml                # Ruff linter configuration
├── requirements.txt         # Runtime pip dependencies for production & Vercel
├── vercel.json              # Vercel @vercel/python routing for api/index.py
├── api/
│   └── index.py             # Vercel Python serverless ASGI entrypoint
├── app/
│   ├── main.py              # Starlette ASGI entry point, CORS, and error handlers
│   ├── config.py            # Environment loading (.env / .env.local) & runtime settings
│   ├── models/domain.py     # Typed schemas, request validators, and domain constants
│   ├── http/                # Standard JSON error responses & RFC 9110 media range streaming
│   ├── db/                  # Supabase PostgREST client & Postgres-to-camelCase mappers
│   ├── storage/             # Local atomic JSON stores, disk media safety & Supabase Storage
│   ├── ai/                  # Gemini & OpenAI REST clients, RAG engine, video analyzer, support engine
│   ├── services/            # Deterministic practice-vs-lesson comparator
│   ├── utils/               # Timestamp & SVG avatar formatters
│   └── routes/              # /api/health, /api/videos, /api/practice, /api/admin, /api/ai
└── tests/                   # Pytest unit & endpoint contract test suite
```

## Setup & Local Run

```bash
python -m venv backend/.venv
# Windows PowerShell (install runtime + dev tools):
backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt pytest ruff
# Run ASGI server:
cd backend
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

On macOS/Linux:

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
cd backend && .venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Verification

```bash
# Lint & tests (Windows PowerShell)
backend\.venv\Scripts\python.exe -m ruff check backend
backend\.venv\Scripts\python.exe -m pytest backend -v
```

## Vercel Deployment (`backend` Root Directory)

- **Root Directory**: `backend`
- **Build Command**: leave empty (`None`)
- **Output Directory**: leave empty (`N/A`)
- **Install Command**: leave default (`pip install -r requirements.txt`)
- **Required Environment Variables**:
  - `GOOGLE_API_KEY`
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `CORS_ORIGINS` (your deployed Next.js URL, e.g. `https://your-app.vercel.app`)
  - Optional: `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_TRANSCRIBE_MODEL`, `GEMINI_TIMEOUT_MS`, `OPENAI_API_KEY`, `MAX_UPLOAD_MB`
- Set `PYTHON_BACKEND_URL` on your **frontend** Vercel project to the deployed backend URL.
