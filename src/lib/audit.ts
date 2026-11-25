import crypto from 'node:crypto';
import { executeSql } from '@/db/client';

export function logAudit(params: {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  executeSql(
    `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, metadata_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    crypto.randomUUID(),
    params.actorUserId ?? null,
    params.actorRole ?? null,
    params.action,
    params.entityType,
    params.entityId ?? null,
    JSON.stringify(params.metadata ?? {}),
    params.ipAddress ?? '127.0.0.1'
  );
}
