'use client';

import { useEffect, useState } from 'react';
import { Check, RefreshCw, Loader2 } from 'lucide-react';
import { useParentPortal } from '@/components/ParentPortalProvider';
import { fetchWithCache } from '@/lib/client-cache';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface Plan {
  id: string;
  code: string;
  name: string;
  description: string;
  price_aud_cents: number;
  features: string[];
}

export default function ParentBillingPage() {
  const { refreshSession, toast } = useParentPortal();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [entitlements, setEntitlements] = useState<{ hasActiveSubscription: boolean; planCode: string | null } | null>(null);
  const [activeSub, setActiveSub] = useState<{ id: string; cancel_at_period_end: number } | null>(null);
  const [payments, setPayments] = useState<
    { id: string; invoice_number: string; amount_aud_cents: number; status: string; created_at: string }[]
  >([]);
  const [processingPlanId, setProcessingPlanId] = useState<string | null>(null);

  async function loadBilling() {
    await Promise.all([
      fetchWithCache<{ plans: Plan[] }>('plans', '/api/subscriptions/plans', (d) => setPlans(d.plans || [])),
      fetchWithCache<{
        entitlements: typeof entitlements;
        subscriptions: { id: string; status: string; cancel_at_period_end: number }[];
        payments: typeof payments;
      }>('billing', '/api/subscriptions/checkout', (d) => {
        setEntitlements(d.entitlements || null);
        setActiveSub((d.subscriptions || []).find((s) => s.status === 'active') || null);
        setPayments(d.payments || []);
      }),
    ]);
  }

  useEffect(() => {
    loadBilling();
  }, []);

  async function handleSubscribe(planId: string) {
    setProcessingPlanId(planId);
    try {
      const checkoutRes = await fetch('/api/subscriptions/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      const checkoutData = await checkoutRes.json();
      if (!checkoutRes.ok) {
        toast(checkoutData.error || 'Checkout failed', 'error');
        return;
      }
      const webhookRes = await fetch('/api/webhooks/stripe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(checkoutData.webhookPayload),
      });
      const webhookData = await webhookRes.json();
      if (webhookRes.ok) {
        toast(`Plan active • Invoice ${webhookData.invoiceNumber}`);
        await Promise.all([loadBilling(), refreshSession()]);
      } else {
        toast(webhookData.error || 'Webhook failed', 'error');
      }
    } finally {
      setProcessingPlanId(null);
    }
  }

  async function toggleRenewal() {
    if (!activeSub) return;
    const nextCancel = activeSub.cancel_at_period_end === 0;
    const res = await fetch('/api/subscriptions/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscriptionId: activeSub.id, cancelAtPeriodEnd: nextCancel }),
    });
    if (res.ok) {
      setActiveSub({ ...activeSub, cancel_at_period_end: nextCancel ? 1 : 0 });
      toast(nextCancel ? 'Renewal paused until period end' : 'Auto-renewal resumed');
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Subscription & Invoices</h1>
          <p className="text-sm text-muted-foreground">AUD plans with NDIS-ready tax invoices.</p>
        </div>
        {activeSub && (
          <Button variant="outline" size="sm" onClick={toggleRenewal}>
            <RefreshCw className="h-3.5 w-3.5" />
            {activeSub.cancel_at_period_end ? 'Resume Renewal' : 'Cancel Renewal'}
          </Button>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {plans.length === 0 ? (
          <>
            <Skeleton className="h-72 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </>
        ) : (
          plans.map((plan) => {
            const isCurrent = entitlements?.hasActiveSubscription && entitlements.planCode === plan.code;
            const busy = processingPlanId === plan.id;
            return (
              <Card key={plan.id} className={isCurrent ? 'border-primary ring-1 ring-primary/20' : ''}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>{plan.name}</CardTitle>
                    {isCurrent && <Badge>{activeSub?.cancel_at_period_end ? 'Ending' : 'Active'}</Badge>}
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
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
                <CardFooter>
                  <Button
                    variant={isCurrent ? 'secondary' : 'default'}
                    disabled={isCurrent || busy}
                    onClick={() => handleSubscribe(plan.id)}
                    className="w-full"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {isCurrent ? 'Current Plan' : busy ? 'Processing…' : 'Select Plan'}
                  </Button>
                </CardFooter>
              </Card>
            );
          })
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground">
                    No invoices yet.
                  </TableCell>
                </TableRow>
              ) : (
                payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono font-medium">{p.invoice_number}</TableCell>
                    <TableCell>${(p.amount_aud_cents / 100).toFixed(2)} AUD</TableCell>
                    <TableCell>
                      <Badge variant="success">{p.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(p.created_at).toLocaleDateString('en-AU')}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </main>
  );
}
