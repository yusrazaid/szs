/**
 * /admin/api/policies — Policies tab: upload verified PDF → R2 → published row.
 * GET lists registry state; POST multipart upserts with the scrubbed PDF.
 */
import type { Env } from '../../_lib/env';
import { requireAdmin, csrfOk } from '../../_lib/auth';
import { json, error } from '../../_lib/http';
import { audit, randomId, slugify } from '../../_lib/db';

const MAX_PDF = 16 * 1024 * 1024;

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  const { results } = await env.DB.prepare(
    'SELECT slug, title, category, pdf_key, last_reviewed, status, updated_at FROM policies ORDER BY slug'
  ).all();
  return json({ policies: results || [] });
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  if (!csrfOk(request)) return error('Missing client header', 403);
  if (!(request.headers.get('Content-Type') || '').includes('multipart/form-data')) {
    return error('Expected multipart form', 400);
  }
  const form = await request.formData();
  const name = String(form.get('name') || '').trim().slice(0, 160);
  const slug = slugify(String(form.get('slug') || name));
  const category = String(form.get('category') || '').trim().slice(0, 80) || null;
  const lastReviewed = String(form.get('lastReviewed') || '').trim();
  const verified = String(form.get('verified') || '') === '1';
  if (!name) return error('Policy name is required', 400);
  if (lastReviewed && !/^\d{4}-\d{2}-\d{2}$/.test(lastReviewed)) return error('lastReviewed must be yyyy-mm-dd', 400);

  let pdfKey: string | null = null;
  const file = form.get('pdf');
  if (file && typeof file === 'object' && 'arrayBuffer' in file) {
    const f = file as File;
    if (f.type !== 'application/pdf') return error('File must be a PDF', 400);
    if (f.size > MAX_PDF) return error('PDF must be under 16 MB', 400);
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
      return error('File does not look like a PDF', 400);
    }
    if (!verified) return error('Tick the verification box: personal data scrubbed + Board-approved.', 400);
    pdfKey = `policies/${slug}-${randomId(4)}.pdf`;
    await env.MEDIA.put(pdfKey, bytes, { httpMetadata: { contentType: 'application/pdf' } });
  }

  const today = new Date().toISOString().slice(0, 10);
  const prev = await env.DB.prepare('SELECT status, pdf_key, last_reviewed FROM policies WHERE slug = ?')
    .bind(slug)
    .first<{ status: string; pdf_key: string | null; last_reviewed: string | null }>();
  const nextStatus = pdfKey && verified ? 'published' : (!pdfKey && prev?.status === 'published' ? 'published' : 'pending');
  await env.DB.prepare(
    `INSERT INTO policies (slug, title, category, pdf_key, last_reviewed, status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(slug) DO UPDATE SET
       title = excluded.title,
       category = COALESCE(excluded.category, policies.category),
       pdf_key = COALESCE(excluded.pdf_key, policies.pdf_key),
       last_reviewed = COALESCE(excluded.last_reviewed, policies.last_reviewed),
       status = excluded.status, updated_at = datetime('now')`
  )
    .bind(slug, name, category, pdfKey, lastReviewed || (pdfKey ? today : null), nextStatus)
    .run();
  if (pdfKey && verified) {
    await audit(env, admin.email, 'portal', 'publish', {
      kind: 'policy',
      summary: `Policy "${name}" published`,
      url: `${env.SITE_URL}/policies/${slug}/`,
      undo: { type: 'policy', slug, previous: prev || null },
      undone: false,
    });
  } else {
    await audit(env, admin.email, 'portal', 'policy.update', { slug, hasPdf: !!pdfKey, verified });
  }
  return json({ ok: true, slug });
};
