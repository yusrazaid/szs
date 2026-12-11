/** GET /admin/api/me — current admin identity (or 401). */
import type { Env } from '../../_lib/env';
import { requireAdmin } from '../../_lib/auth';
import { json, error } from '../../_lib/http';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  return json({ email: admin.email, via: admin.via });
};
