/** POST /admin/api/logout — clear session cookie. */
import type { Env } from '../../_lib/env';
import { clearSessionCookie } from '../../_lib/auth';
import { json } from '../../_lib/http';

export const onRequestPost: PagesFunction<Env> = async () =>
  json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
