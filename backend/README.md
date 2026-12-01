# Autism Therapy Platform — Python Backend

Self-contained Python ASGI backend powered by **Starlette**, **Uvicorn**, **HTTPX**, and typed pure-Python schemas.

## Directory Structure

```text
backend/
├── pyproject.toml           # Project dependencies, pytest & ruff configuration
├── requirements.txt         # Standard pip requirements list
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
# Windows PowerShell:
backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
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
