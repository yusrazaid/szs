/**
 * D1-backed fixed-window rate limiting (per hashed IP / sender / message id).
 * Single atomic upsert — SELECT-then-UPDATE races allowed concurrent bypass
 * (review finding, 2026-12-12), including duplicate-PUBLISH double-processing.
 * window_start is unixepoch seconds (INTEGER).
 */
import type { Env } from './env';

export async function rateLimit(
  env: Env,
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, unixepoch())
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN unixepoch() - window_start > ? THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN unixepoch() - window_start > ? THEN unixepoch() ELSE window_start END
     RETURNING count`
  )
    .bind(key, windowSeconds, windowSeconds)
    .first<{ count: number }>();
  return (row?.count ?? 1) <= limit;
}
