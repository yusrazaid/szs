/**
 * GET /media/<key> — R2 media proxy with prefix allowlist + immutable caching.
 * Keys are content-hashed at upload; only whitelisted prefixes are servable.
 */
import type { Env } from '../_lib/env';

const ALLOWED_PREFIXES = ['news/', 'policies/', 'gallery/', 'approved/'];

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

export const onRequestGet: PagesFunction<Env> = async ({ env, params }) => {
  const key = Array.isArray(params.key) ? params.key.join('/') : String(params.key || '');
  if (!key || key.includes('..') || key.startsWith('/') || !ALLOWED_PREFIXES.some((p) => key.startsWith(p))) {
    return new Response('Not found', { status: 404 });
  }
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response('Not found', { status: 404 });

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  const mime = (headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(mime)) {
    return new Response('Unsupported media type', { status: 415 });
  }
  headers.set('etag', obj.httpEtag);
  // User-removable content (delete/unpublish/UNDO removes objects) — short
  // cache with revalidation so removals propagate; never immutable.
  headers.set('Cache-Control', 'public, max-age=300, must-revalidate');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  return new Response(obj.body, { headers });
};
