'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';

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
      setError('Accept Terms & Privacy Notice to continue.');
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
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeInput }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || 'Verification failed.');
        return;
      }
      router.push('/parent/consents');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <Link href="/" className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
            <ShieldCheck className="h-4 w-4" /> KinderPath AU
          </Link>
          <CardTitle className="text-xl">
            {step === 'form' ? 'Create parent account' : 'Verify account'}
          </CardTitle>
          <CardDescription>
            {step === 'form'
              ? 'Australian Privacy Notice (APP) sign-off.'
              : `Enter code (sandbox: ${sandboxCode})`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && <Alert variant="destructive">{error}</Alert>}

          {step === 'form' ? (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Full name</Label>
                  <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Mobile</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+61 4XX" />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Email</Label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>State</Label>
                  <Select value={stateTerritory} onChange={(e) => setStateTerritory(e.target.value)}>
                    {['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Postcode</Label>
                  <Input value={postcode} onChange={(e) => setPostcode(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>NDIS #</Label>
                  <Input value={ndisNumber} onChange={(e) => setNdisNumber(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Password (8+ chars)</Label>
                <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-xs">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
                  <span>Accept Terms of Service</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} />
                  <span>Accept Australian Privacy Notice (APP)</span>
                </label>
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? 'Creating…' : 'Continue'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-3">
              <Input
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                className="text-center font-mono tracking-widest"
              />
              <Button type="submit" disabled={loading} className="w-full">
                Verify & Continue
              </Button>
            </form>
          )}

          <p className="text-center text-xs text-muted-foreground">
            Already registered?{' '}
            <Link href="/auth/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
