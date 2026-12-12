import type { APIRoute } from 'astro';
import seed from '../../data/term-dates.json';
import { school } from '../../data/site.config';
import { generateIcs } from '../../../functions/_lib/ics';

const BUILD_STAMP = new Date('2026-12-11T00:00:00Z');

export function getStaticPaths() {
  return seed.events.map((ev) => ({
    params: { id: ev.id },
    props: { event: ev },
  }));
}

export const GET: APIRoute = ({ props }) => {
  const ev = (props as { event: (typeof seed.events)[number] }).event;
  const ics = generateIcs(
    [
      {
        id: ev.id,
        title: ev.title,
        start: ev.start,
        end: ev.end,
        time: 'time' in ev ? ev.time : undefined,
        description: 'verifyNote' in ev && ev.verifyNote ? `Date to be confirmed: ${ev.verifyNote}` : undefined,
      },
    ],
    `${school.name} — School Calendar`,
    BUILD_STAMP
  );
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
    },
  });
};
