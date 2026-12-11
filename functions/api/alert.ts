/** GET /api/alert — active homepage notice (WhatsApp/admin-managed). */
import type { Env } from '../_lib/env';
import { json } from '../_lib/http';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const row = await env.DB.prepare(
    'SELECT id, severity, message, expires_at FROM alerts WHERE active = 1 ORDER BY created_at DESC LIMIT 1'
  ).first<{ id: string; severity: string; message: string; expires_at: string | null }>();

  if (!row) return json({ active: false });

  if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) {
    await env.DB.prepare('UPDATE alerts SET active = 0 WHERE id = ?').bind(row.id).run();
    return json({ active: false });
  }

  return json({
    id: row.id,
    active: true,
    severity: row.severity,
    message: row.message,
    expiresAt: row.expires_at,
  });
};
