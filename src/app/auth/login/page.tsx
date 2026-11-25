'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, ArrowRight, UserCheck } from 'lucide-react';

const DEMO_ACCOUNTS = [
  {
    label: 'Parent Portal (Sarah Mitchell)',
    email: 'parent@example.com.au',
    desc: 'Active Guided Care plan, child Leo (5), consents & full learning/practice suite.',
    role: 'parent',
  },
  {
    label: 'Therapist Portal (Dr. Claire Bennett)',
    email: 'therapist@kinderpath.com.au',
    desc: 'Caseload management, practice rubric reviews, AI escalations & video clinical approval.',
    role: 'therapist',
  },
  {
    label: 'Admin Portal (Liam O’Connor)',
    email: 'admin@kinderpath.com.au',
    desc: 'RBAC assignments, subscription plans, retention policies & immutable audit logs.',
    role: 'admin',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('parent@example.com.au');
  const [password, setPassword] = useState('DemoPass123!');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitLogin(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign in failed.');
        return;
      }
      const role = data.user.role;
      router.push(role === 'therapist' ? '/therapist' : role === 'admin' ? '/admin' : '/parent');
      router.refresh();
    } catch {
      setError('Network error while signing in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] px-4 py-12">
      <div className="grid w-full max-w-4xl gap-8 md:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm md:col-span-6">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
            <ShieldCheck className="h-5 w-5" />
            KinderPath Australia
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-teal-950">Sign in to your portal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Role-based access routes you to your Parent, Therapist, or Admin workspace.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submitLogin(email, password);
            }}
          >
            <div>
              <label className="block text-sm font-medium text-slate-700">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? 'Signing in…' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            New family?{' '}
            <Link href="/auth/register" className="font-semibold text-teal-700 hover:underline">
              Create a Parent Account
            </Link>
          </p>
        </div>

        <div className="rounded-2xl border border-teal-900/10 bg-white p-7 shadow-sm md:col-span-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-teal-900">
            <UserCheck className="h-4 w-4 text-teal-700" />
            Quick Demo Access (All Portals)
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Click any role below to sign in immediately with seeded Australian demo records (password: <code className="rounded bg-slate-100 px-1 py-0.5">DemoPass123!</code>).
          </p>

          <div className="mt-4 space-y-3">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={loading}
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('DemoPass123!');
                  submitLogin(acc.email, 'DemoPass123!');
                }}
                className="w-full rounded-xl border border-slate-200 bg-[#f9fbfa] p-4 text-left transition hover:border-teal-600 hover:bg-teal-50/50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-teal-950">{acc.label}</span>
                  <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-teal-800">
                    {acc.role}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{acc.desc}</p>
                <p className="mt-1.5 font-mono text-[11px] text-slate-500">{acc.email}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
