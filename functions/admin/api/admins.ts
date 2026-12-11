/**
 * /admin/api/admins — Authorized WhatsApp Admins tab.
 * Numbers are shown only inside the authenticated portal (never public API).
 * POST {action:'add'|'remove', phone, label}. Env ALLOWED_ADMINS always applies
 * as a break-glass baseline; this table extends it.
 */
import type { Env } from '../../_lib/env';
import { requireAdmin, csrfOk } from '../../_lib/auth';
import { json, error, readJson } from '../../_lib/http';
import { audit } from '../../_lib/db';
import { adminPhones, normalizePhone } from '../../_lib/env';

// Accept E.164 with or without '+'; store digits-only so webhook `from`
// (which Meta sends without '+') matches exactly.
const E164 = /^\+?[1-9]\d{7,14}$/;

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  const { results } = await env.DB.prepare('SELECT phone, label, added_by, added_at FROM admins ORDER BY added_at').all();
  return json({
    envAdmins: adminPhones(env), // baseline from secret config
    dbAdmins: results || [],
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  if (!csrfOk(request)) return error('Missing client header', 403);
  const body = await readJson<{ action?: string; phone?: string; label?: string }>(request);
  const raw = String(body?.phone || '').replace(/[\s-]/g, '');
  if (!E164.test(raw)) return error('Phone must be E.164 format, e.g. +353861234567', 400);
  const phone = normalizePhone(raw); // digits-only storage (webhook match parity)
  const label = String(body?.label || '').trim().slice(0, 80);

  if (body?.action === 'add') {
    await env.DB.prepare(
      `INSERT INTO admins (phone, label, added_by) VALUES (?, ?, ?)
       ON CONFLICT(phone) DO UPDATE SET label = excluded.label`
    )
      .bind(phone, label || null, admin.email)
      .run();
    await audit(env, admin.email, 'portal', 'admins.add', { phone, label });
    return json({ ok: true });
  }
  if (body?.action === 'remove') {
    await env.DB.prepare('DELETE FROM admins WHERE phone = ?').bind(phone).run();
    await audit(env, admin.email, 'portal', 'admins.remove', { phone });
    return json({ ok: true, note: 'Env-configured baseline admins (ALLOWED_ADMINS secret) cannot be removed here.' });
  }
  return error('Unknown action', 400);
};
