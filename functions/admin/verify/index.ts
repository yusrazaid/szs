/** GET /admin/verify/?token=… — magic-link landing: set session, redirect. */
import type { Env } from '../../_lib/env';
import { verifyToken, signToken, sessionCookie, SESSION_TTL } from '../../_lib/auth';
import { isAllowedEmail } from '../../_lib/env';
import { audit } from '../../_lib/db';
import { rateLimit } from '../../_lib/ratelimit';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const url = new URL(request.url);
  const token = url.searchParams.get('token') || '';
  const payload = await verifyToken<{ email: string; purpose: string; jti?: string }>(env, token);
  if (!payload || payload.purpose !== 'magic' || !isAllowedEmail(env, payload.email)) {
    return new Response('This sign-in link is invalid or expired. Request a new one from /admin/.', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  // One-time redemption: a replayed link (URLs get logged/shared) is rejected.
  if (payload.jti && !(await rateLimit(env, `magic-redeem:${payload.jti}`, 1, 900))) {
    return new Response('This sign-in link was already used. Request a new one from /admin/.', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  const session = await signToken(env, { email: payload.email, purpose: 'session' }, SESSION_TTL);
  await audit(env, payload.email, 'portal', 'login.success', {});
  return new Response(null, {
    status: 302,
    headers: { Location: '/admin/', 'Set-Cookie': sessionCookie(session), 'Cache-Control': 'no-store' },
  });
};
