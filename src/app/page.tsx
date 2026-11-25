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
  { icon: Video, title: 'Therapist-Approved Videos', desc: 'Reviewed and signed off before parent release.' },
  { icon: Sparkles, title: 'Grounded AI Coaching', desc: 'Answers from approved transcripts; escalates uncertainty.' },
  { icon: Lock, title: 'Granular Consent', desc: 'Independent opt-in for AI, voice, camera & sharing.' },
  { icon: Stethoscope, title: 'Separated Reviews', desc: 'Clinician feedback kept distinct from AI observations.' },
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
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <ShieldCheck className="h-4 w-4" />
            </span>
            KinderPath AU
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/auth/login"
              className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-secondary"
            >
              Sign In
            </Link>
            <Link
              href="/auth/register"
              className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-4 py-14 sm:px-6">
        {/* Minimal Hero */}
        <section className="mx-auto max-w-2xl text-center">
          <Badge variant="secondary">Australian Privacy & Clinical Governance</Badge>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Therapist-approved autism coaching for families.
          </h1>
          <p className="mt-3 text-sm text-muted-foreground sm:text-base">
            Approved video pathways, grounded voice/text AI support, live telehealth, and rubric-structured home practice.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/auth/register"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Start Onboarding <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex h-9 items-center rounded-md border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
            >
              Demo Portals
            </Link>
          </div>
        </section>

        {/* 4 Core Pillars */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title}>
                <CardHeader className="pb-2">
                  <Icon className="h-4 w-4 text-primary" />
                  <CardTitle className="pt-2 text-sm">{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </section>

        {/* Subscription Plans */}
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-xl font-semibold tracking-tight">Plans (AUD)</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Itemised NDIS-ready tax invoices via Stripe.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {plans.map((plan) => {
              const features = JSON.parse(plan.features_json || '[]') as string[];
              const featured = plan.code === 'guided';
              return (
                <Card key={plan.id} className={featured ? 'border-primary ring-1 ring-primary/20' : ''}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle>{plan.name}</CardTitle>
                      {featured && <Badge>Popular</Badge>}
                    </div>
                    <CardDescription>{plan.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-2xl font-bold">
                      ${(plan.price_aud_cents / 100).toFixed(0)}
                      <span className="text-xs font-normal text-muted-foreground"> AUD / mo</span>
                    </p>
                    <Separator />
                    <ul className="space-y-2 text-xs text-muted-foreground">
                      {features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter>
                    <Link
                      href="/auth/register"
                      className={`inline-flex h-9 w-full items-center justify-center rounded-md text-xs font-medium ${
                        featured
                          ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                          : 'border border-border bg-card hover:bg-secondary'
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

      <footer className="border-t border-border bg-card py-6 text-center text-xs text-muted-foreground">
        Australian Privacy Principles (APP) aligned • Educational coaching platform, not a diagnostic medical device.
      </footer>
    </div>
  );
}
