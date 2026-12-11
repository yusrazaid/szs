/** /admin/api/config — GET/POST admissions toggle + academic year (Admissions tab). */
import type { Env } from '../../_lib/env';
import { requireAdmin, csrfOk } from '../../_lib/auth';
import { json, error, readJson } from '../../_lib/http';
import { getConfig, setConfig, audit } from '../../_lib/db';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  return json({ config: await getConfig(env) });
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  if (!csrfOk(request)) return error('Missing client header', 403);
  const body = await readJson<Record<string, string>>(request);
  if (!body) return error('Expected JSON', 400);

  const before = await getConfig(env);
  const allowed = ['admissions_status', 'admissions_year', 'academic_year', 'intake_open_date', 'intake_close_date', 'office_hours'];
  const changes: Record<string, string> = {};
  for (const key of allowed) {
    if (typeof body[key] !== 'string') continue;
    const value = body[key].trim().slice(0, 120);
    if (key === 'admissions_status' && !['open', 'waitlist', 'closed'].includes(value)) {
      return error('admissions_status must be open, waitlist or closed', 400);
    }
    if ((key === 'intake_open_date' || key === 'intake_close_date') && value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return error(`${key} must be yyyy-mm-dd`, 400);
    }
    if ((key === 'admissions_year' || key === 'academic_year') && value && !/^\d{4}\/\d{4}$/.test(value)) {
      return error(`${key} must be like 2026/2027`, 400);
    }
    await setConfig(env, key, value);
    changes[key] = value;
  }
  if (!Object.keys(changes).length) return error('No valid fields supplied', 400);
  const admissionsChanged = ['admissions_status', 'admissions_year', 'academic_year'].some((k) => k in changes);
  if (admissionsChanged) {
    // UNDO-able publish entry (parity with WhatsApp ADMISSIONS publishes).
    await audit(env, admin.email, 'portal', 'publish', {
      kind: 'admissions',
      summary: `Admissions config updated: ${Object.entries(changes).map(([k, v]) => `${k}=${v}`).join(', ')}`,
      url: `${env.SITE_URL}/admissions/`,
      undo: {
        type: 'admissions',
        previous: {
          admissions_status: before.admissions_status,
          admissions_year: before.admissions_year,
          academic_year: before.academic_year,
        },
      },
      undone: false,
    });
  } else {
    await audit(env, admin.email, 'portal', 'config.update', changes);
  }
  return json({ ok: true, changes });
};
