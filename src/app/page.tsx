import Link from 'next/link';
import { ShieldCheck, Check, ArrowRight, Video, Sparkles, Lock, Stethoscope } from 'lucide-react';
import { ensureSeeded } from '@/db/seed';
import { queryAll } from '@/db/client';
import { PublicLandingWidgets } from '@/components/PublicLandingWidgets';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

export const revalidate = 60;

const PILLARS = [
  { icon: Video, title: 'Therapist-Approved Videos', desc: 'Clinically reviewed before parent release.' },
  { icon: Sparkles, title: 'Grounded AI Coaching', desc: 'Answers strictly from approved transcripts.' },
  { icon: Lock, title: 'Granular Consent', desc: 'Independent controls for AI, voice & camera.' },
  { icon: Stethoscope, title: 'Separated Reviews', desc: 'Clinician notes kept distinct from automation.' },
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
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <ShieldCheck className="h-4 w-4" />
            </span>
            KinderPath Australia
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/auth/login"
              prefetch={true}
              className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-secondary"
            >
              Sign In
            </Link>
            <Link
              href="/auth/register"
              prefetch={true}
              className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs transition-colors hover:bg-blue-800"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        {/* Hero */}
        <section className="mx-auto max-w-2xl text-center">
          <Badge variant="secondary" className="px-3 py-1 text-xs font-medium text-primary">
            Australian Privacy & Clinical Governance
          </Badge>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
            Therapist-approved autism coaching for families.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-600">
            Approved video pathways, grounded voice and text AI support, live telehealth sessions, and structured home practice.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/auth/register"
              prefetch={true}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground shadow-xs transition-all active:scale-[0.98] hover:bg-blue-800"
            >
              Start Onboarding <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/auth/login"
              prefetch={true}
              className="inline-flex h-11 items-center rounded-lg border border-border bg-card px-6 text-sm font-medium text-slate-700 shadow-xs transition-all active:scale-[0.98] hover:bg-secondary"
            >
              Explore Demo Portals
            </Link>
          </div>
        </section>

        {/* 4 Core Pillars */}
        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="transition-shadow hover:shadow-md">
                <CardHeader className="pb-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <CardTitle className="pt-3 text-[15px]">{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </section>

        {/* Subscription Plans */}
        <section className="space-y-8">
          <div className="mx-auto max-w-lg text-center">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Transparent Plans (AUD)</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Itemised NDIS-ready tax invoices issued automatically via Stripe.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {plans.map((plan) => {
              const features = JSON.parse(plan.features_json || '[]') as string[];
              const featured = plan.code === 'guided';
              return (
                <Card
                  key={plan.id}
                  className={
                    featured
                      ? 'flex flex-col justify-between border-primary/60 ring-1 ring-primary/20 shadow-md'
                      : 'flex flex-col justify-between'
                  }
                >
                  <div>
                    <CardHeader>
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle>{plan.name}</CardTitle>
                        {featured && <Badge>Recommended</Badge>}
                      </div>
                      <CardDescription>{plan.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      <p className="tabular-nums text-3xl font-bold tracking-tight text-slate-900">
                        ${(plan.price_aud_cents / 100).toFixed(0)}
                        <span className="text-sm font-normal text-muted-foreground"> AUD / month</span>
                      </p>
                      <Separator />
                      <ul className="space-y-2.5 text-sm text-slate-600">
                        {features.map((f) => (
                          <li key={f} className="flex items-start gap-2.5">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </div>
                  <CardFooter>
                    <Link
                      href="/auth/register"
                      prefetch={true}
                      className={`inline-flex h-10 w-full items-center justify-center rounded-lg text-sm font-medium transition-all active:scale-[0.98] ${
                        featured
                          ? 'bg-primary text-primary-foreground hover:bg-blue-800'
                          : 'border border-border bg-card text-slate-700 hover:bg-secondary'
                      }`}
                    >
                      Choose {plan.name}
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Help & Contact */}
        <PublicLandingWidgets />
      </main>

      <footer className="border-t border-border bg-card py-8 text-center text-xs text-muted-foreground">
        Australian Privacy Principles (APP) aligned • Educational coaching platform, not a diagnostic medical device.
      </footer>
    </div>
  );
}
