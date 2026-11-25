'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, ArrowRight, UserCheck } from 'lucide-react';

const DEMO_ACCOUNTS = [
  {
    label: 'Parent Portal (Sarah Mitchell)',
    email: 'parent@example.com.au',
    desc: 'Active Guided Care plan, child Leo (5), consents, AI & home practice.',
    role: 'parent',
  },
  {
    label: 'Therapist Portal (Dr. Claire Bennett)',
    email: 'therapist@kinderpath.com.au',
    desc: 'Caseload management, practice rubric reviews, AI escalations & clinical approval.',
    role: 'therapist',
  },
  {
    label: 'Content Manager (Hannah Reid)',
    email: 'content@kinderpath.com.au',
    desc: 'Upload & prepare video drafts; strictly barred from clinical approval.',
    role: 'content_manager',
  },
  {
    label: 'Admin Portal (Liam O’Connor)',
    email: 'admin@kinderpath.com.au',
    desc: 'User/plan support, therapist assignments, settings & audit trail.',
    role: 'admin',
  },
  {
    label: 'Super Admin (Dr. Elena Vance)',
    email: 'superadmin@kinderpath.com.au',
    desc: 'Full platform governance, role escalation & release flags.',
    role: 'super_admin',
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
      router.push(
        role === 'therapist' || role === 'content_manager'
          ? '/therapist'
          : role === 'admin' || role === 'super_admin'
            ? '/admin'
            : '/parent'
      );
      router.refresh();
    } catch {
      setError('Network error while signing in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] px-4 py-12">
      <div className="grid w-full max-w-5xl gap-8 md:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm md:col-span-6">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
            <ShieldCheck className="h-5 w-5" />
            KinderPath Australia
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-teal-950">Sign in to your portal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Role-based access routes you to Parent, Therapist, Content Manager, or Admin workspaces.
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
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">Password</label>
                <Link href="/auth/forgot-password" className="text-xs font-medium text-teal-700 hover:underline">
                  Forgot password?
                </Link>
              </div>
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
            Quick Demo Access (All 5 Platform Roles)
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Click any role below to sign in with seeded records (password:{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">DemoPass123!</code>).
          </p>

          <div className="mt-4 space-y-2.5">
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
                className="w-full rounded-xl border border-slate-200 bg-[#f9fbfa] p-3.5 text-left transition hover:border-teal-600 hover:bg-teal-50/50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-950">{acc.label}</span>
                  <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-teal-800">
                    {acc.role}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">{acc.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
