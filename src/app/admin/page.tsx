'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Users, CreditCard, FileText, Trash2, Globe, Mail } from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';
import { isAdminRole, type UserRole } from '@/lib/types';

export default function AdminPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ fullName: string; role: UserRole } | null>(null);
  const [data, setData] = useState<{
    users: {
      id: string;
      email: string;
      full_name: string;
      role: UserRole;
      status: 'active' | 'suspended';
      ahpra_registration: string | null;
      availability_summary: string | null;
    }[];
    children: {
      id: string;
      first_name: string;
      age_years: number;
      assent_status: string;
      parent_name: string;
      therapist_user_id: string | null;
      therapist_name: string | null;
    }[];
    plans: {
      id: string;
      name: string;
      code: string;
      price_aud_cents: number;
      active: number;
    }[];
    payments: {
      id: string;
      invoice_number: string;
      user_name: string;
      amount_aud_cents: number;
      status: string;
      created_at: string;
    }[];
    settings: { key: string; value: string }[];
    enquiries: {
      id: string;
      full_name: string;
      email: string;
      state_territory: string;
      topic: string;
      message: string;
      created_at: string;
    }[];
    auditLogs: {
      id: string;
      actor_name: string | null;
      actor_role: string | null;
      action: string;
      entity_type: string;
      metadata_json: string;
      created_at: string;
    }[];
  } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  async function loadOverview() {
    const meRes = await fetch('/api/auth/me');
    const meData = await meRes.json();
    if (!meData.user) {
      router.push('/auth/login');
      return;
    }
    if (!isAdminRole(meData.user.role)) {
      router.push(
        meData.user.role === 'therapist' || meData.user.role === 'content_manager'
          ? '/therapist'
          : '/parent'
      );
      return;
    }
    setUser(meData.user);
    const res = await fetch('/api/admin/overview');
    if (res.ok) {
      setData(await res.json());
    }
  }

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sendAction(payload: Record<string, unknown>, msg: string) {
    setBanner(null);
    const res = await fetch('/api/admin/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (res.ok) {
      setBanner(
        out.deletedExpiredRecordings !== undefined
          ? `Retention purge executed: ${out.deletedExpiredRecordings} expired recordings removed.`
          : msg
      );
      await loadOverview();
    } else {
      setBanner(out.error || 'Action failed.');
    }
  }

  if (!user || !data) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading admin governance console…</div>;
  }

  const therapists = data.users.filter((u) => u.role === 'therapist');

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <PortalNav userName={user.fullName} role={user.role} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-teal-950">
              Platform Administration, Roles & Australian Governance
            </h1>
            <p className="text-sm text-slate-600">
              Manage all 5 RBAC roles, therapist caseloads, AUD plans, data residency, feature flags, and audit logs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => sendAction({ action: 'run_retention_purge' }, 'Retention purge complete.')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
          >
            <Trash2 className="h-4 w-4" /> Run Data Retention Purge
          </button>
        </div>

        {banner && (
          <div className="rounded-xl border border-teal-300 bg-teal-50 p-3.5 text-sm font-medium text-teal-900">
            {banner}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Users & Role Assignments */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-teal-700" />
              <h2 className="text-base font-bold text-teal-950">User Accounts & Role Assignments</h2>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Name & Details</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id} className="border-b border-slate-100">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-teal-950">{u.full_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {u.email}
                          {u.ahpra_registration ? ` • AHPRA: ${u.ahpra_registration}` : ''}
                          {u.availability_summary ? ` • ${u.availability_summary}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            sendAction(
                              {
                                action: 'update_user',
                                userId: u.id,
                                role: e.target.value,
                                status: u.status,
                              },
                              `Updated ${u.full_name} role.`
                            )
                          }
                          className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        >
                          <option value="parent">parent</option>
                          <option value="therapist">therapist</option>
                          <option value="content_manager">content_manager</option>
                          <option value="admin">admin</option>
                          <option value="super_admin">super_admin</option>
                        </select>
                      </td>
                      <td className="py-2.5">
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
                              `Updated ${u.full_name} status.`
                            )
                          }
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            u.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {u.status}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Caseload, Data Residency & Feature Flags */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-teal-700" />
                <h2 className="text-base font-bold text-teal-950">Child–Therapist Assignments</h2>
              </div>
              <div className="mt-4 space-y-3">
                {data.children.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs">
                    <div>
                      <p className="font-bold text-teal-950">
                        {c.first_name} ({c.age_years}y)
                      </p>
                      <p className="text-slate-500">
                        Parent: {c.parent_name} • Assent: {c.assent_status}
                      </p>
                    </div>
                    <select
                      value={c.therapist_user_id || ''}
                      onChange={(e) =>
                        sendAction(
                          {
                            action: 'assign_therapist',
                            childId: c.id,
                            therapistUserId: e.target.value,
                          },
                          `Reassigned therapist for ${c.first_name}.`
                        )
                      }
                      className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                    >
                      {therapists.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-teal-700" />
                <h2 className="text-base font-bold text-teal-950">
                  Data Residency, Release Flags & Governance
                </h2>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {data.settings.map((s) => (
                  <div key={s.key} className="flex items-center justify-between gap-2 rounded-lg bg-[#f9fbfa] px-3 py-2">
                    <span className="font-mono text-slate-600">{s.key}</span>
                    {s.key.startsWith('feature_') ? (
                      <button
                        type="button"
                        onClick={() =>
                          sendAction(
                            {
                              action: 'update_setting',
                              key: s.key,
                              value: s.value === 'enabled' ? 'deferred_mvp' : 'enabled',
                            },
                            `Toggled ${s.key}.`
                          )
                        }
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          s.value === 'enabled'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {s.value}
                      </button>
                    ) : (
                      <span className="text-right font-semibold text-teal-900">{s.value}</span>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                  <CreditCard className="h-3.5 w-3.5" /> Recent AUD Payments
                </div>
                <div className="mt-2 space-y-1.5 text-xs">
                  {data.payments.slice(0, 4).map((p) => (
                    <div key={p.id} className="flex justify-between border-b border-slate-100 pb-1">
                      <span className="font-mono">{p.invoice_number}</span>
                      <span>
                        {p.user_name} • ${(p.amount_aud_cents / 100).toFixed(2)} AUD
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Public Contact Enquiries */}
        {data.enquiries.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-teal-700" />
              <h2 className="text-base font-bold text-teal-950">Public Contact Enquiries</h2>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {data.enquiries.map((eq) => (
                <div key={eq.id} className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-3.5 text-xs">
                  <div className="flex justify-between font-bold text-teal-950">
                    <span>{eq.full_name} ({eq.state_territory})</span>
                    <span className="text-teal-700">{eq.topic}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">{eq.email}</p>
                  <p className="mt-1.5 text-slate-700">{eq.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Immutable System Audit Logs */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-teal-700" />
            <h2 className="text-base font-bold text-teal-950">System-Wide Audit Logs</h2>
          </div>
          <div className="mt-4 max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Entity</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody>
                {data.auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">
                      {log.created_at}
                    </td>
                    <td className="py-2 pr-3">
                      {log.actor_name || 'System'} ({log.actor_role || 'system'})
                    </td>
                    <td className="py-2 pr-3 font-mono font-semibold text-teal-900">{log.action}</td>
                    <td className="py-2 pr-3 text-slate-600">{log.entity_type}</td>
                    <td className="py-2 font-mono text-[11px] text-slate-500">
                      {log.metadata_json}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
