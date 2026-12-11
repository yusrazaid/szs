/**
 * /admin/api/news — News & Photos tab.
 * GET: all items (incl. unpublished). POST multipart: create/update with
 * optional photo (EXIF/GPS stripped before R2). POST JSON: publish/unpublish/delete.
 */
import type { Env } from '../../_lib/env';
import { requireAdmin, csrfOk } from '../../_lib/auth';
import { json, error } from '../../_lib/http';
import { audit, randomId, slugify } from '../../_lib/db';
import { stripImageMetadata } from '../../_lib/exif';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_UPLOAD = 8 * 1024 * 1024;

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  const { results } = await env.DB.prepare(
    'SELECT id, slug, title, body, category, image_key, image_alt, published, published_at, created_at, undone FROM news_items ORDER BY id DESC LIMIT 100'
  ).all();
  return json({ items: results || [] });
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const admin = await requireAdmin(request, env);
  if (!admin) return error('Not signed in', 401);
  if (!csrfOk(request)) return error('Missing client header', 403);

  const ct = request.headers.get('Content-Type') || '';

  // JSON actions: publish / unpublish / delete
  if (ct.includes('application/json')) {
    const body = (await request.json().catch(() => null)) as any;
    const id = Number(body?.id);
    if (!id) return error('id required', 400);
    if (body.action === 'publish') {
      await env.DB.prepare(`UPDATE news_items SET published = 1, undone = 0, published_at = datetime('now') WHERE id = ?`).bind(id).run();
      await audit(env, admin.email, 'portal', 'publish', {
        kind: 'news',
        summary: `News post #${id} published`,
        url: `${env.SITE_URL}/calendar-news/`,
        undo: { type: 'news', id },
        undone: false,
      });
      return json({ ok: true });
    } else if (body.action === 'unpublish') {
      await env.DB.prepare('UPDATE news_items SET published = 0 WHERE id = ?').bind(id).run();
    } else if (body.action === 'delete') {
      await env.DB.prepare('DELETE FROM news_items WHERE id = ?').bind(id).run();
    } else {
      return error('Unknown action', 400);
    }
    await audit(env, admin.email, 'portal', `news.${body.action}`, { id });
    return json({ ok: true });
  }

  // Multipart create (with optional photo)
  if (!ct.includes('multipart/form-data')) return error('Expected multipart form or JSON', 400);
  const form = await request.formData();
  const title = String(form.get('title') || '').trim().slice(0, 120);
  const body = String(form.get('body') || '').trim().slice(0, 8000);
  const category = ['news', 'event', 'announcement'].includes(String(form.get('category'))) ? String(form.get('category')) : 'news';
  const publish = String(form.get('publish') || '') === '1';
  const imageAlt = String(form.get('imageAlt') || '').trim().slice(0, 200);
  const consentConfirmed = String(form.get('consentConfirmed') || '') === '1';
  if (!title || !body) return error('Title and body are required', 400);

  let imageKey: string | null = null;
  const file = form.get('image');
  if (file && typeof file === 'object' && 'arrayBuffer' in file) {
    const f = file as File;
    if (!IMAGE_TYPES.includes(f.type)) return error('Photo must be JPEG, PNG, WebP or GIF', 400);
    if (f.size > MAX_UPLOAD) return error('Photo must be under 8 MB', 400);
    if (publish && !consentConfirmed) {
      return error('Confirm parental photo consent before publishing photos.', 400);
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const stripped = stripImageMetadata(bytes, f.type);
    const ext = f.type.includes('png') ? 'png' : f.type.includes('webp') ? 'webp' : f.type.includes('gif') ? 'gif' : 'jpg';
    imageKey = `${publish ? 'news' : 'drafts'}/${randomId()}.${ext}`;
    await env.MEDIA.put(imageKey, stripped, { httpMetadata: { contentType: f.type } });
  }

  const slug = `${slugify(title)}-${randomId(3)}`;
  const res = await env.DB.prepare(
    `INSERT INTO news_items (slug, title, body, category, image_key, image_alt, published, published_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ${publish ? "datetime('now')" : 'NULL'}, ?)`
  )
    .bind(slug, title, body, category, imageKey, imageAlt || title, publish ? 1 : 0, admin.email)
    .run();
  await audit(env, admin.email, 'portal', 'news.create', { id: res.meta.last_row_id, publish, hasPhoto: !!imageKey });
  return json({ ok: true, id: res.meta.last_row_id, slug });
};
