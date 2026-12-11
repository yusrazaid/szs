/**
 * Admin portal auth — two modes:
 * 1. Cloudflare Access (Zero Trust) in front of /admin: trust the
 *    Cf-Access-Authenticated-User-Email header when it matches ALLOWED_ADMIN_EMAILS.
 * 2. Passwordless email magic link fallback: signed token → session cookie.
 * Tokens/cookies are HMAC-SHA256 signed with AUTH_SECRET. Mutations require
 * the X-SZS-Client header (CSRF defence alongside SameSite=Strict cookies).
 */
import type { Env } from './env';
import { isAllowedEmail } from './env';
import { safeEqual } from './http';

const COOKIE = 'szs_admin';
const SESSION_TTL = 12 * 3600; // 12h
const LINK_TTL = 15 * 60;      // 15min

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(s: string): Uint8Array {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(pad + '='.repeat((4 - (pad.length % 4)) % 4));
  return new Uint8Array([...bin].map((c) => c.charCodeAt(0)));
}

async function hmac(env: Env, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.AUTH_SECRET || ''),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return b64url(new Uint8Array(sig));
}

export async function signToken(env: Env, payload: Record<string, unknown>, ttl: number): Promise<string> {
  const body = b64url(new TextEncoder().encode(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttl })));
  return `${body}.${await hmac(env, body)}`;
}

export async function verifyToken<T = Record<string, unknown>>(env: Env, token: string): Promise<T | null> {
  if (!env.AUTH_SECRET || !token) return null;
  const dot = token.lastIndexOf('.');
  if (dot < 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = await hmac(env, body);
  if (!safeEqual(sig, expected)) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(unb64url(body)));
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload as T;
  } catch {
    return null;
  }
}

export function sessionCookie(token: string, maxAge = SESSION_TTL): string {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('Cookie') || '';
  const out: Record<string, string> = {};
  header.split(';').forEach((part) => {
    const eq = part.indexOf('=');
    if (eq > 0) out[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  });
  return out;
}

export interface AdminIdentity {
  email: string;
  via: 'access' | 'session';
}

/**
 * Resolve the admin identity, or null.
 * SECURITY: only the HMAC-signed session cookie is trusted. The
 * Cf-Access-Authenticated-User-Email header is deliberately NOT trusted —
 * it is spoofable wherever Access is not enforced (e.g. local dev, preview
 * URLs, or a misconfigured zone). Cloudflare Access may still gate /admin at
 * the edge as defence-in-depth; app-level auth is always the magic-link
 * session.
 */
export async function requireAdmin(request: Request, env: Env): Promise<AdminIdentity | null> {
  const token = parseCookies(request)[COOKIE];
  if (!token) return null;
  const payload = await verifyToken<{ email: string; purpose?: string }>(env, token);
  // Purpose-bound: magic-link tokens (purpose:'magic', travel in URLs) must
  // never double as session cookies.
  if (payload?.purpose === 'session' && payload.email && isAllowedEmail(env, payload.email)) {
    return { email: payload.email.toLowerCase(), via: 'session' };
  }
  return null;
}

/** CSRF defence for mutations: custom header must be present (cannot be set cross-origin without CORS preflight). */
export function csrfOk(request: Request): boolean {
  return request.headers.get('X-SZS-Client') === 'szs-admin';
}

export async function makeMagicLink(env: Env, email: string, jti: string): Promise<string> {
  const token = await signToken(env, { email: email.toLowerCase(), purpose: 'magic', jti }, LINK_TTL);
  return `${env.SITE_URL}/admin/verify/?token=${encodeURIComponent(token)}`;
}

export { SESSION_TTL };
