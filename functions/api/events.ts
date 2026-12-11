/** GET /api/events — D1 events + lazily synced Google Calendar (Channel C). */
import type { Env } from '../_lib/env';
import { json } from '../_lib/http';
import { getConfig } from '../_lib/db';
import { syncGoogleCalendar } from '../_lib/calendar';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    await syncGoogleCalendar(env);
  } catch {
    /* sync failure must never break the calendar page — D1 seed still serves */
  }
  const cfg = await getConfig(env);
  const { results } = await env.DB.prepare(
    'SELECT id, term, title, start, end, type, time, verify, verify_note, source FROM events ORDER BY start ASC'
  ).all();
  const events = (results || []).map((r: any) => ({
    id: r.id,
    term: r.term,
    title: r.title,
    start: r.start,
    end: r.end,
    type: r.type,
    time: r.time || undefined,
    verify: !!r.verify,
    verifyNote: r.verify_note || undefined,
    source: r.source,
  }));
  return json(
    { academicYear: cfg.academic_year || '2026/2027', events },
    200,
    { 'Cache-Control': 'public, max-age=300' }
  );
};
