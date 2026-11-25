# KinderPath Australia — Autism Therapy Platform

A full-stack Next.js (App Router), React, TypeScript, and SQLite (`node:sqlite`) modular monolith implementing the **Autism Therapy Platform** for the Australian market.

## Implemented Capabilities

### Roles & Portals
- **Parent Portal (`/parent/*`)**: 9-step end-to-end journey — Discover (`/`), Register (`/auth/register`), Child Profile & Granular Consents (`/parent/consents`), Stripe Subscription & AUD Invoices (`/parent/billing`), Dashboard (`/parent`), Clinically Approved Video Library & Timestamp-Aware Voice/Text AI (`/parent/learn`), Live Telehealth & Parent-Initiated Home-Practice Recording (`/parent/practise`), and Segregated Progress Report (`/parent/progress`).
- **Therapist Portal (`/therapist`)**: Scoped strictly to assigned caseloads (`therapist_assignments`), home-practice rubric review queue & feedback release, AI escalation ticket resolution, custom programme creation, and video upload + automated draft preparation + clinical approval gating RAG indexing.
- **Admin Portal (`/admin`)**: User role/status management, child–therapist assignments, AUD subscription plan overview, data retention purge execution, and immutable audit logs.

### Clinical Safety & Australian Governance
- **Video Publishing Gate**: Uploaded videos undergo automated draft preparation (`summary`, `transcript`, `chapters`, `faqs`) in `pending_review` state and are **strictly excluded** from parents and `video_knowledge` RAG indexing until explicit therapist clinical approval.
- **Grounded AI Guardrails**: Captures active `videoId` and `videoTimestampSec`; verifies child access, subscription entitlement, and `ai_processing` / `voice_interactions` consents; refuses diagnostic/medical/prognostic queries and automatically creates `ai_escalations` tickets for the assigned therapist.
- **Home-Practice Rubric & Camera Rule**: Camera/mic activation is strictly parent-initiated with a persistent visible recording indicator; automated rubric evaluation is constrained to `Observed`, `Not observed`, `Unclear`, or `Unable to assess confidently`; private media is served exclusively via short-lived HMAC signed URLs (`/api/media/[token]`).

## Demo Accounts
Seeded automatically on first run (password for all: `DemoPass123!`):
- **Parent**: `parent@example.com.au`
- **Therapist**: `therapist@kinderpath.com.au`
- **Admin**: `admin@kinderpath.com.au`

## Running Locally
```bash
npm install
npm run seed
npm run dev
```

## Verification
```bash
npm run typecheck
npm run build
npm test
```
