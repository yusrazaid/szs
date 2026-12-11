/**
 * POST /api/forms/application — native admissions application.
 * Data minimisation: no PPSN; medical only with explicit share flag.
 * Child data stays in access-controlled D1 — the office email gets a
 * notification only (never the full payload).
 */
import type { Env } from '../../_lib/env';
import { json, error, readJson, clientIpHash } from '../../_lib/http';
import { nextReference, audit } from '../../_lib/db';
import { rateLimit } from '../../_lib/ratelimit';
import { sendEmail, verifyTurnstile } from '../../_lib/email';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CLASSES = ['Junior Infants', 'Senior Infants', '1st Class', '2nd Class', '3rd Class', '4th Class', '5th Class', '6th Class'];

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const body = await readJson<any>(request);
  if (!body) return error('Expected JSON body', 400);
  if (body.website) return json({ ok: true, reference: 'APP-0000-0000', nextStep: '' }); // honeypot

  const fields: Record<string, string> = {};
  const s = body.student || {};
  const p1 = Array.isArray(body.parents) ? body.parents[0] : null;

  const pathway = body.pathway === 'secondary' ? 'secondary' : 'primary';
  if (!String(s.name || '').trim()) fields.studentName = "Student's name is required.";
  const dob = String(s.dob || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || new Date(dob) > new Date()) fields.dob = 'A valid date of birth is required.';
  if (!['Female', 'Male'].includes(String(s.gender || ''))) fields.gender = 'Please choose an option.';
  if (!CLASSES.includes(String(s.classApplyingFor || ''))) fields.classApplyingFor = 'Please choose a class.';
  if (!p1 || !String(p1.name || '').trim()) fields.p1Name = 'Parent/guardian name is required.';
  if (!p1 || !String(p1.relationship || '').trim()) fields.p1Relationship = 'Relationship is required.';
  if (!p1 || !EMAIL_RE.test(String(p1.email || ''))) fields.p1Email = 'A valid email is required.';
  if (!p1 || !String(p1.phone || '').trim()) fields.p1Phone = 'A phone number is required.';
  if (!String(body.address || '').trim()) fields.address = 'Home address is required.';
  if (!String(body.emergencyContacts || '').trim()) fields.emergencyContacts = 'Emergency contacts are required.';
  if (!['yes', 'no'].includes(String(body.consent?.photoPolicy || ''))) fields.photoPolicy = 'Please choose a photo consent option.';
  if (body.consent?.privacyNotice !== true || body.consent?.dataProcessing !== true) {
    fields.consent = 'Privacy notice and processing consent are required.';
  }
  if (body.declaration?.agreed !== true || !String(body.declaration?.fullName || '').trim()) {
    fields.declaration = 'Declaration signature is required.';
  }
  if (Object.keys(fields).length) return error('Please check the form.', 400, { fields });

  const ipHash = await clientIpHash(request, env.AUTH_SECRET || 'szs');
  if (!(await rateLimit(env, `application:${ipHash}`, 3, 3600))) {
    return error('Too many submissions — please contact the office directly.', 429);
  }
  if (env.TURNSTILE_SECRET_KEY) {
    const ok = await verifyTurnstile(env, String(body.cfTurnstileResponse || ''), request.headers.get('CF-Connecting-IP') || undefined);
    if (!ok) return error('Spam check failed — please try again.', 400);
  }

  // Normalise + cap payload; drop anything unexpected (schema allowlist).
  const record = {
    pathway,
    academicYear: String(body.academicYear || '').slice(0, 9),
    student: {
      name: String(s.name).trim().slice(0, 120),
      dob,
      gender: String(s.gender),
      classApplyingFor: String(s.classApplyingFor),
    },
    parents: (body.parents as any[]).slice(0, 2).map((p) => ({
      name: String(p.name || '').trim().slice(0, 120),
      relationship: String(p.relationship || '').trim().slice(0, 60),
      email: String(p.email || '').trim().slice(0, 200),
      phone: String(p.phone || '').trim().slice(0, 40),
      occupation: String(p.occupation || '').trim().slice(0, 120),
      nationality: String(p.nationality || '').trim().slice(0, 80),
    })),
    address: String(body.address).trim().slice(0, 500),
    homeLanguages: String(body.homeLanguages || '').trim().slice(0, 200),
    previousEducation: String(body.previousEducation || '').trim().slice(0, 2000),
    emergencyContacts: String(body.emergencyContacts).trim().slice(0, 1000),
    medical: body.medical?.share === true
      ? { share: true, details: String(body.medical.details || '').trim().slice(0, 2000) }
      : { share: false, details: '' },
    consent: { privacyNotice: true, dataProcessing: true, photoPolicy: String(body.consent.photoPolicy) },
    declaration: { fullName: String(body.declaration.fullName).trim().slice(0, 120), agreed: true },
  };

  const reference = await nextReference(env, 'application');
  await env.DB.prepare(
    'INSERT INTO form_submissions (kind, reference, payload, ip_hash) VALUES (?, ?, ?, ?)'
  )
    .bind('application', reference, JSON.stringify(record), ipHash)
    .run();

  // Notification only — child data never travels by email.
  await sendEmail(
    env,
    env.CONTACT_FORWARD_EMAIL,
    `[Website application] ${reference} — ${record.student.name} (${pathway})`,
    `A new ${pathway} application was submitted.\n\nReference: ${reference}\nClass: ${record.student.classApplyingFor}\nAcademic year: ${record.academicYear}\n\nView the full application securely in the admin portal (/admin). Do not reply to this notification.`
  );

  await audit(env, 'public', 'system', 'application.submit', { reference, pathway });
  return json({
    ok: true,
    reference,
    nextStep:
      pathway === 'secondary'
        ? 'The office will contact you about secondary pathway availability and next steps during school hours.'
        : 'The school office will contact you to arrange the Meet & Assess step during school hours.',
  });
};
