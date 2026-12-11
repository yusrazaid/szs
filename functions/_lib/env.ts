/** Cloudflare bindings + secrets (see .env.example / wrangler.toml). */
export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;

  SITE_URL: string;
  SCHOOL_NAME: string;
  CONTACT_FORWARD_EMAIL: string;
  CONTACT_PHONE: string;
  EMAIL_FROM: string;

  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_VERIFY_TOKEN?: string;
  WHATSAPP_API_VERSION?: string;
  ALLOWED_ADMINS?: string;          // comma-separated E.164 (secret)
  ALLOWED_ADMIN_EMAILS?: string;    // comma-separated (secret)

  LLM_FORMATTING_ENABLED?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;

  AUTH_SECRET?: string;
  RESEND_API_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;

  GOOGLE_CALENDAR_ICS_URL?: string;
  CALENDAR_CACHE_TTL_SECONDS?: string;
}

/**
 * Digits-only normalisation. Meta webhooks send `from` WITHOUT the leading '+'
 * (e.g. "353861234567") while admins configure E.164 WITH '+' — every
 * comparison must normalise both sides or the allowlist silently rejects
 * everyone (review blocker, 2026-12-12).
 */
export function normalizePhone(p: string): string {
  return p.replace(/\D/g, '');
}

export function adminPhones(env: Env): string[] {
  return (env.ALLOWED_ADMINS || '')
    .split(',')
    .map(normalizePhone)
    .filter(Boolean);
}

export function adminEmails(env: Env): string[] {
  return (env.ALLOWED_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedPhone(env: Env, phone: string): boolean {
  const normalized = normalizePhone(phone);
  return normalized.length >= 8 && adminPhones(env).includes(normalized);
}

export function isAllowedEmail(env: Env, email: string): boolean {
  return adminEmails(env).includes(email.trim().toLowerCase());
}
