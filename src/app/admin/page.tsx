'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, Loader2 } from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PortalPageSkeleton } from '@/components/ui/skeleton';
import { isAdminRole, type UserRole } from '@/lib/types';

export default function AdminPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ fullName: string; role: UserRole } | null>(null);
  const [data, setData] = useState<{
    users: { id: string; email: string; full_name: string; role: UserRole; status: 'active' | 'suspended'; ahpra_registration: string | null }[];
    children: { id: string; first_name: string; age_years: number; parent_name: string; therapist_user_id: string | null }[];
    payments: { id: string; invoice_number: string; user_name: string; amount_aud_cents: number }[];
    settings: { key: string; value: string }[];
    enquiries: { id: string; full_name: string; email: string; state_territory: string; topic: string; message: string }[];
    auditLogs: { id: string; actor_name: string | null; actor_role: string | null; action: string; entity_type: string; created_at: string }[];
  } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  async function loadOverview() {
    const meRes = await fetch('/api/auth/me');
    const meData = await meRes.json();
    if (!meData.user) {
      router.push('/auth/login');
      return;
    }
    if (!isAdminRole(meData.user.role)) {
      router.push(meData.user.role === 'therapist' || meData.user.role === 'content_manager' ? '/therapist' : '/parent');
      return;
    }
    setUser(meData.user);
    const res = await fetch('/api/admin/overview');
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sendAction(payload: Record<string, unknown>, msg: string) {
    setBanner(null);
    setBusyAction(true);
    const res = await fetch('/api/admin/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    setBusyAction(false);
    if (res.ok) {
      setBanner(
        out.deletedExpiredRecordings !== undefined
          ? `Purged ${out.deletedExpiredRecordings} expired recordings.`
          : msg
      );
      await loadOverview();
    } else {
      setBanner(out.error || 'Action failed.');
    }
  }

  if (!user || !data) {
    return (
      <div className="min-h-screen bg-background">
        <div className="h-14 border-b border-border bg-card" />
        <PortalPageSkeleton />
      </div>
    );
  }

  const therapists = data.users.filter((u) => u.role === 'therapist');

  return (
    <div className="min-h-screen bg-background">
      <PortalNav userName={user.fullName} role={user.role} />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Governance & Admin</h1>
            <p className="text-sm text-muted-foreground">Users, caseloads, feature flags, and audit log.</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={busyAction}
            onClick={() => sendAction({ action: 'run_retention_purge' }, 'Retention purge complete.')}
          >
            {busyAction ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            Retention Purge
          </Button>
        </div>

        {banner && <Alert variant="info">{banner}</Alert>}

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Users & Roles</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <p className="font-medium">{u.full_name}</p>
                        <p className="text-[11px] text-muted-foreground">{u.email}</p>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={u.role}
                          onChange={(e) =>
                            sendAction(
                              { action: 'update_user', userId: u.id, role: e.target.value, status: u.status },
                              `Updated ${u.full_name}.`
                            )
                          }
                          className="h-8 text-xs"
                        >
                          <option value="parent">parent</option>
                          <option value="therapist">therapist</option>
                          <option value="content_manager">content_manager</option>
                          <option value="admin">admin</option>
                          <option value="super_admin">super_admin</option>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() =>
                            sendAction(
                              {
                                action: 'update_user',
                                userId: u.id,
                                role: u.role,
                                status: u.status === 'active' ? 'suspended' : 'active',
                              },
                              `Updated ${u.full_name}.`
                            )
                          }
                        >
                          <Badge variant={u.status === 'active' ? 'success' : 'destructive'}>{u.status}</Badge>
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="space-y-6 lg:col-span-5">
            <Card>
              <CardHeader>
                <CardTitle>Therapist Assignments</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.children.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-xs">
                    <div>
                      <p className="font-medium">{c.first_name} ({c.age_years}y)</p>
                      <p className="text-[11px] text-muted-foreground">{c.parent_name}</p>
                    </div>
                    <Select
                      value={c.therapist_user_id || ''}
                      onChange={(e) =>
                        sendAction(
                          { action: 'assign_therapist', childId: c.id, therapistUserId: e.target.value },
                          `Reassigned ${c.first_name}.`
                        )
                      }
                      className="h-8 w-44 text-xs"
                    >
                      {therapists.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Governance & Flags</CardTitle>
                <CardDescription>Data residency & MVP feature toggles.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {data.settings.map((s) => (
                  <div key={s.key} className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-1.5">
                    <span className="font-mono text-[11px] text-muted-foreground">{s.key}</span>
                    {s.key.startsWith('feature_') ? (
                      <button
                        type="button"
                        onClick={() =>
                          sendAction(
                            { action: 'update_setting', key: s.key, value: s.value === 'enabled' ? 'deferred_mvp' : 'enabled' },
                            `Toggled ${s.key}.`
                          )
                        }
                      >
                        <Badge variant={s.value === 'enabled' ? 'success' : 'warning'}>{s.value}</Badge>
                      </button>
                    ) : (
                      <span className="text-right font-medium">{s.value}</span>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Audit Logs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="max-h-80 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Entity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-mono text-[11px] text-muted-foreground">{log.created_at}</TableCell>
                      <TableCell>{log.actor_name || 'System'}</TableCell>
                      <TableCell className="font-mono font-medium">{log.action}</TableCell>
                      <TableCell className="text-muted-foreground">{log.entity_type}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
