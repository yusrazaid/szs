/** GET /api/calendar.ics[?event=id] — one-click "Add to calendar" exports. */
import type { Env } from '../_lib/env';
import { generateIcs } from '../_lib/ics';
import { error } from '../_lib/http';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const url = new URL(request.url);
  const eventId = url.searchParams.get('event');

  let stmt = env.DB.prepare('SELECT id, title, start, end, time, verify_note FROM events ORDER BY start ASC');
  if (eventId) {
    stmt = env.DB.prepare('SELECT id, title, start, end, time, verify_note FROM events WHERE id = ?').bind(eventId);
  }
  const { results } = await stmt.all();
  if (!results?.length) return error('Event not found', 404);

  const events = results.map((r: any) => ({
    id: r.id,
    title: r.title,
    start: r.start,
    end: r.end,
    description: r.verify_note ? `Date to be confirmed: ${r.verify_note}` : undefined,
  }));
  const ics = generateIcs(events, `${env.SCHOOL_NAME} — School Calendar`);
  const filename = eventId ? `szs-event-${eventId}.ics` : 'szs-school-calendar.ics';
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'public, max-age=300',
    },
  });
};
