'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, KeyRound } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        newPassword: step === 'reset' ? newPassword : undefined,
      }),
    });
    const data = await res.json();
    setMessage(data.message || data.error);
    if (res.ok && step === 'request') {
      setStep('reset');
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
          <ShieldCheck className="h-5 w-5" />
          KinderPath Australia
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-teal-950">Password Recovery</h1>
        <p className="mt-1 text-xs text-slate-600">
          Recover access to your parent or staff account securely.
        </p>

        {message && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-900">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          {step === 'reset' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          )}
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <KeyRound className="h-4 w-4" />
            {step === 'request' ? 'Request Recovery Link' : 'Update Password'}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-600">
          <Link href="/auth/login" className="font-semibold text-teal-700 hover:underline">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
