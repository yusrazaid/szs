/**
 * Transactional email via Resend (contact-form forwarding + admin magic links).
 * Provider is pluggable: swap this module for Mailgun/Postmark by keeping the
 * sendEmail signature. Never logs secrets or full child-data payloads.
 */
import type { Env } from './env';

export async function sendEmail(
  env: Env,
  to: string,
  subject: string,
  text: string
): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `School Website <${env.EMAIL_FROM || 'website@szainabschool.com'}>`,
      to: [to],
      subject,
      text,
    }),
  });
  return res.ok;
}

/** Cloudflare Turnstile server-side verification. */
export async function verifyTurnstile(env: Env, token: string, ip?: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return false; // fail closed when configured for production
  if (!token) return false;
  const body = new URLSearchParams();
  body.set('secret', env.TURNSTILE_SECRET_KEY);
  body.set('response', token);
  if (ip) body.set('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}
