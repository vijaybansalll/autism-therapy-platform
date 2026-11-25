import { NextResponse } from 'next/server';
import { ensureSeeded } from '@/db/seed';
import { queryAll } from '@/db/client';
import { requireAuth } from '@/lib/auth';

export async function GET() {
  await ensureSeeded();
  const auth = await requireAuth(['admin', 'super_admin']);
  if (auth.error) return auth.error;

  const users = queryAll(
    `SELECT u.id, u.email, u.full_name, u.phone, u.role, u.status, u.email_verified, u.created_at,
            t.ahpra_registration, t.specialty, t.state_territory, t.availability_summary
     FROM users u
     LEFT JOIN therapists t ON t.user_id = u.id
     ORDER BY u.created_at DESC`
  );

  const children = queryAll(
    `SELECT cp.id, cp.first_name, cp.age_years, cp.assent_status, p.full_name AS parent_name,
            ta.therapist_user_id, tu.full_name AS therapist_name
     FROM child_profiles cp
     JOIN users p ON p.id = cp.parent_user_id
     LEFT JOIN therapist_assignments ta ON ta.child_id = cp.id AND ta.status = 'active'
     LEFT JOIN users tu ON tu.id = ta.therapist_user_id
     ORDER BY cp.created_at DESC`
  );

  const plans = queryAll(`SELECT * FROM subscription_plans ORDER BY price_aud_cents ASC`);
  const payments = queryAll(
    `SELECT pay.*, u.full_name AS user_name, u.email AS user_email
     FROM payments pay
     JOIN users u ON u.id = pay.user_id
     ORDER BY pay.created_at DESC
     LIMIT 30`
  );
  const settings = queryAll(`SELECT * FROM platform_settings ORDER BY key ASC`);
  const enquiries = queryAll(`SELECT * FROM contact_enquiries ORDER BY created_at DESC LIMIT 20`);
  const auditLogs = queryAll(
    `SELECT al.*, u.full_name AS actor_name, u.email AS actor_email
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.actor_user_id
     ORDER BY al.created_at DESC
     LIMIT 80`
  );

  return NextResponse.json({
    users,
    children,
    plans,
    payments,
    settings,
    enquiries,
    auditLogs,
  });
}
