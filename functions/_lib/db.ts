/** D1 access helpers — site config, audit, references. */
import type { Env } from './env';

export async function getConfig(env: Env): Promise<Record<string, string>> {
  const { results } = await env.DB.prepare('SELECT key, value FROM site_config').all<{ key: string; value: string }>();
  const out: Record<string, string> = {};
  for (const row of results || []) out[row.key] = row.value;
  return out;
}

export async function setConfig(env: Env, key: string, value: string): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO site_config (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  )
    .bind(key, value)
    .run();
}

export async function audit(
  env: Env,
  actor: string,
  channel: 'whatsapp' | 'portal' | 'system',
  action: string,
  detail: unknown = null
): Promise<void> {
  await env.DB.prepare('INSERT INTO audit_log (actor, channel, action, detail) VALUES (?, ?, ?, ?)')
    .bind(actor, channel, action, detail === null ? null : JSON.stringify(detail))
    .run();
}

/** Human-facing reference numbers: SZS-2026-0001 / APP-2026-0001.
 * Uses MAX suffix instead of COUNT(*) so GDPR record deletions never reuse a number. */
export async function nextReference(env: Env, kind: 'contact' | 'application'): Promise<string> {
  const prefix = kind === 'contact' ? 'SZS' : 'APP';
  const year = new Date().getFullYear();
  const row = await env.DB.prepare(
    'SELECT COALESCE(MAX(CAST(substr(reference, 10) AS INTEGER)), 0) AS n FROM form_submissions WHERE kind = ? AND reference LIKE ?'
  )
    .bind(kind, `${prefix}-${year}-%`)
    .first<{ n: number }>();
  const n = (row?.n || 0) + 1;
  return `${prefix}-${year}-${String(n).padStart(4, '0')}`;
}

/** Insert a form submission, retrying reference generation if concurrent writes hit UNIQUE(reference). */
export async function insertSubmission(
  env: Env,
  kind: 'contact' | 'application',
  payload: unknown,
  ipHash: string
): Promise<string> {
  const json = JSON.stringify(payload);
  for (let attempt = 0; attempt < 5; attempt++) {
    const reference = await nextReference(env, kind);
    try {
      await env.DB.prepare(
        'INSERT INTO form_submissions (kind, reference, payload, ip_hash) VALUES (?, ?, ?, ?)'
      )
        .bind(kind, reference, json, ipHash)
        .run();
      return reference;
    } catch (err) {
      if (attempt === 4 || !String(err).includes('UNIQUE')) throw err;
    }
  }
  throw new Error('Failed to allocate unique submission reference');
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60) || 'update';
}

export function randomId(bytes = 8): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
}
