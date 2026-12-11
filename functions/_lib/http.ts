/** Small HTTP helpers for Pages Functions. */

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

export function error(message: string, status = 400, extra: Record<string, unknown> = {}): Response {
  return json({ error: message, ...extra }, status);
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const ct = request.headers.get('Content-Type') || '';
    if (!ct.includes('application/json')) return null;
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

/** Constant-time-ish compare for CSRF tokens etc. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function clientIpHash(request: Request, secret: string): Promise<string> {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  return crypto.subtle
    .digest('SHA-256', new TextEncoder().encode(`${secret}:${ip}`))
    .then((buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24));
}
