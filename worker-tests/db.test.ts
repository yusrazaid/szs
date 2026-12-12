import { describe, it, expect } from 'vitest';
import { nextReference, insertSubmission } from '../functions/_lib/db';
import type { Env } from '../functions/_lib/env';

function makeMockEnv(options: { initialRefs?: string[]; failUniqueOnce?: boolean } = {}): {
  env: Env;
  rows: Array<{ kind: string; reference: string; payload: string; ip_hash: string }>;
} {
  const rows = (options.initialRefs || []).map((reference) => ({
    kind: reference.startsWith('APP-') ? 'application' : 'contact',
    reference,
    payload: '{}',
    ip_hash: 'abc',
  }));
  let failOnce = options.failUniqueOnce ?? false;

  const DB = {
    prepare(sql: string) {
      let args: unknown[] = [];
      return {
        bind(...b: unknown[]) {
          args = b;
          return this;
        },
        async first<T>() {
          if (sql.includes('MAX(CAST(substr(reference, 10) AS INTEGER))')) {
            const [kind, likePrefix] = args as [string, string];
            const prefix = likePrefix.replace(/%$/, '');
            let max = 0;
            for (const r of rows) {
              if (r.kind === kind && r.reference.startsWith(prefix)) {
                const n = Number(r.reference.slice(9));
                if (n > max) max = n;
              }
            }
            return { n: max } as unknown as T;
          }
          return null as unknown as T;
        },
        async run() {
          if (sql.startsWith('INSERT INTO form_submissions')) {
            const [kind, reference, payload, ip_hash] = args as [string, string, string, string];
            if (failOnce) {
              failOnce = false;
              throw new Error('UNIQUE constraint failed: form_submissions.reference');
            }
            if (rows.some((r) => r.reference === reference)) {
              throw new Error('UNIQUE constraint failed: form_submissions.reference');
            }
            rows.push({ kind, reference, payload, ip_hash });
          }
          return { success: true, meta: { last_row_id: rows.length } };
        },
      };
    },
  } as unknown as D1Database;

  return { env: { DB } as unknown as Env, rows };
}

describe('submission reference numbering', () => {
  const year = new Date().getFullYear();

  it('keeps sequence monotonic even after an earlier submission is deleted under GDPR', async () => {
    // Only #1 and #3 remain (e.g. #2 was deleted) -> next MUST be #4, never #3
    const { env } = makeMockEnv({
      initialRefs: [`SZS-${year}-0001`, `SZS-${year}-0003`],
    });
    expect(await nextReference(env, 'contact')).toBe(`SZS-${year}-0004`);
  });

  it('retries cleanly on concurrent UNIQUE constraint collision', async () => {
    const { env, rows } = makeMockEnv({
      initialRefs: [`APP-${year}-0001`],
      failUniqueOnce: true,
    });
    // First attempt computes APP-YEAR-0002 and throws simulated UNIQUE race; retry allocates safely.
    const ref = await insertSubmission(env, 'application', { ok: true }, 'hash1');
    expect(ref).toBe(`APP-${year}-0002`);
    expect(rows.some((r) => r.reference === ref)).toBe(true);
  });
});
