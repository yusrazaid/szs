/** GET /admin/api/audit — recent audit log (Admins & Audit tab). */
import type { Env } from '../../_lib/env';
import { requireAdmin } from '../../_lib/auth';
import { json, error } from '../../_lib/http';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  const { results } = await env.DB.prepare(
    'SELECT id, actor, channel, action, detail, created_at FROM audit_log ORDER BY id DESC LIMIT 100'
  ).all();
  return json({ entries: results || [] });
};
