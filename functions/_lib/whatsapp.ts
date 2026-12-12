/**
 * Meta WhatsApp Cloud API helpers — signature verification, service messages,
 * media download. Free-form service messages inside the 24h customer-service
 * window (no paid templates).
 */

export interface WhatsAppEnv {
  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_API_VERSION?: string;
}

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time string comparison (equal lengths assumed for hex digests). */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Verify X-Hub-Signature-256: sha256=HMAC_SHA256(rawBody, appSecret). */
export async function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string | undefined
): Promise<boolean> {
  if (!signatureHeader || !appSecret) return false;
  const expectedPrefix = 'sha256=';
  if (!signatureHeader.startsWith(expectedPrefix)) return false;
  const provided = signatureHeader.slice(expectedPrefix.length).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  return timingSafeEqual(toHex(digest), provided);
}

/** Masked actor id for audit logs — never store raw personal numbers in logs. */
export async function maskPhone(phone: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`szs-actor:${phone}`));
  return 'wa:' + toHex(digest).slice(0, 12);
}

export function graphBase(env: WhatsAppEnv): string {
  const v = env.WHATSAPP_API_VERSION || 'v21.0';
  return `https://graph.facebook.com/${v}`;
}

/** Send a free-form text service message (24h window). Truncates to 4096 chars. */
export async function sendText(env: WhatsAppEnv, to: string, text: string): Promise<boolean> {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) return false;
  const res = await fetch(`${graphBase(env)}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: text.slice(0, 4096) },
    }),
  });
  return res.ok;
}

const TRUSTED_MEDIA_HOST_RE = /(^|\.)((fbcdn|whatsapp)\.net|(fbsbx|facebook)\.com)$/i;
const MEDIA_ID_RE = /^[\w.-]{1,128}$/;

export function isTrustedMediaUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && TRUSTED_MEDIA_HOST_RE.test(u.hostname);
  } catch {
    return false;
  }
}

/** Resolve a media id to its download URL, then fetch the bytes. */
export async function downloadMedia(
  env: WhatsAppEnv,
  mediaId: string
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!env.WHATSAPP_ACCESS_TOKEN || !MEDIA_ID_RE.test(mediaId)) return null;
  const metaRes = await fetch(`${graphBase(env)}/${encodeURIComponent(mediaId)}`, {
    headers: { Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` },
  });
  if (!metaRes.ok) return null;
  const meta = (await metaRes.json()) as { url?: string; mime_type?: string };
  if (!meta.url || !isTrustedMediaUrl(meta.url)) return null;
  const fileRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` },
  });
  if (!fileRes.ok) return null;
  const buf = await fileRes.arrayBuffer();
  if (buf.byteLength > 16 * 1024 * 1024) return null; // 16MB cap
  return {
    bytes: new Uint8Array(buf),
    contentType: meta.mime_type || fileRes.headers.get('Content-Type') || 'application/octet-stream',
  };
}

/** Extract incoming messages from a Meta webhook payload (defensive parsing). */
export interface IncomingMessage {
  from: string;
  type: string;
  text?: string;
  mediaId?: string;
  mediaMimeType?: string;
  caption?: string;
  messageId: string;
}

export function extractMessages(payload: any): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  const entries = payload?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries) {
    const changes = entry?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const messages = change?.value?.messages;
      if (!Array.isArray(messages)) continue;
      for (const m of messages) {
        if (!m?.from || !m?.type) continue;
        const msg: IncomingMessage = { from: String(m.from), type: String(m.type), messageId: String(m.id || '') };
        if (m.type === 'text' && m.text?.body) msg.text = String(m.text.body);
        if (m.type === 'image' && m.image?.id) {
          msg.mediaId = String(m.image.id);
          msg.mediaMimeType = m.image.mime_type;
          msg.caption = m.image.caption ? String(m.image.caption) : undefined;
        }
        if (m.type === 'document' && m.document?.id) {
          msg.mediaId = String(m.document.id);
          msg.mediaMimeType = m.document.mime_type;
          msg.caption = m.document.caption ? String(m.document.caption) : undefined;
        }
        out.push(msg);
      }
    }
  }
  return out;
}
