/**
 * Human-in-the-loop publishing: drafts → PUBLISH → live, with UNDO.
 * Nothing reaches the public site without an explicit PUBLISH from an
 * allowlisted admin (except CLEAR ALERT / UNDO which are removals).
 */
import type { Env } from './env';
import { randomId, slugify, setConfig, getConfig, audit } from './db';

export interface DraftRow {
  id: string;
  kind: string;
  sender: string;
  payload: string;
  status: string;
  created_at: string;
}

export async function cleanupDraftMedia(env: Env, draft: Pick<DraftRow, 'payload'>): Promise<void> {
  try {
    const payload = JSON.parse(draft.payload || '{}');
    const keys: string[] = [];
    if (typeof payload.pdfKey === 'string' && payload.pdfKey.startsWith('drafts/')) {
      keys.push(payload.pdfKey);
    }
    if (Array.isArray(payload.images)) {
      for (const img of payload.images) {
        if (typeof img?.key === 'string' && img.key.startsWith('drafts/')) {
          keys.push(img.key);
        }
      }
    }
    for (const key of keys) {
      await env.MEDIA.delete(key);
    }
  } catch {
    /* malformed payload must not block draft replacement/cancel */
  }
}

export async function createDraft(env: Env, sender: string, kind: string, payload: unknown): Promise<string> {
  const id = randomId();
  // One pending draft per sender per kind keeps the flow unambiguous.
  const stale = await env.DB.prepare(
    `SELECT payload FROM drafts WHERE sender = ? AND kind = ? AND status = 'pending'`
  )
    .bind(sender, kind)
    .all<{ payload: string }>();
  for (const row of stale.results || []) {
    await cleanupDraftMedia(env, row);
  }
  await env.DB.prepare(
    `UPDATE drafts SET status = 'expired' WHERE sender = ? AND kind = ? AND status = 'pending'`
  )
    .bind(sender, kind)
    .run();
  await env.DB.prepare(
    `INSERT INTO drafts (id, kind, sender, payload, status, expires_at)
     VALUES (?, ?, ?, ?, 'pending', datetime('now', '+24 hours'))`
  )
    .bind(id, kind, sender, JSON.stringify(payload))
    .run();
  return id;
}

export async function latestPendingDraft(env: Env, sender: string): Promise<DraftRow | null> {
  return env.DB.prepare(
    `SELECT id, kind, sender, payload, status, created_at FROM drafts
     WHERE sender = ? AND status = 'pending' AND expires_at > datetime('now')
     ORDER BY created_at DESC LIMIT 1`
  )
    .bind(sender)
    .first<DraftRow>();
}

export async function moveR2(env: Env, from: string, to: string): Promise<void> {
  const obj = await env.MEDIA.get(from);
  if (!obj) return;
  await env.MEDIA.put(to, obj.body, { httpMetadata: obj.httpMetadata });
  await env.MEDIA.delete(from);
}

/**
 * Mark the newest non-undone publish as superseded. Called by CLEAR ALERT so a
 * later UNDO cannot resurrect an alert the office explicitly removed.
 */
export async function supersedeLastPublish(env: Env): Promise<void> {
  await env.DB.prepare(
    `UPDATE audit_log SET detail = json_set(detail, '$.undone', 1)
     WHERE id = (SELECT id FROM audit_log WHERE action = 'publish' AND detail IS NOT NULL
                 AND json_extract(detail, '$.undone') = 0 ORDER BY id DESC LIMIT 1)`
  ).run();
}

export interface PublishResult {
  summary: string;
  url: string;
}

/** Apply a pending draft. Returns live URL + summary; writes undo info to audit. */
export async function publishDraft(env: Env, draft: DraftRow, actor: string): Promise<PublishResult> {
  const payload = JSON.parse(draft.payload);
  let undo: Record<string, unknown> = {};
  let summary = '';
  let url = env.SITE_URL;

  if (draft.kind === 'alert') {
    const prev = await env.DB.prepare('SELECT id FROM alerts WHERE active = 1').all<{ id: string }>();
    await env.DB.prepare('UPDATE alerts SET active = 0 WHERE active = 1').run();
    const id = randomId();
    await env.DB.prepare(
      'INSERT INTO alerts (id, severity, message, active, expires_at, created_by) VALUES (?, ?, ?, 1, ?, ?)'
    )
      .bind(id, payload.severity || 'info', payload.message, payload.expiresAt || null, actor)
      .run();
    undo = { type: 'alert', id, previousActive: (prev.results || []).map((r) => r.id) };
    summary = `Alert is live (${payload.severity}).`;
    url = `${env.SITE_URL}/`;
  } else if (draft.kind === 'news') {
    const slug = `${slugify(payload.title || payload.body || 'update')}-${randomId(3)}`;
    const images: Array<{ key: string; alt: string }> = payload.images || [];
    let imageKey: string | null = null;
    let imageAlt: string | null = null;
    if (images.length) {
      imageKey = `news/${randomId()}-${images[0].key.split('/').pop()}`;
      await moveR2(env, images[0].key, imageKey);
      imageAlt = images[0].alt || payload.title || 'School photo';
      // One photo per post: delete the remaining draft objects (no orphans).
      for (const extra of images.slice(1)) {
        if (extra.key?.startsWith('drafts/')) await env.MEDIA.delete(extra.key);
      }
    }
    const res = await env.DB.prepare(
      `INSERT INTO news_items (slug, title, body, category, image_key, image_alt, published, published_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 1, datetime('now'), ?)`
    )
      .bind(slug, payload.title || 'School update', payload.body, payload.category || 'news', imageKey, imageAlt, actor)
      .run();
    const id = res.meta.last_row_id;
    undo = { type: 'news', id };
    summary = `News post published: "${payload.title}".`;
    url = `${env.SITE_URL}/calendar-news/`;
  } else if (draft.kind === 'policy') {
    if (!payload.verified) {
      // Same safeguarding gate as the portal: personal data scrubbed +
      // Board-approved must be explicitly confirmed before going live.
      throw new Error('POLICY_NOT_VERIFIED');
    }
    const slug = payload.slug || slugify(payload.name || 'policy');
    const prev = await env.DB.prepare('SELECT status, pdf_key, last_reviewed FROM policies WHERE slug = ?')
      .bind(slug)
      .first<{ status: string; pdf_key: string | null; last_reviewed: string | null }>();
    let pdfKey: string | null = null;
    if (payload.pdfKey) {
      pdfKey = `policies/${slug}-${randomId(4)}.pdf`;
      await moveR2(env, payload.pdfKey, pdfKey);
    }
    const today = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO policies (slug, title, category, pdf_key, last_reviewed, status, updated_at)
       VALUES (?, ?, ?, ?, ?, 'published', datetime('now'))
       ON CONFLICT(slug) DO UPDATE SET
         title = excluded.title, pdf_key = COALESCE(excluded.pdf_key, policies.pdf_key),
         last_reviewed = excluded.last_reviewed, status = 'published', updated_at = datetime('now')`
    )
      .bind(slug, payload.name || slug, payload.category || null, pdfKey, today)
      .run();
    undo = { type: 'policy', slug, previous: prev || null };
    summary = `Policy "${payload.name}" updated and published.`;
    url = `${env.SITE_URL}/policies/${slug}/`;
  } else if (draft.kind === 'admissions') {
    const cfg = await getConfig(env);
    undo = {
      type: 'admissions',
      previous: {
        admissions_status: cfg.admissions_status,
        admissions_year: cfg.admissions_year,
        academic_year: cfg.academic_year,
      },
    };
    await setConfig(env, 'admissions_status', payload.status);
    if (payload.academicYear) {
      await setConfig(env, 'admissions_year', payload.academicYear);
      await setConfig(env, 'academic_year', payload.academicYear);
    }
    summary = `Admissions set to ${payload.status.toUpperCase()}${payload.academicYear ? ` for ${payload.academicYear}` : ''}.`;
    url = `${env.SITE_URL}/admissions/`;
  } else {
    throw new Error(`Unknown draft kind: ${draft.kind}`);
  }

  await env.DB.prepare(`UPDATE drafts SET status = 'published' WHERE id = ?`).bind(draft.id).run();
  await audit(env, actor, 'whatsapp', 'publish', { kind: draft.kind, draftId: draft.id, summary, url, undo, undone: false });
  return { summary, url };
}

/** Revert the most recent published item (UNDO). */
export async function undoLast(env: Env, actor: string): Promise<string | null> {
  const row = await env.DB.prepare(
    `SELECT id, detail FROM audit_log
     WHERE action = 'publish' AND detail IS NOT NULL AND json_extract(detail, '$.undone') = 0
     ORDER BY id DESC LIMIT 1`
  ).first<{ id: number; detail: string }>();
  if (!row) return null;
  const detail = JSON.parse(row.detail);
  const undo = detail.undo || {};

  if (undo.type === 'alert') {
    await env.DB.prepare('UPDATE alerts SET active = 0 WHERE id = ?').bind(undo.id).run();
    for (const prevId of undo.previousActive || []) {
      await env.DB.prepare('UPDATE alerts SET active = 1 WHERE id = ?').bind(prevId).run();
    }
  } else if (undo.type === 'news') {
    // Pull the photo out of public serving (back to non-servable drafts/).
    const item = await env.DB.prepare('SELECT image_key FROM news_items WHERE id = ?')
      .bind(undo.id)
      .first<{ image_key: string | null }>();
    if (item?.image_key?.startsWith('news/')) {
      const draftKey = `drafts/${item.image_key.split('/').pop()}`;
      await moveR2(env, item.image_key, draftKey);
      await env.DB.prepare('UPDATE news_items SET image_key = ? WHERE id = ?').bind(draftKey, undo.id).run();
    }
    await env.DB.prepare('UPDATE news_items SET published = 0, undone = 1 WHERE id = ?').bind(undo.id).run();
  } else if (undo.type === 'admissions') {
    for (const [k, v] of Object.entries(undo.previous || {})) {
      if (typeof v === 'string') await setConfig(env, k, v);
    }
  } else if (undo.type === 'policy') {
    const prev = undo.previous;
    const current = await env.DB.prepare('SELECT pdf_key FROM policies WHERE slug = ?')
      .bind(undo.slug)
      .first<{ pdf_key: string | null }>();
    // Delete the orphaned PDF from the undone publish (unless it's the restored one).
    if (current?.pdf_key && current.pdf_key !== prev?.pdf_key && current.pdf_key.startsWith('policies/')) {
      await env.MEDIA.delete(current.pdf_key);
    }
    if (prev) {
      await env.DB.prepare(
        `UPDATE policies SET status = ?, pdf_key = ?, last_reviewed = ?, updated_at = datetime('now') WHERE slug = ?`
      )
        .bind(prev.status, prev.pdf_key, prev.last_reviewed, undo.slug)
        .run();
    } else {
      await env.DB.prepare(`UPDATE policies SET status = 'pending', pdf_key = NULL WHERE slug = ?`).bind(undo.slug).run();
    }
  } else {
    return null;
  }

  await env.DB.prepare(`UPDATE audit_log SET detail = json_set(detail, '$.undone', 1) WHERE id = ?`).bind(row.id).run();
  await audit(env, actor, 'whatsapp', 'undo', { reverted: detail.summary, publishId: row.id });
  return `Undone: ${detail.summary}`;
}

/** STATUS reply: current alert, admissions, last 3 posts. */
export async function statusText(env: Env): Promise<string> {
  const alert = await env.DB.prepare(
    'SELECT severity, message, expires_at FROM alerts WHERE active = 1 ORDER BY created_at DESC LIMIT 1'
  ).first<{ severity: string; message: string; expires_at: string | null }>();
  const cfg = await getConfig(env);
  const { results } = await env.DB.prepare(
    `SELECT title, published_at FROM news_items WHERE published = 1 AND undone = 0
     ORDER BY published_at DESC LIMIT 3`
  ).all<{ title: string; published_at: string }>();

  const lines = ['📊 School website status', ''];
  lines.push(alert ? `🔔 Alert (${alert.severity}): ${alert.message}${alert.expires_at ? ` [until ${alert.expires_at}]` : ''}` : '🔔 Alert: none active');
  lines.push(`🎓 Admissions: ${(cfg.admissions_status || 'closed').toUpperCase()} ${cfg.admissions_year || ''}`.trim());
  lines.push(`📅 Academic year: ${cfg.academic_year || '—'}`);
  lines.push('', '📰 Last posts:');
  if (results?.length) {
    for (const r of results) lines.push(`• ${r.title} (${(r.published_at || '').slice(0, 10)})`);
  } else {
    lines.push('• none yet');
  }
  return lines.join('\n');
}

/** Preview text for a draft (human-in-the-loop confirmation). */
export function previewText(kind: string, payload: any, hasImages: boolean): string {
  const lines = ['📝 Draft ready for review', ''];
  if (kind === 'alert') {
    lines.push(`Type: ${payload.severity} alert`, `Message: ${payload.message}`);
    if (payload.expiresAt) lines.push(`Expires: ${payload.expiresAt}`);
  } else if (kind === 'news') {
    lines.push(`Headline: ${payload.title}`, `Category: ${payload.category}`, '', payload.body);
    if (hasImages) lines.push('', `📷 ${payload.images?.length || 0} photo(s) attached (metadata stripped).`);
  } else if (kind === 'policy') {
    lines.push(
      `Policy: ${payload.name}`,
      payload.pdfKey ? 'PDF: attached ✓' : 'PDF: none attached yet',
      payload.verified
        ? 'Verification: scrubbed + Board-approved ✓'
        : 'Verification: NOT confirmed — reply VERIFY POLICY before PUBLISH'
    );
  } else if (kind === 'admissions') {
    lines.push(`Admissions → ${payload.status.toUpperCase()}${payload.academicYear ? ` ${payload.academicYear}` : ''}`);
  }
  return lines.join('\n');
}
