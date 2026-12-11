/** GET /api/policies — published policy overlay (verified PDFs + review dates). */
import type { Env } from '../_lib/env';
import { json } from '../_lib/http';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare(
    `SELECT slug, title, category, pdf_key, last_reviewed, status
     FROM policies WHERE status = 'published'`
  ).all();
  const policies = (results || []).map((r: any) => ({
    slug: r.slug,
    title: r.title,
    category: r.category,
    pdf: r.pdf_key ? `/media/${r.pdf_key}` : null,
    lastReviewed: r.last_reviewed,
    status: r.status,
  }));
  return json({ policies }, 200, { 'Cache-Control': 'public, max-age=300' });
};
