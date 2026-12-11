/**
 * POST /api/contact — enquiry/feedback form.
 * Honeypot + Turnstile + rate limit → D1 record → forward to office email.
 */
import type { Env } from '../_lib/env';
import { json, error, readJson, clientIpHash } from '../_lib/http';
import { nextReference, audit } from '../_lib/db';
import { rateLimit } from '../_lib/ratelimit';
import { sendEmail, verifyTurnstile } from '../_lib/email';

interface ContactPayload {
  name?: string;
  email?: string;
  phone?: string;
  topic?: string;
  message?: string;
  cfTurnstileResponse?: string;
  website?: string; // honeypot
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const body = await readJson<ContactPayload>(request);
  if (!body) return error('Expected JSON body', 400);

  // Honeypot: silently accept bots (no signal), store nothing.
  if (body.website) return json({ ok: true, reference: 'SZS-0000-0000' });

  const name = String(body.name || '').trim().slice(0, 120);
  const email = String(body.email || '').trim().slice(0, 200);
  const phone = String(body.phone || '').trim().slice(0, 40);
  const topic = body.topic === 'feedback' ? 'feedback' : 'enquiry';
  const message = String(body.message || '').trim().slice(0, 5000);

  const fields: Record<string, string> = {};
  if (!name) fields.name = 'Your name is required.';
  if (!email || !EMAIL_RE.test(email)) fields.email = 'A valid email is required.';
  if (!message) fields.message = 'A message is required.';
  if (Object.keys(fields).length) return error('Please check the form.', 400, { fields });

  const ipHash = await clientIpHash(request, env.AUTH_SECRET || 'szs');
  if (!(await rateLimit(env, `contact:${ipHash}`, 5, 3600))) {
    return error('Too many messages — please try again later or call the office.', 429);
  }

  // Turnstile: enforced when configured; honeypot+rate-limit still apply in dev.
  if (env.TURNSTILE_SECRET_KEY) {
    const ok = await verifyTurnstile(env, String(body.cfTurnstileResponse || ''), request.headers.get('CF-Connecting-IP') || undefined);
    if (!ok) return error('Spam check failed — please try again.', 400);
  }

  const reference = await nextReference(env, 'contact');
  await env.DB.prepare(
    'INSERT INTO form_submissions (kind, reference, payload, ip_hash) VALUES (?, ?, ?, ?)'
  )
    .bind('contact', reference, JSON.stringify({ name, email, phone, topic, message }), ipHash)
    .run();

  const forwarded = await sendEmail(
    env,
    env.CONTACT_FORWARD_EMAIL,
    `[Website ${topic}] ${name} — ${reference}`,
    `New ${topic} via szainabschool.com\n\nReference: ${reference}\nName: ${name}\nEmail: ${email}\nPhone: ${phone || '(not given)'}\n\nMessage:\n${message}\n\n— Reply directly to the sender; this mailbox is not monitored.`
  );

  await audit(env, 'public', 'system', 'contact.submit', { reference, topic, forwarded });
  return json({ ok: true, reference });
};
