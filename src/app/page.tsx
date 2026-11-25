import Link from 'next/link';
import {
  ShieldCheck,
  Video,
  Mic,
  UserCheck,
  CheckCircle2,
  Lock,
  Sparkles,
  FileCheck2,
  ArrowRight,
  Stethoscope,
} from 'lucide-react';
import { ensureSeeded } from '@/db/seed';
import { queryAll } from '@/db/client';
import { PublicLandingWidgets } from '@/components/PublicLandingWidgets';

export const dynamic = 'force-dynamic';

const JOURNEY_STEPS = [
  { step: '1. Discover', desc: 'Explore services, AUD plans & clinical guardrails.' },
  { step: '2. Register', desc: 'Verified parent account with APP privacy sign-off.' },
  { step: '3. Child Profile', desc: 'Minimal details, guardianship & child assent.' },
  { step: '4. Granular Consent', desc: 'Toggle AI, voice, camera & sharing independently.' },
  { step: '5. Subscribe', desc: 'Secure Stripe checkout unlocking plan features.' },
  { step: '6. Dashboard', desc: 'Assigned pathways, next steps & upcoming sessions.' },
  { step: '7. Learn', desc: 'Approved videos + timestamp-aware voice/text AI.' },
  { step: '8. Practise', desc: 'Live telehealth or parent-initiated home recording.' },
  { step: '9. Progress', desc: 'Therapist reviews separated from AI observations.' },
];

const FAQS = [
  {
    q: 'How does the platform prevent AI hallucinations or unsafe clinical advice?',
    a: 'Our AI assistant only retrieves from video transcripts, chapters, and FAQs that have received explicit clinical sign-off from an Australian-registered therapist. It is strictly barred from diagnosing conditions, recommending medications, or predicting outcomes, and automatically escalates clinical questions to your assigned therapist.',
  },
  {
    q: 'Can the camera or microphone ever turn on automatically?',
    a: 'Never. Silent camera or microphone activation is strictly prohibited. Practice recording requires explicit parent consent plus a manual parent click, and displays a permanent visible recording indicator at all times.',
  },
  {
    q: 'Is this aligned with Australian Privacy Principles (APPs) & NDIS?',
    a: 'Yes. Data is governed under the Australian Privacy Act (APPs), stored in Sydney (ap-southeast-2), supports itemised AUD invoices for self/plan-managed NDIS participants, and separates automated rubric observations from certified therapist evaluations.',
  },
];

export default async function HomePage() {
  await ensureSeeded();
  const plans = queryAll<{
    id: string;
    code: string;
    name: string;
    description: string;
    price_aud_cents: number;
    features_json: string;
  }>(`SELECT id, code, name, description, price_aud_cents, features_json FROM subscription_plans WHERE active = 1 ORDER BY price_aud_cents ASC`);

  return (
    <div className="min-h-screen bg-[#f6f8f7] text-[#132a27]">
      {/* Top Bar */}
      <header className="border-b border-teal-900/10 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-base font-bold tracking-tight text-teal-950">KinderPath Australia</p>
              <p className="text-xs text-slate-500">Clinically Governed Autism Therapy Platform</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/auth/login"
              className="rounded-lg border border-teal-800/20 px-4 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50"
            >
              Sign In
            </Link>
            <Link
              href="/auth/register"
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-18">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-700/20">
              <Lock className="h-3.5 w-3.5" />
              Australian Privacy Principles (APP) & TGA-Aware Governance
            </div>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-teal-950 sm:text-5xl">
              Therapist-approved autism coaching for Australian families.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-600">
              Access clinically reviewed video pathways, a safety-guarded AI assistant grounded strictly in approved transcripts, live telehealth sessions, and rubric-structured home practice feedback.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/auth/register"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                Start Parent Onboarding
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/auth/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Explore All Demo Portals
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-teal-900/10 bg-white p-6 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-teal-800">
                Clinical & Safety Architecture
              </h2>
              <ul className="mt-4 space-y-3.5 text-sm text-slate-700">
                <li className="flex items-start gap-3">
                  <Video className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <span>
                    <strong>Separation of Publishing & Clinical Approval:</strong> Content managers draft materials, while only authorised therapists can clinically approve videos for parents & AI indexing.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <span>
                    <strong>Zero-Hallucination AI Guardrails:</strong> Captures active video ID & timestamp; cites approved steps or escalates to your therapist.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Mic className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <span>
                    <strong>Granular Consent & Child Assent:</strong> Independent opt-in/withdrawal for AI, voice, camera, private storage & sharing.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Stethoscope className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <span>
                    <strong>Segregated Progress Reporting:</strong> Certified therapist evaluations are always clearly separated from automated rubric observations.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 9-Step Parent Journey */}
      <section className="border-y border-teal-900/10 bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-teal-950">End-to-End 9-Step Parent Journey</h2>
          <p className="mt-1 text-sm text-slate-600">
            Every stage enforces consent, subscription entitlements, and clinical safety checks on the server.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-9">
            {JOURNEY_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-3.5"
              >
                <p className="text-xs font-bold text-teal-800">{item.step}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Subscription Plans */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-teal-950">Australian Subscription Plans (AUD)</h2>
          <p className="mt-2 text-sm text-slate-600">
            Itemised AUD invoices generated automatically via Stripe webhooks for NDIS self/plan-managed claiming.
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {plans.map((plan) => {
            const features = JSON.parse(plan.features_json || '[]') as string[];
            const highlighted = plan.code === 'guided';
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-6 shadow-sm ${
                  highlighted
                    ? 'border-teal-700 bg-white ring-2 ring-teal-700/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-teal-950">{plan.name}</h3>
                    {highlighted && (
                      <span className="rounded-full bg-teal-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{plan.description}</p>
                  <p className="mt-5 text-3xl font-bold text-teal-950">
                    ${(plan.price_aud_cents / 100).toFixed(0)}{' '}
                    <span className="text-sm font-normal text-slate-500">AUD / month</span>
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                    {features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href="/auth/register"
                  className={`mt-6 block rounded-xl px-4 py-2.5 text-center text-sm font-semibold ${
                    highlighted
                      ? 'bg-teal-700 text-white hover:bg-teal-800'
                      : 'border border-teal-700 text-teal-800 hover:bg-teal-50'
                  }`}
                >
                  Select {plan.name}
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Public General Platform Assistant & Contact Form */}
      <PublicLandingWidgets />

      {/* FAQs & Clinical Notice */}
      <section className="border-t border-teal-900/10 bg-white py-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-teal-950">Clinical Governance & FAQs</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {FAQS.map((faq) => (
              <div key={faq.q} className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-5">
                <h3 className="text-sm font-semibold text-teal-950">{faq.q}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{faq.a}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <div className="flex items-center gap-2.5">
              <FileCheck2 className="h-5 w-5 shrink-0 text-amber-700" />
              <span>
                <strong>Regulatory & Blueprint Notice:</strong> Proposed product blueprint; clinical workflows, child consent, privacy, retention & AI require Australian professional sign-off before launch.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-amber-800" />
              <span>Australian Privacy Act (APPs) & ap-southeast-2 Aligned</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
