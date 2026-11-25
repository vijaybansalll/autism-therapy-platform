'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Loader2 } from 'lucide-react';
import { clearClientCache } from '@/lib/client-cache';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

const DEMO_ACCOUNTS = [
  { label: 'Parent', email: 'parent@example.com.au', role: 'parent' },
  { label: 'Therapist', email: 'therapist@kinderpath.com.au', role: 'therapist' },
  { label: 'Content Manager', email: 'content@kinderpath.com.au', role: 'content_manager' },
  { label: 'Admin', email: 'admin@kinderpath.com.au', role: 'admin' },
  { label: 'Super Admin', email: 'superadmin@kinderpath.com.au', role: 'super_admin' },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('parent@example.com.au');
  const [password, setPassword] = useState('DemoPass123!');
  const [error, setError] = useState<string | null>(null);
  const [loadingRole, setLoadingRole] = useState<string | null>(null);

  async function submitLogin(targetEmail: string, targetPassword: string, tag = 'form') {
    setError(null);
    setLoadingRole(tag);
    clearClientCache();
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
      const dest =
        role === 'therapist' || role === 'content_manager'
          ? '/therapist'
          : role === 'admin' || role === 'super_admin'
            ? '/admin'
            : '/parent';
      router.push(dest);
    } finally {
      setLoadingRole(null);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-14 sm:px-6">
      <div className="animate-page-enter grid w-full max-w-4xl gap-8 md:grid-cols-12">
        <Card className="md:col-span-7">
          <CardHeader className="space-y-2">
            <Link href="/" prefetch={true} className="mb-1 inline-flex items-center gap-2 text-xs font-semibold text-primary">
              <ShieldCheck className="h-4 w-4" /> KinderPath Australia
            </Link>
            <CardTitle className="text-2xl">Sign in</CardTitle>
            <CardDescription>Access your role-scoped clinical or family workspace.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {error && <Alert variant="destructive">{error}</Alert>}
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                submitLogin(email, password, 'form');
              }}
            >
              <div className="space-y-2">
                <Label>Email address</Label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Password</Label>
                  <Link href="/auth/forgot-password" prefetch={true} className="text-xs font-medium text-primary hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <Button type="submit" disabled={Boolean(loadingRole)} className="w-full">
                {loadingRole === 'form' && <Loader2 className="h-4 w-4 animate-spin" />}
                {loadingRole === 'form' ? 'Signing in…' : 'Sign In'}
              </Button>
            </form>
            <p className="text-center text-sm text-muted-foreground">
              New family?{' '}
              <Link href="/auth/register" prefetch={true} className="font-medium text-primary hover:underline">
                Create account
              </Link>
            </p>
          </CardContent>
        </Card>

        <Card className="md:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Demo Access</CardTitle>
            <CardDescription>One-click sign-in (DemoPass123!)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {DEMO_ACCOUNTS.map((acc) => {
              const spinning = loadingRole === acc.role;
              return (
                <button
                  key={acc.email}
                  type="button"
                  disabled={Boolean(loadingRole)}
                  onMouseEnter={() =>
                    router.prefetch(
                      acc.role === 'therapist' || acc.role === 'content_manager'
                        ? '/therapist'
                        : acc.role === 'admin' || acc.role === 'super_admin'
                          ? '/admin'
                          : '/parent'
                    )
                  }
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('DemoPass123!');
                    submitLogin(acc.email, 'DemoPass123!', acc.role);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border bg-card px-3.5 py-2.5 text-left text-xs transition-all duration-150 hover:border-primary/40 hover:bg-blue-50/50 active:scale-[0.98] disabled:opacity-60"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    {spinning && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
                    {acc.label}
                  </span>
                  <Badge variant="secondary">{acc.role}</Badge>
                </button>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
