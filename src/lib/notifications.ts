import crypto from 'node:crypto';
import { executeSql } from '@/db/client';

export function createNotification(params: {
  userId: string;
  category: string;
  title: string;
  body: string;
  linkHref?: string | null;
}) {
  executeSql(
    `INSERT INTO notifications (id, user_id, category, title, body, link_href)
     VALUES (?, ?, ?, ?, ?, ?)`,
    crypto.randomUUID(),
    params.userId,
    params.category,
    params.title,
    params.body,
    params.linkHref ?? null
  );
}
