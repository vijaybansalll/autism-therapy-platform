# Autism Therapy Platform

A full-stack Next.js 15 + React 19 platform for structured autism therapy video lessons, automated chapter/breakpoint segmentation, live webcam practice alignment, and multimodal AI chat & voice support.

## Architecture

```text
src/
├── app/                      # Next.js App Router pages, error boundaries & API routes
│   └── api/
│       ├── health/           # Service & storage readiness check
│       ├── videos/           # Therapy video CRUD & HTTP 206 range streaming
│       ├── practice/         # Practice submissions CRUD & streaming
│       ├── admin/            # Platform users & subscription plan pricing APIs
│       └── ai/               # AI support chat, Whisper transcription & practice review
├── shared/                   # Isomorphic types, constants, Zod schemas & formatters
├── server/                   # Server-only config, atomic JSON stores, AI engines & HTTP utilities
├── client/                   # Browser-only canvas telemetry, image compression & local state
├── components/
│   ├── layout/               # Top navigation & responsive shell
│   ├── ui/                   # Reusable Radix + Tailwind primitives & 3D mascot
│   └── features/             # Domain-grouped UI modules (admin, therapy, ai-support, account)
└── tests/                    # Bun unit & integration tests
```

## Scripts

```bash
bun run dev        # Start development server
bun run typecheck  # Strict TypeScript check
bun test           # Run unit & storage tests
bun run build      # Production Next.js build
bun run check      # Run typecheck, test suite, and production build
bun run start      # Start production server
```

## Environment Variables

Copy `.env.example` to `.env.local` and configure as needed:

- `OPENAI_API_KEY`: Optional. Enables GPT enhancement for chapters, FAQs, AI support chat, practice snapshot review, and Whisper voice transcription. Without a key, all workflows fall back cleanly to the deterministic local engines.
- `OPENAI_MODEL`: Defaults to `gpt-4o-mini`.
- `OPENAI_TIMEOUT_MS`: Upstream AI request timeout in milliseconds (default `20000`).
- `STORAGE_DIR`: Custom directory for uploaded media and JSON indexes (defaults to `./storage`).
- `MAX_UPLOAD_MB`: Maximum upload size in MB (defaults to `500`).
