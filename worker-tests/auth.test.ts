import { describe, it, expect } from 'vitest';
import { signToken, verifyToken, requireAdmin, csrfOk, sessionCookie } from '../functions/_lib/auth';
import type { Env } from '../functions/_lib/env';

const env = {
  AUTH_SECRET: 'test-secret-32-bytes-long-abcdefgh',
  ALLOWED_ADMIN_EMAILS: 'principal@szainabschool.com',
} as unknown as Env;

describe('token signing', () => {
  it('round-trips a valid token', async () => {
    const t = await signToken(env, { email: 'principal@szainabschool.com', purpose: 'session' }, 3600);
    const p = await verifyToken<{ email: string }>(env, t);
    expect(p?.email).toBe('principal@szainabschool.com');
  });

  it('rejects expired tokens', async () => {
    const t = await signToken(env, { email: 'x@y.z' }, -10);
    expect(await verifyToken(env, t)).toBeNull();
  });

  it('rejects tampered payloads and signatures', async () => {
    const t = await signToken(env, { email: 'principal@szainabschool.com' }, 3600);
    const [body, sig] = t.split('.');
    const forgedBody = Buffer.from(JSON.stringify({ email: 'attacker@evil.com', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
    expect(await verifyToken(env, `${forgedBody}.${sig}`)).toBeNull();
    expect(await verifyToken(env, `${body}.${sig.slice(0, -2)}xx`)).toBeNull();
    expect(await verifyToken(env, 'garbage')).toBeNull();
    expect(await verifyToken(env, '')).toBeNull();
  });

  it('fails closed without AUTH_SECRET', async () => {
    const t = await signToken(env, { email: 'a@b.c' }, 3600);
    expect(await verifyToken({} as Env, t)).toBeNull();
  });
});

describe('requireAdmin', () => {
  it('rejects a spoofed Cf-Access-Authenticated-User-Email header (no session)', async () => {
    const req = new Request('https://szainabschool.com/admin/api/alert', {
      headers: { 'Cf-Access-Authenticated-User-Email': 'principal@szainabschool.com' },
    });
    expect(await requireAdmin(req, env)).toBeNull();
  });

  it('accepts a valid session cookie for an allowlisted email', async () => {
    const t = await signToken(env, { email: 'principal@szainabschool.com', purpose: 'session' }, 3600);
    const req = new Request('https://szainabschool.com/admin/api/alert', {
      headers: { Cookie: `szs_admin=${t}` },
    });
    const admin = await requireAdmin(req, env);
    expect(admin?.email).toBe('principal@szainabschool.com');
  });

  it('rejects a magic-link token used as a session (purpose binding)', async () => {
    const t = await signToken(env, { email: 'principal@szainabschool.com', purpose: 'magic' }, 3600);
    const req = new Request('https://x/', { headers: { Cookie: `szs_admin=${t}` } });
    expect(await requireAdmin(req, env)).toBeNull();
  });

  it('rejects a purpose-less token as a session', async () => {
    const t = await signToken(env, { email: 'principal@szainabschool.com' }, 3600);
    const req = new Request('https://x/', { headers: { Cookie: `szs_admin=${t}` } });
    expect(await requireAdmin(req, env)).toBeNull();
  });

  it('rejects a valid token for a non-allowlisted email', async () => {
    const t = await signToken(env, { email: 'stranger@evil.com', purpose: 'session' }, 3600);
    const req = new Request('https://x/', { headers: { Cookie: `szs_admin=${t}` } });
    expect(await requireAdmin(req, env)).toBeNull();
  });

  it('rejects requests with no cookie', async () => {
    expect(await requireAdmin(new Request('https://x/'), env)).toBeNull();
  });
});

describe('csrf + cookie flags', () => {
  it('requires the custom client header', () => {
    expect(csrfOk(new Request('https://x/', { headers: { 'X-SZS-Client': 'szs-admin' } }))).toBe(true);
    expect(csrfOk(new Request('https://x/'))).toBe(false);
    expect(csrfOk(new Request('https://x/', { headers: { 'X-SZS-Client': 'other' } }))).toBe(false);
  });

  it('session cookie is HttpOnly/Secure/SameSite=Strict', () => {
    const c = sessionCookie('token');
    expect(c).toContain('HttpOnly');
    expect(c).toContain('Secure');
    expect(c).toContain('SameSite=Strict');
  });
});
