/** GET /api/config — live operational config + public Turnstile site key. */
import type { Env } from '../_lib/env';
import { getConfig } from '../_lib/db';
import { json } from '../_lib/http';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const cfg = await getConfig(env);
  return json(
    {
      academicYear: cfg.academic_year || '2026/2027',
      admissionsStatus: ['open', 'waitlist', 'closed'].includes(cfg.admissions_status)
        ? cfg.admissions_status
        : 'closed',
      admissionsYear: cfg.admissions_year || cfg.academic_year || '2026/2027',
      intakeOpenDate: cfg.intake_open_date || null,
      intakeCloseDate: cfg.intake_close_date || null,
      officeHours: cfg.office_hours || 'Available during school hours',
      turnstileSiteKey: env.TURNSTILE_SITE_KEY || null,
    },
    200,
    { 'Cache-Control': 'public, max-age=60' }
  );
};
