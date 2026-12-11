/** POST /admin/api/login — passwordless magic link (allowlisted emails only). */
import type { Env } from '../../_lib/env';
import { isAllowedEmail } from '../../_lib/env';
import { json, readJson } from '../../_lib/http';
import { makeMagicLink } from '../../_lib/auth';
import { sendEmail } from '../../_lib/email';
import { rateLimit } from '../../_lib/ratelimit';
import { audit, randomId } from '../../_lib/db';

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const body = await readJson<{ email?: string }>(request);
  const email = String(body?.email || '').trim().toLowerCase();
  // Always the same response — no account enumeration.
  const generic = json({ ok: true, message: 'If that email is authorised, a sign-in link is on its way.' });
  if (!email || !isAllowedEmail(env, email)) return generic;
  if (!(await rateLimit(env, `login:${email}`, 5, 900))) return generic;

  const link = await makeMagicLink(env, email, randomId());
  const sent = await sendEmail(
    env,
    email,
    'Your school website sign-in link',
    `Salaam,\n\nSign in to the school website admin portal:\n${link}\n\nThis link expires in 15 minutes. If you did not request it, ignore this email.\n\n— Shaheeda Zainab School website`
  );
  await audit(env, email, 'portal', 'login.request', { sent });
  return generic;
};
