/**
 * /admin/api/news — News & Photos tab.
 * GET: all items (incl. unpublished). POST multipart: create/update with
 * optional photo (EXIF/GPS stripped before R2). POST JSON: publish/unpublish/delete.
 */
import type { Env } from '../../_lib/env';
import { requireAdmin, csrfOk } from '../../_lib/auth';
import { json, error } from '../../_lib/http';
import { audit, randomId, slugify } from '../../_lib/db';
import { detectImageMime, stripImageMetadata } from '../../_lib/exif';
import { moveR2 } from '../../_lib/publish';

const MAX_UPLOAD = 8 * 1024 * 1024;
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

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
    const item = await env.DB.prepare('SELECT image_key FROM news_items WHERE id = ?')
      .bind(id)
      .first<{ image_key: string | null }>();
    if (!item) return error('Not found', 404);

    if (body.action === 'publish') {
      // Same parental-consent gate as the multipart path and the WhatsApp bot.
      if (item.image_key && body.consentConfirmed !== '1' && body.consentConfirmed !== true) {
        return error('This post has a photo — confirm parental photo consent before publishing.', 400);
      }
      let imageKey = item.image_key;
      if (imageKey?.startsWith('drafts/')) {
        const liveKey = `news/${imageKey.split('/').pop()}`;
        await moveR2(env, imageKey, liveKey);
        imageKey = liveKey;
        await env.DB.prepare('UPDATE news_items SET image_key = ? WHERE id = ?').bind(imageKey, id).run();
      }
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
      // Pull any live photo out of public serving.
      if (item.image_key?.startsWith('news/')) {
        const draftKey = `drafts/${item.image_key.split('/').pop()}`;
        await moveR2(env, item.image_key, draftKey);
        await env.DB.prepare('UPDATE news_items SET image_key = ? WHERE id = ?').bind(draftKey, id).run();
      }
      await env.DB.prepare('UPDATE news_items SET published = 0 WHERE id = ?').bind(id).run();
      await env.DB.prepare(
        `UPDATE audit_log SET detail = json_set(detail, '$.undone', 1)
         WHERE action = 'publish' AND detail IS NOT NULL
           AND json_extract(detail, '$.undo.type') = 'news'
           AND json_extract(detail, '$.undo.id') = ?
           AND json_extract(detail, '$.undone') = 0`
      )
        .bind(id)
        .run();
    } else if (body.action === 'delete') {
      if (item.image_key) await env.MEDIA.delete(item.image_key);
      await env.DB.prepare('DELETE FROM news_items WHERE id = ?').bind(id).run();
      await env.DB.prepare(
        `UPDATE audit_log SET detail = json_set(detail, '$.undone', 1)
         WHERE action = 'publish' AND detail IS NOT NULL
           AND json_extract(detail, '$.undo.type') = 'news'
           AND json_extract(detail, '$.undo.id') = ?
           AND json_extract(detail, '$.undone') = 0`
      )
        .bind(id)
        .run();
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
    if (f.size === 0) return error('Uploaded photo is empty', 400);
    if (f.size > MAX_UPLOAD) return error('Photo must be under 8 MB', 400);
    if (publish && !consentConfirmed) {
      return error('Confirm parental photo consent before publishing photos.', 400);
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const mime = detectImageMime(bytes);
    if (!mime) return error('Photo must be JPEG, PNG, WebP or GIF', 400);
    const stripped = stripImageMetadata(bytes, mime);
    if (!stripped) return error('Photo could not be verified as metadata-free — rejected for privacy. Re-save or screenshot it and try again.', 400);
    const ext = EXT_BY_MIME[mime] || 'jpg';
    imageKey = `${publish ? 'news' : 'drafts'}/${randomId()}.${ext}`;
    await env.MEDIA.put(imageKey, stripped, { httpMetadata: { contentType: mime } });
  }

  const slug = `${slugify(title)}-${randomId(3)}`;
  const res = await env.DB.prepare(
    `INSERT INTO news_items (slug, title, body, category, image_key, image_alt, published, published_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ${publish ? "datetime('now')" : 'NULL'}, ?)`
  )
    .bind(slug, title, body, category, imageKey, imageAlt || title, publish ? 1 : 0, admin.email)
    .run();
  const id = res.meta.last_row_id;
  if (publish) {
    await audit(env, admin.email, 'portal', 'publish', {
      kind: 'news',
      summary: `News post published: "${title}"`,
      url: `${env.SITE_URL}/calendar-news/`,
      undo: { type: 'news', id },
      undone: false,
    });
  } else {
    await audit(env, admin.email, 'portal', 'news.create', { id, publish, hasPhoto: !!imageKey });
  }
  return json({ ok: true, id, slug });
};
