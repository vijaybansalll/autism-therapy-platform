'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard, CheckCircle2, Receipt, RefreshCw } from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';
import type { UserRole } from '@/lib/types';

interface Plan {
  id: string;
  code: string;
  name: string;
  description: string;
  price_aud_cents: number;
  features: string[];
}

export default function ParentBillingPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ fullName: string; role: UserRole } | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [entitlements, setEntitlements] = useState<{
    hasActiveSubscription: boolean;
    planCode: string | null;
    planName: string | null;
  } | null>(null);
  const [activeSub, setActiveSub] = useState<{
    id: string;
    plan_name: string;
    status: string;
    cancel_at_period_end: number;
    current_period_end: string | null;
  } | null>(null);
  const [payments, setPayments] = useState<
    { id: string; invoice_number: string; amount_aud_cents: number; status: string; created_at: string }[]
  >([]);
  const [processingPlanId, setProcessingPlanId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  async function load() {
    const meRes = await fetch('/api/auth/me');
    const meData = await meRes.json();
    if (!meData.user) {
      router.push('/auth/login');
      return;
    }
    setUser(meData.user);

    const [pRes, bRes] = await Promise.all([
      fetch('/api/subscriptions/plans'),
      fetch('/api/subscriptions/checkout'),
    ]);
    const [pData, bData] = await Promise.all([pRes.json(), bRes.json()]);
    setPlans(pData.plans || []);
    setEntitlements(bData.entitlements || null);
    const active = (bData.subscriptions || []).find((s: { status: string }) => s.status === 'active') || null;
    setActiveSub(active);
    setPayments(bData.payments || []);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubscribe(planId: string) {
    setProcessingPlanId(planId);
    setBanner(null);
    try {
      const checkoutRes = await fetch('/api/subscriptions/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      const checkoutData = await checkoutRes.json();
      if (!checkoutRes.ok) {
        setBanner(checkoutData.error || 'Checkout failed.');
        return;
      }

      const webhookRes = await fetch('/api/webhooks/stripe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(checkoutData.webhookPayload),
      });
      const webhookData = await webhookRes.json();
      if (webhookRes.ok) {
        setBanner(
          `Subscription activated via Stripe webhook! Invoice ${webhookData.invoiceNumber} generated (AUD).`
        );
        await load();
      } else {
        setBanner(webhookData.error || 'Webhook confirmation failed.');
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
      body: JSON.stringify({
        subscriptionId: activeSub.id,
        cancelAtPeriodEnd: nextCancel,
      }),
    });
    if (res.ok) {
      setBanner(
        nextCancel
          ? 'Auto-renewal cancelled. Your access continues until the end of your current billing period.'
          : 'Auto-renewal resumed.'
      );
      await load();
    }
  }

  if (!user) return <div className="p-8 text-center text-sm text-slate-500">Loading billing…</div>;

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <PortalNav userName={user.fullName} role={user.role} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-teal-950">Subscription, Renewals & AUD Billing</h1>
            <p className="text-sm text-slate-600">
              Step 5: Stripe checkout, webhook entitlement updates, renewal control, and itemised AUD invoices.
            </p>
          </div>
          {activeSub && (
            <button
              type="button"
              onClick={toggleRenewal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {activeSub.cancel_at_period_end
                ? 'Renewal Paused (Click to Resume)'
                : 'Cancel Auto-Renewal'}
            </button>
          )}
        </div>

        {banner && (
          <div className="rounded-xl border border-teal-300 bg-teal-50 p-4 text-sm font-medium text-teal-900">
            {banner}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = entitlements?.hasActiveSubscription && entitlements.planCode === plan.code;
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-6 ${
                  isCurrent ? 'border-teal-700 bg-white ring-2 ring-teal-700/20' : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-teal-950">{plan.name}</h2>
                    {isCurrent && (
                      <span className="rounded-full bg-teal-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                        {activeSub?.cancel_at_period_end ? 'Cancels Period End' : 'Active'}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-slate-600">{plan.description}</p>
                  <p className="mt-4 text-3xl font-bold text-teal-950">
                    ${(plan.price_aud_cents / 100).toFixed(0)}{' '}
                    <span className="text-xs font-normal text-slate-500">AUD / mo</span>
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-700">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || processingPlanId === plan.id}
                  onClick={() => handleSubscribe(plan.id)}
                  className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${
                    isCurrent
                      ? 'bg-slate-100 text-slate-500'
                      : 'bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60'
                  }`}
                >
                  <CreditCard className="h-4 w-4" />
                  {isCurrent
                    ? 'Current Plan'
                    : processingPlanId === plan.id
                      ? 'Confirming Stripe Webhook…'
                      : 'Select & Pay (AUD)'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-teal-700" />
            <h2 className="text-base font-bold text-teal-950">Tax Invoices & Stripe Payment History</h2>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4">Invoice #</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody>
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-slate-500">
                      No payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="py-2.5 pr-4 font-mono font-semibold text-teal-950">{p.invoice_number}</td>
                      <td className="py-2.5 pr-4">${(p.amount_aud_cents / 100).toFixed(2)} AUD</td>
                      <td className="py-2.5 pr-4">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {p.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-600">{new Date(p.created_at).toLocaleDateString('en-AU')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
