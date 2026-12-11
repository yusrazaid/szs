/** GET /api/news?limit=N&category=… — published news only (never drafts). */
import type { Env } from '../_lib/env';
import { json } from '../_lib/http';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 6), 1), 24);
  const category = url.searchParams.get('category');

  let stmt = env.DB.prepare(
    `SELECT id, slug, title, body, category, image_key, image_alt, published_at
     FROM news_items WHERE published = 1 AND undone = 0
     ORDER BY published_at DESC, id DESC LIMIT ?`
  ).bind(limit);
  if (category && ['news', 'event', 'announcement'].includes(category)) {
    stmt = env.DB.prepare(
      `SELECT id, slug, title, body, category, image_key, image_alt, published_at
       FROM news_items WHERE published = 1 AND undone = 0 AND category = ?
       ORDER BY published_at DESC, id DESC LIMIT ?`
    ).bind(category, limit);
  }
  const { results } = await stmt.all();
  const items = (results || []).map((r: any) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    body: r.body,
    category: r.category,
    publishedAt: r.published_at ? r.published_at.replace(' ', 'T') + 'Z' : null,
    imageUrl: r.image_key ? `/media/${r.image_key}` : null,
    imageAlt: r.image_alt || r.title,
  }));
  return json({ items }, 200, { 'Cache-Control': 'public, max-age=60' });
};
