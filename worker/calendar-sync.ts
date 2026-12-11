/**
 * Optional cron worker — pre-warms the Google Calendar → D1 sync every 15 min
 * so the first visitor never waits on Google. Deploy separately:
 *   npx wrangler deploy --config wrangler.cron.toml
 * The Pages Function /api/events also syncs lazily, so this worker is an
 * optimisation, not a requirement.
 */
import type { Env } from '../functions/_lib/env';
import { syncGoogleCalendar } from '../functions/_lib/calendar';

export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      syncGoogleCalendar(env)
        .then((r) => console.log(`calendar sync: ${r.synced} events (skipped=${r.skipped})`))
        .catch((e) => console.error('calendar sync failed', e))
    );
  },
};
