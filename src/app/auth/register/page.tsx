'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, ArrowRight, CheckCircle2 } from 'lucide-react';

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<'form' | 'verify'>('form');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [stateTerritory, setStateTerritory] = useState('VIC');
  const [postcode, setPostcode] = useState('');
  const [ndisNumber, setNdisNumber] = useState('');
  const [password, setPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);

  const [sandboxCode, setSandboxCode] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!acceptTerms || !acceptPrivacy) {
      setError('You must accept the Terms of Service and Australian Privacy Notice (APP).');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          stateTerritory,
          postcode,
          ndisParticipantNumber: ndisNumber || undefined,
          password,
          acceptTerms: true,
          acceptPrivacy: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        return;
      }
      setSandboxCode(data.sandboxVerificationCode || '000000');
      setCodeInput(data.sandboxVerificationCode || '000000');
      setStep('verify');
    } catch {
      setError('Network error during registration.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Verification failed.');
        return;
      }
      router.push('/parent/consents');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] px-4 py-10">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
          <ShieldCheck className="h-5 w-5" />
          KinderPath Australia
        </Link>

        {step === 'form' ? (
          <>
            <h1 className="mt-3 text-2xl font-bold text-teal-950">Create your Parent Account</h1>
            <p className="mt-1 text-sm text-slate-600">
              Step 2 of 9: Register and accept the Australian Privacy Notice (APP v1.2).
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Full Name</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Alex Taylor"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Australian Mobile</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+61 4XX XXX XXX"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="parent@family.com.au"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">State / Territory</label>
                  <select
                    value={stateTerritory}
                    onChange={(e) => setStateTerritory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Postcode</label>
                  <input
                    value={postcode}
                    onChange={(e) => setPostcode(e.target.value)}
                    placeholder="3000"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">NDIS # (Optional)</label>
                  <input
                    value={ndisNumber}
                    onChange={(e) => setNdisNumber(e.target.value)}
                    placeholder="430XXXXXX"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-[#f9fbfa] p-4 text-xs text-slate-700">
                <label className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
                  />
                  <span>
                    I accept the <strong>Terms of Service</strong> and acknowledge that KinderPath AU provides parent-coaching resources, not emergency or diagnostic medical care.
                  </span>
                </label>
                <label className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={acceptPrivacy}
                    onChange={(e) => setAcceptPrivacy(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
                  />
                  <span>
                    I have read the <strong>Australian Privacy Notice (APP v1.2)</strong> regarding sensitive health information, private media storage, and explicit consent controls.
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {loading ? 'Creating account…' : 'Register & Verify Email/Mobile'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-3 text-2xl font-bold text-teal-950">Verify Your Email / Mobile</h1>
            <p className="mt-1 text-sm text-slate-600">
              Enter the 6-digit verification code sent to <strong>{email}</strong> (sandbox code:{' '}
              <code className="rounded bg-teal-50 px-1.5 py-0.5 font-bold text-teal-900">{sandboxCode}</code>).
            </p>
            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {error}
              </div>
            )}
            <form onSubmit={handleVerify} className="mt-5 space-y-4">
              <input
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono text-lg tracking-widest"
              />
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <CheckCircle2 className="h-4 w-4" />
                {loading ? 'Verifying…' : 'Confirm Verification & Add Child Profile'}
              </button>
            </form>
          </>
        )}

        <p className="mt-4 text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link href="/auth/login" className="font-semibold text-teal-700 hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
