'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';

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
    if (res.ok && step === 'request') setStep('reset');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Link href="/" className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
            <ShieldCheck className="h-4 w-4" /> KinderPath AU
          </Link>
          <CardTitle>Reset password</CardTitle>
          <CardDescription>Recover account access.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {message && <Alert variant="info">{message}</Alert>}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {step === 'reset' && (
              <div className="space-y-1">
                <Label>New password</Label>
                <Input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
            )}
            <Button type="submit" className="w-full">
              {step === 'request' ? 'Send Recovery' : 'Update Password'}
            </Button>
          </form>
          <p className="text-center text-xs text-muted-foreground">
            <Link href="/auth/login" className="text-primary hover:underline">
              Back to Sign In
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
