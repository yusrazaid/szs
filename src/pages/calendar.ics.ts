import type { APIRoute } from 'astro';
import seed from '../data/term-dates.json';
import { school } from '../data/site.config';
import { generateIcs } from '../../functions/_lib/ics';

const BUILD_STAMP = new Date('2026-12-11T00:00:00Z');

export const GET: APIRoute = () => {
  const events = seed.events.map((ev) => ({
    id: ev.id,
    title: ev.title,
    start: ev.start,
    end: ev.end,
    time: 'time' in ev ? ev.time : undefined,
    description: 'verifyNote' in ev && ev.verifyNote ? `Date to be confirmed: ${ev.verifyNote}` : undefined,
  }));
  const ics = generateIcs(events, `${school.name} — School Calendar`, BUILD_STAMP);
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
    },
  });
};
