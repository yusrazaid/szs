import { describe, it, expect } from 'vitest';
import { verifyWebhookSignature, timingSafeEqual, extractMessages, maskPhone, isTrustedMediaUrl, downloadMedia } from '../functions/_lib/whatsapp';

async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

describe('verifyWebhookSignature', () => {
  const secret = 'test-app-secret';
  const body = '{"entry":[{"changes":[{"value":{"messages":[{"from":"353861234567","type":"text","text":{"body":"STATUS"},"id":"wamid.X"}]}}]}]}';

  it('accepts a correct sha256 signature', async () => {
    const header = 'sha256=' + (await hmacHex(secret, body));
    expect(await verifyWebhookSignature(body, header, secret)).toBe(true);
  });

  it('rejects a tampered body', async () => {
    const header = 'sha256=' + (await hmacHex(secret, body));
    expect(await verifyWebhookSignature(body + ' ', header, secret)).toBe(false);
  });

  it('rejects a wrong secret', async () => {
    const header = 'sha256=' + (await hmacHex('other-secret', body));
    expect(await verifyWebhookSignature(body, header, secret)).toBe(false);
  });

  it('fails closed with missing header or secret', async () => {
    const header = 'sha256=' + (await hmacHex(secret, body));
    expect(await verifyWebhookSignature(body, null, secret)).toBe(false);
    expect(await verifyWebhookSignature(body, header, undefined)).toBe(false);
  });

  it('rejects malformed headers', async () => {
    expect(await verifyWebhookSignature(body, 'sha1=abc', secret)).toBe(false);
    expect(await verifyWebhookSignature(body, 'sha256=zzzz', secret)).toBe(false);
    expect(await verifyWebhookSignature(body, 'sha256=' + 'a'.repeat(63), secret)).toBe(false);
  });
});

describe('timingSafeEqual', () => {
  it('compares equal and unequal strings', () => {
    expect(timingSafeEqual('abc123', 'abc123')).toBe(true);
    expect(timingSafeEqual('abc123', 'abc124')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('extractMessages', () => {
  it('extracts text, image and document messages', () => {
    const payload = {
      entry: [{
        changes: [{
          value: {
            messages: [
              { from: '353861111111', type: 'text', id: '1', text: { body: 'NEWS: hello' } },
              { from: '353861111111', type: 'image', id: '2', image: { id: 'media-1', mime_type: 'image/jpeg', caption: 'NEWS: photo' } },
              { from: '353861111111', type: 'document', id: '3', document: { id: 'media-2', mime_type: 'application/pdf', caption: 'POLICY: Test' } },
            ],
          },
        }],
      }],
    };
    const msgs = extractMessages(payload);
    expect(msgs).toHaveLength(3);
    expect(msgs[0].text).toBe('NEWS: hello');
    expect(msgs[1].mediaId).toBe('media-1');
    expect(msgs[2].mediaMimeType).toBe('application/pdf');
  });

  it('survives malformed payloads (statuses, no entry, nulls)', () => {
    expect(extractMessages(null)).toEqual([]);
    expect(extractMessages({})).toEqual([]);
    expect(extractMessages({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] })).toEqual([]);
    expect(extractMessages({ entry: [{ changes: [{ value: { messages: [null, { from: 'x' }] } }] }] })).toEqual([]);
  });
});

describe('maskPhone', () => {
  it('is deterministic and never contains the raw number', async () => {
    const a = await maskPhone('+353861234567');
    const b = await maskPhone('+353861234567');
    expect(a).toBe(b);
    expect(a.startsWith('wa:')).toBe(true);
    expect(a).not.toContain('1234567');
  });
});

describe('media download URL & ID safety', () => {
  it('allows only HTTPS Meta/WhatsApp media domains', () => {
    expect(isTrustedMediaUrl('https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123')).toBe(true);
    expect(isTrustedMediaUrl('https://mmg.whatsapp.net/d/f/abc.enc')).toBe(true);
    expect(isTrustedMediaUrl('http://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123')).toBe(false);
    expect(isTrustedMediaUrl('https://evil.example.com/steal')).toBe(false);
    expect(isTrustedMediaUrl('https://whatsapp.net.evil.com/steal')).toBe(false);
    expect(isTrustedMediaUrl('not-a-url')).toBe(false);
  });

  it('rejects path-traversal or malformed mediaId before making any fetch', async () => {
    const res = await downloadMedia({ WHATSAPP_ACCESS_TOKEN: 'tok' }, '../etc/passwd');
    expect(res).toBeNull();
  });
});
