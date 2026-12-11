/**
 * Channel C — passive Google Calendar sync (cached edge fetch).
 * The school office manages a Google Calendar; its public ICS URL is configured
 * server-side (GOOGLE_CALENDAR_ICS_URL — never exposed to the browser).
 * Events are parsed and upserted into D1 (source='google') at most once per
 * CALENDAR_CACHE_TTL_SECONDS. A cron worker (worker/calendar-sync.ts) can
 * pre-warm this on a schedule; /api/events also triggers it lazily.
 */
import type { Env } from './env';
import { parseIcs } from './ics';

export async function syncGoogleCalendar(env: Env): Promise<{ synced: number; skipped: boolean }> {
  if (!env.GOOGLE_CALENDAR_ICS_URL) return { synced: 0, skipped: true };
  const ttl = Number(env.CALENDAR_CACHE_TTL_SECONDS || 900);

  // Edge cache gate — avoids hammering Google on every request.
  const cacheKey = new Request('https://szs.internal/calendar-sync-gate');
  // Workers CacheStorage.default (not in DOM lib types)
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(cacheKey);
  if (hit) return { synced: 0, skipped: true };

  const res = await fetch(env.GOOGLE_CALENDAR_ICS_URL, {
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'text/calendar' },
  });
  if (!res.ok) return { synced: 0, skipped: true };
  const text = await res.text();
  const events = parseIcs(text);
  const syncStart = new Date().toISOString().replace('T', ' ').slice(0, 19);

  let synced = 0;
  for (const ev of events) {
    const id = ev.id.startsWith('gcal-') ? ev.id : `gcal-${ev.id}`.slice(0, 120);
    await env.DB.prepare(
      `INSERT INTO events (id, term, title, start, end, type, time, verify, verify_note, source, updated_at)
       VALUES (?, NULL, ?, ?, ?, 'event', ?, 0, NULL, 'google', datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title, start = excluded.start, end = excluded.end,
         time = excluded.time, source = 'google', updated_at = datetime('now')`
    )
      .bind(id, ev.title.slice(0, 200), ev.start, ev.end, ev.time || null)
      .run();
    synced++;
  }

  // Prune events deleted from the source calendar (only after a successful,
  // non-empty sync — a failed/empty parse must never mass-delete).
  if (events.length > 0) {
    await env.DB.prepare("DELETE FROM events WHERE source = 'google' AND updated_at < ?")
      .bind(syncStart)
      .run();
  }

  await cache.put(
    cacheKey,
    new Response('ok', { headers: { 'Cache-Control': `max-age=${ttl}` } })
  );
  return { synced, skipped: false };
}
