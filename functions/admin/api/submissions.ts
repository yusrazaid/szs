/**
 * GET /admin/api/submissions[?reference=…] — enquiries & applications.
 * Child data is visible ONLY here, to authenticated school admins.
 */
import type { Env } from '../../_lib/env';
import { requireAdmin } from '../../_lib/auth';
import { json, error } from '../../_lib/http';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  const url = new URL(request.url);
  const reference = url.searchParams.get('reference');
  if (reference) {
    const row = await env.DB.prepare(
      'SELECT id, kind, reference, payload, created_at FROM form_submissions WHERE reference = ?'
    )
      .bind(reference)
      .first();
    if (!row) return error('Not found', 404);
    return json({ submission: { ...row, payload: JSON.parse(row.payload as string) } });
  }
  const { results } = await env.DB.prepare(
    'SELECT id, kind, reference, created_at FROM form_submissions ORDER BY id DESC LIMIT 100'
  ).all();
  return json({ submissions: results || [] });
};
