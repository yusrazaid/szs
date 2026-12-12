/**
 * Channel A — WhatsApp-to-Website bot (Meta WhatsApp Cloud API).
 *
 * GET  /api/webhooks/whatsapp  → Meta subscription verification (hub.challenge)
 * POST /api/webhooks/whatsapp  → signed webhook; allowlisted admins only.
 *
 * Security: X-Hub-Signature-256 HMAC verification on the RAW body; sender
 * allowlist (env ALLOWED_ADMINS + D1 admins table); unauthorized senders are
 * silently ignored (audit-logged with masked id). Message-id dedupe stops
 * Meta retry double-processing.
 *
 * Flow: command → draft → preview → PUBLISH/EDIT/CANCEL. Photos get EXIF/GPS
 * stripped before R2 upload + a mandatory parental-consent reminder.
 */
import type { Env } from '../../_lib/env';
import { isAllowedPhone, normalizePhone } from '../../_lib/env';
import { json, error, safeEqual } from '../../_lib/http';
import { verifyWebhookSignature, extractMessages, sendText, downloadMedia, maskPhone } from '../../_lib/whatsapp';
import { parseCommand, HELP_TEXT, CONFIRM_PROMPT, PHOTO_CONSENT_REMINDER } from '../../_lib/commands';
import { formatDraft, classifyIntent } from '../../_lib/llm';
import { detectImageMime, stripImageMetadata } from '../../_lib/exif';
import { createDraft, latestPendingDraft, publishDraft, undoLast, statusText, previewText, supersedeLastPublish, cleanupDraftMedia } from '../../_lib/publish';
import { audit, slugify, randomId } from '../../_lib/db';
import { rateLimit } from '../../_lib/ratelimit';

const MAX_UPLOAD = 8 * 1024 * 1024;
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  if (mode === 'subscribe' && token && env.WHATSAPP_VERIFY_TOKEN && safeEqual(token, env.WHATSAPP_VERIFY_TOKEN) && challenge) {
    return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }
  return error('Verification failed', 403);
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  const raw = await request.text();
  const signatureOk = await verifyWebhookSignature(raw, request.headers.get('X-Hub-Signature-256'), env.WHATSAPP_APP_SECRET);
  if (!signatureOk) return error('Invalid signature', 401);

  let payload: any;
  try {
    payload = JSON.parse(raw);
  } catch {
    return error('Invalid JSON', 400);
  }

  const messages = extractMessages(payload);
  for (const msg of messages) {
    try {
      await handleMessage(env, msg);
    } catch (e) {
      // Never leak internals to the sender; log for the maintainer.
      await audit(env, await maskPhone(msg.from), 'whatsapp', 'error', { message: String(e).slice(0, 300) });
      await sendText(env, msg.from, 'Sorry — something went wrong handling that. Please try again, or use the /admin portal.');
    }
  }
  // Always 200 so Meta doesn't retry-storm.
  return json({ ok: true });
};

async function isAuthorized(env: Env, phone: string): Promise<boolean> {
  if (isAllowedPhone(env, phone)) return true;
  // D1 admins table stores digits-only (normalised on insert) — Meta's `from`
  // arrives without '+', so query with the same normalisation.
  const row = await env.DB.prepare('SELECT phone FROM admins WHERE phone = ?')
    .bind(normalizePhone(phone))
    .first();
  return !!row;
}

async function handleMessage(env: Env, msg: { from: string; type: string; text?: string; mediaId?: string; mediaMimeType?: string; caption?: string; messageId: string }): Promise<void> {
  const actor = await maskPhone(msg.from);

  if (!(await isAuthorized(env, msg.from))) {
    await audit(env, actor, 'whatsapp', 'rejected', { type: msg.type });
    return; // silent ignore for unauthorized numbers
  }

  // Dedupe Meta retries (24h window).
  if (msg.messageId && !(await rateLimit(env, `wa-msg:${msg.messageId}`, 1, 86400))) return;

  const text = (msg.text || msg.caption || '').trim();

  // --- Media attachments (photos / PDFs) ---
  if (msg.mediaId) {
    await handleMedia(env, msg, actor, text);
    return;
  }

  if (!text) return;
  const cmd = parseCommand(text);

  switch (cmd.kind) {
    case 'status':
      await sendText(env, msg.from, await statusText(env));
      return;

    case 'clear-alert': {
      const active = await env.DB.prepare('SELECT id FROM alerts WHERE active = 1').all<{ id: string }>();
      await env.DB.prepare('UPDATE alerts SET active = 0 WHERE active = 1').run();
      await supersedeLastPublish(env); // UNDO must not resurrect an explicitly cleared alert
      await audit(env, actor, 'whatsapp', 'clear-alert', { cleared: (active.results || []).map((r) => r.id) });
      await sendText(env, msg.from, '✅ Alert banner cleared — the homepage is back to normal.');
      return;
    }

    case 'undo': {
      const result = await undoLast(env, actor);
      await sendText(env, msg.from, result ? `↩️ ${result}` : 'Nothing to undo.');
      return;
    }

    case 'publish': {
      const draft = await latestPendingDraft(env, actor);
      if (!draft) {
        await sendText(env, msg.from, 'No pending draft. Send ALERT:, NEWS:, POLICY: or ADMISSIONS: first.');
        return;
      }
      const payload = JSON.parse(draft.payload);
      if (draft.kind === 'policy' && !payload.pdfKey) {
        await sendText(env, msg.from, 'This policy draft has no PDF attached yet. Send the PDF with caption POLICY: <name>, then PUBLISH.');
        return;
      }
      if (draft.kind === 'policy' && !payload.verified) {
        await sendText(env, msg.from, '🛡️ Before this policy can go live, confirm the PDF has personal data scrubbed and is the Board-approved version.\nReply VERIFY POLICY, then PUBLISH.');
        return;
      }
      const { summary, url } = await publishDraft(env, draft, actor);
      await sendText(env, msg.from, `✅ ${summary}\nLive: ${url}`);
      return;
    }

    case 'verify-policy': {
      const draft = await latestPendingDraft(env, actor);
      if (!draft || draft.kind !== 'policy') {
        await sendText(env, msg.from, 'No pending policy draft to verify. Start with POLICY: <name> and attach the PDF.');
        return;
      }
      const payload = JSON.parse(draft.payload);
      payload.verified = true;
      await env.DB.prepare('UPDATE drafts SET payload = ? WHERE id = ?').bind(JSON.stringify(payload), draft.id).run();
      await audit(env, actor, 'whatsapp', 'draft.policy.verified', { draftId: draft.id, name: payload.name });
      await sendText(env, msg.from, previewText('policy', payload, false) + '\n\nVerification recorded: scrubbed + Board-approved.\n' + CONFIRM_PROMPT);
      return;
    }

    case 'edit': {
      const draft = await latestPendingDraft(env, actor);
      if (!draft) {
        await sendText(env, msg.from, 'No pending draft to edit.');
        return;
      }
      const payload = JSON.parse(draft.payload);
      if (draft.kind === 'news') {
        const merged = `${payload.body}\n\n[Edit] ${cmd.body}`;
        const formatted = await formatDraft(env, merged);
        payload.body = formatted?.body || merged;
        if (formatted?.headline) payload.title = formatted.headline;
      } else if (draft.kind === 'alert') {
        const reparse = parseCommand(`ALERT: ${cmd.body}`);
        payload.message = reparse.body || cmd.body;
        payload.severity = reparse.severity || payload.severity;
        payload.expiresAt = reparse.expiresAt ?? payload.expiresAt;
      } else if (draft.kind === 'admissions') {
        const reparse = parseCommand(`ADMISSIONS: ${cmd.body}`);
        if (reparse.kind === 'admissions') {
          payload.status = reparse.admissionsStatus;
          payload.academicYear = reparse.academicYear || payload.academicYear;
        } else {
          payload.note = cmd.body;
        }
      } else {
        payload.note = cmd.body;
      }
      await env.DB.prepare('UPDATE drafts SET payload = ? WHERE id = ?').bind(JSON.stringify(payload), draft.id).run();
      await audit(env, actor, 'whatsapp', 'draft.edit', { draftId: draft.id });
      await sendText(env, msg.from, previewText(draft.kind, payload, !!payload.images?.length) + '\n\n' + CONFIRM_PROMPT);
      return;
    }

    case 'cancel': {
      const draft = await latestPendingDraft(env, actor);
      if (draft) {
        await cleanupDraftMedia(env, draft);
        await env.DB.prepare(`UPDATE drafts SET status = 'cancelled' WHERE id = ?`).bind(draft.id).run();
        await audit(env, actor, 'whatsapp', 'draft.cancel', { draftId: draft.id });
        await sendText(env, msg.from, '🗑️ Draft discarded. Nothing was published.');
      } else {
        await sendText(env, msg.from, 'No pending draft to cancel.');
      }
      return;
    }

    case 'alert': {
      const formatted = await formatDraft(env, cmd.body || '');
      const payload = {
        message: formatted?.body || cmd.body,
        severity: cmd.severity || 'info',
        expiresAt: cmd.expiresAt || null,
      };
      await createDraft(env, actor, 'alert', payload);
      await audit(env, actor, 'whatsapp', 'draft.alert', { severity: payload.severity });
      await sendText(env, msg.from, previewText('alert', payload, false) + '\n\n' + CONFIRM_PROMPT);
      return;
    }

    case 'news': {
      const formatted = await formatDraft(env, cmd.body || '');
      const payload = {
        title: formatted?.headline || (cmd.body || 'School update').split('\n')[0].slice(0, 80),
        body: formatted?.body || cmd.body,
        category: formatted?.category || 'news',
        images: [] as Array<{ key: string; alt: string }>,
      };
      await createDraft(env, actor, 'news', payload);
      await audit(env, actor, 'whatsapp', 'draft.news', {});
      await sendText(
        env,
        msg.from,
        previewText('news', payload, false) +
          '\n\nSend photos now to attach them to this draft, or reply PUBLISH.\n' +
          CONFIRM_PROMPT
      );
      return;
    }

    case 'policy': {
      const payload = { name: cmd.body, slug: slugify(cmd.body || 'policy'), pdfKey: null as string | null };
      await createDraft(env, actor, 'policy', payload);
      await audit(env, actor, 'whatsapp', 'draft.policy', { name: payload.name });
      await sendText(
        env,
        msg.from,
        previewText('policy', payload, false) + '\n\nSend the PDF with caption POLICY: ' + payload.name + ', then reply PUBLISH.\n' + CONFIRM_PROMPT
      );
      return;
    }

    case 'admissions': {
      const payload = { status: cmd.admissionsStatus, academicYear: cmd.academicYear || null };
      await createDraft(env, actor, 'admissions', payload);
      await audit(env, actor, 'whatsapp', 'draft.admissions', payload);
      await sendText(env, msg.from, previewText('admissions', payload, false) + '\n\n' + CONFIRM_PROMPT);
      return;
    }

    default: {
      // Natural-language fallback: optional LLM intent classification.
      const intent = await classifyIntent(env, text);
      if (intent && intent.kind !== 'unknown') {
        const reparse = parseCommand(`${intent.kind === 'alert' ? 'ALERT' : 'NEWS'}: ${intent.text}`);
        if (reparse.kind === 'alert' || reparse.kind === 'news') {
          // Re-enter as a prefixed command by synthesising the text.
          await handleMessage(env, { ...msg, text: `${reparse.kind === 'alert' ? 'ALERT' : 'NEWS'}: ${intent.text}`, messageId: '' });
          return;
        }
      }
      await sendText(env, msg.from, HELP_TEXT);
      return;
    }
  }
}

async function handleMedia(env: Env, msg: { from: string; mediaId?: string; mediaMimeType?: string; caption?: string }, actor: string, caption: string): Promise<void> {
  const downloaded = await downloadMedia(env, msg.mediaId!);
  if (!downloaded) {
    await sendText(env, msg.from, 'Could not download that attachment from WhatsApp. Please try again.');
    return;
  }
  const { bytes } = downloaded;
  if (bytes.byteLength > MAX_UPLOAD) {
    await sendText(env, msg.from, 'That file is larger than 8 MB — please send a smaller version.');
    return;
  }

  const cmd = caption ? parseCommand(caption) : { kind: 'unknown' as const };

  // PDF → policy flow (require %PDF magic bytes, never trust content-type header alone)
  if (bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    const draft = cmd.kind === 'policy' ? null : await latestPendingDraft(env, actor);
    const existingPayload = draft?.kind === 'policy' ? JSON.parse(draft.payload) : null;
    const name = cmd.kind === 'policy' ? cmd.body : existingPayload?.name || null;
    if (!name) {
      await sendText(env, msg.from, 'Send the PDF with a caption like POLICY: Anti-Bullying Policy (or start a POLICY: draft first).');
      return;
    }
    const key = `drafts/${randomId()}.pdf`;
    await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: 'application/pdf' } });
    const payload = { name, slug: slugify(name), pdfKey: key, verified: false };
    if (draft && draft.kind === 'policy' && existingPayload) {
      if (typeof existingPayload.pdfKey === 'string' && existingPayload.pdfKey.startsWith('drafts/')) {
        await env.MEDIA.delete(existingPayload.pdfKey);
      }
      await env.DB.prepare('UPDATE drafts SET payload = ? WHERE id = ?')
        .bind(JSON.stringify({ ...existingPayload, pdfKey: key, verified: false }), draft.id)
        .run();
    } else {
      await createDraft(env, actor, 'policy', payload);
    }
    await audit(env, actor, 'whatsapp', 'draft.policy.pdf', { name });
    await sendText(env, msg.from, previewText('policy', payload, false) + '\n\n' + CONFIRM_PROMPT);
    return;
  }

  // Image → news flow (magic-byte verified + EXIF/GPS stripped BEFORE storage)
  const mime = detectImageMime(bytes);
  if (!mime) {
    await sendText(env, msg.from, 'Only photos (JPEG/PNG/WebP/GIF) and policy PDFs are supported.');
    return;
  }
  let draft = await latestPendingDraft(env, actor);
  if (cmd.kind !== 'news' && (!draft || draft.kind !== 'news')) {
    await sendText(env, msg.from, 'Start a news draft first: send NEWS: <text>, then attach photos. ' + PHOTO_CONSENT_REMINDER);
    return;
  }
  if (cmd.kind !== 'news' && draft && draft.kind === 'news') {
    const existing = JSON.parse(draft.payload);
    if (Array.isArray(existing.images) && existing.images.length >= 6) {
      await sendText(env, msg.from, 'Maximum 6 photos per news post — reply PUBLISH or CANCEL.');
      return;
    }
  }

  const stripped = stripImageMetadata(bytes, mime);
  if (!stripped) {
    await sendText(env, msg.from, 'That photo could not be verified as metadata-free, so it was rejected for privacy. Please send a different version (e.g. re-save or screenshot it).');
    return;
  }
  const ext = EXT_BY_MIME[mime] || 'jpg';
  const key = `drafts/${randomId()}.${ext}`;
  await env.MEDIA.put(key, stripped, { httpMetadata: { contentType: mime } });

  if (cmd.kind === 'news') {
    const formatted = await formatDraft(env, cmd.body || 'School update');
    const payload = {
      title: formatted?.headline || (cmd.body || 'School update').split('\n')[0].slice(0, 80),
      body: formatted?.body || cmd.body || 'School update',
      category: formatted?.category || 'news',
      images: [{ key, alt: cmd.body?.slice(0, 120) || 'School photo' }],
    };
    await createDraft(env, actor, 'news', payload);
    draft = await latestPendingDraft(env, actor);
  } else if (draft && draft.kind === 'news') {
    const payload = JSON.parse(draft.payload);
    payload.images = [...(payload.images || []), { key, alt: caption.slice(0, 120) || 'School photo' }].slice(0, 6);
    await env.DB.prepare('UPDATE drafts SET payload = ? WHERE id = ?').bind(JSON.stringify(payload), draft.id).run();
  }

  await audit(env, actor, 'whatsapp', 'draft.news.photo', { key });
  const payload = JSON.parse((await latestPendingDraft(env, actor))!.payload);
  await sendText(
    env,
    msg.from,
    `📷 Photo attached (location/EXIF metadata removed).\n\n` +
      previewText('news', payload, true) +
      '\n\n' + PHOTO_CONSENT_REMINDER + '\n' + CONFIRM_PROMPT
  );
}
