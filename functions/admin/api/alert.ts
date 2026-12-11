/** /admin/api/alert — GET current, POST set/clear (Live Alert tab). */
import type { Env } from '../../_lib/env';
import { requireAdmin, csrfOk } from '../../_lib/auth';
import { json, error, readJson } from '../../_lib/http';
import { audit, randomId } from '../../_lib/db';
import { supersedeLastPublish } from '../../_lib/publish';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  const row = await env.DB.prepare(
    'SELECT id, severity, message, active, expires_at, created_at FROM alerts ORDER BY created_at DESC LIMIT 1'
  ).first();
  return json({ alert: row || null });
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  if (!csrfOk(request)) return error('Missing client header', 403);
  const body = await readJson<{ action?: string; severity?: string; message?: string; expiresAt?: string | null }>(request);
  if (!body) return error('Expected JSON', 400);

  if (body.action === 'clear') {
    await env.DB.prepare('UPDATE alerts SET active = 0 WHERE active = 1').run();
    await supersedeLastPublish(env); // UNDO must not resurrect an explicitly cleared alert
    await audit(env, admin.email, 'portal', 'alert.clear', {});
    return json({ ok: true });
  }

  const message = String(body.message || '').trim().slice(0, 500);
  const severity = ['info', 'reminder', 'urgent'].includes(String(body.severity)) ? String(body.severity) : 'info';
  if (!message) return error('Message is required', 400);
  let expiresAt: string | null = null;
  if (body.expiresAt) {
    const d = new Date(body.expiresAt);
    if (isNaN(d.getTime())) return error('Invalid expiry date', 400);
    expiresAt = d.toISOString();
  }
  const prev = await env.DB.prepare('SELECT id FROM alerts WHERE active = 1').all<{ id: string }>();
  await env.DB.prepare('UPDATE alerts SET active = 0 WHERE active = 1').run();
  const id = randomId();
  await env.DB.prepare(
    'INSERT INTO alerts (id, severity, message, active, expires_at, created_by) VALUES (?, ?, ?, 1, ?, ?)'
  )
    .bind(id, severity, message, expiresAt, admin.email)
    .run();
  // 'publish' entry with undo payload → UNDO works for portal actions too.
  await audit(env, admin.email, 'portal', 'publish', {
    kind: 'alert',
    summary: `Alert set (${severity}): ${message.slice(0, 80)}`,
    url: `${env.SITE_URL}/`,
    undo: { type: 'alert', id, previousActive: (prev.results || []).map((r) => r.id) },
    undone: false,
  });
  return json({ ok: true, id });
};
