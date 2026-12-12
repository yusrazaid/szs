/** POST /admin/api/logout — clear session cookie. */
import type { Env } from '../../_lib/env';
import { clearSessionCookie, csrfOk } from '../../_lib/auth';
import { json, error } from '../../_lib/http';

export const onRequestPost: PagesFunction<Env> = async ({ request }) => {
  if (!csrfOk(request)) return error('Missing client header', 403);
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
};
