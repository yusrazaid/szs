import { describe, it, expect } from 'vitest';
import { isAllowedPhone, isAllowedEmail, adminPhones } from '../functions/_lib/env';
import { slugify } from '../functions/_lib/db';
import type { Env } from '../functions/_lib/env';

const env = {
  ALLOWED_ADMINS: '+353861234567, +353877654321',
  ALLOWED_ADMIN_EMAILS: 'Principal@SZainabSchool.com, trustee@example.org',
} as unknown as Env;

describe('allowlist', () => {
  it('normalises phone formatting before matching', () => {
    expect(isAllowedPhone(env, '+353861234567')).toBe(true);
    expect(isAllowedPhone(env, '+353 86 123 4567')).toBe(true);
    expect(isAllowedPhone(env, '+353-86-1234567')).toBe(true);
  });

  it('matches Meta webhook format (from WITHOUT leading +) — review blocker regression', () => {
    expect(isAllowedPhone(env, '353861234567')).toBe(true);
    expect(isAllowedPhone(env, '353877654321')).toBe(true);
  });

  it('rejects unlisted numbers', () => {
    expect(isAllowedPhone(env, '+353860000000')).toBe(false);
    expect(isAllowedPhone(env, '353860000000')).toBe(false);
    expect(isAllowedPhone(env, '')).toBe(false);
  });

  it('email matching is case-insensitive', () => {
    expect(isAllowedEmail(env, 'principal@szainabschool.com')).toBe(true);
    expect(isAllowedEmail(env, 'TRUSTEE@example.org')).toBe(true);
    expect(isAllowedEmail(env, 'stranger@gmail.com')).toBe(false);
  });

  it('empty config → nobody allowed (fail closed)', () => {
    const empty = {} as Env;
    expect(isAllowedPhone(empty, '+353861234567')).toBe(false);
    expect(isAllowedEmail(empty, 'principal@szainabschool.com')).toBe(false);
    expect(adminPhones(empty)).toEqual([]);
  });
});

describe('slugify', () => {
  it('produces URL-safe slugs', () => {
    expect(slugify('Anti-Bullying Policy')).toBe('anti-bullying-policy');
    expect(slugify('Administration of Medicines')).toBe('administration-of-medicines');
    expect(slugify('  Spaces   &  symbols!  ')).toBe('spaces-symbols');
  });
  it('falls back for empty input', () => {
    expect(slugify('!!!')).toBe('update');
    expect(slugify('')).toBe('update');
  });
});
