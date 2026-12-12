/**
 * Optional LLM formatting step — pluggable via env (LLM_FORMATTING_ENABLED).
 * Default provider: Gemini Flash. Fixes spelling/typos, generates a clean
 * headline, classifies intent. NEVER invents facts; on any failure the raw
 * admin text is used unchanged (human-in-the-loop remains the safety net).
 */
import type { Env } from './env';

export interface FormattedDraft {
  headline: string;
  body: string;
  category: 'news' | 'event' | 'announcement';
}

const SYSTEM_PROMPT = `You are the copy editor for an Irish primary school website (Shaheeda Zainab Muslim Independent Primary School, Dublin 15).
Clean the administrator's message for publication:
- Fix spelling, grammar and typos. Keep Irish English spelling.
- Generate a short, warm, factual headline (max 80 chars).
- Classify: "news" (general update), "event" (happening/visit/celebration), "announcement" (notice/reminder).
- PRESERVE all facts, dates, names and meaning exactly. NEVER add facts, dates, claims or embellishments.
- If the text mentions closures/emergencies, keep the urgency wording.
- Respond ONLY with JSON: {"headline": "...", "body": "...", "category": "news|event|announcement"}`;

export async function formatDraft(env: Env, raw: string): Promise<FormattedDraft | null> {
  if (env.LLM_FORMATTING_ENABLED !== 'true' || !env.GEMINI_API_KEY) return null;
  const model = env.GEMINI_MODEL || 'gemini-2.0-flash';
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: raw.slice(0, 4000) }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text);
    if (typeof parsed.headline !== 'string' || typeof parsed.body !== 'string') return null;
    const category = ['news', 'event', 'announcement'].includes(parsed.category) ? parsed.category : 'news';
    return { headline: parsed.headline.slice(0, 120), body: parsed.body.slice(0, 4000), category };
  } catch {
    return null; // graceful fallback to raw text
  }
}

/** Optional intent classification for prefix-less natural messages. */
export async function classifyIntent(
  env: Env,
  raw: string
): Promise<{ kind: 'alert' | 'news' | 'unknown'; text: string } | null> {
  if (env.LLM_FORMATTING_ENABLED !== 'true' || !env.GEMINI_API_KEY) return null;
  const model = env.GEMINI_MODEL || 'gemini-2.0-flash';
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'Classify the school admin message. Respond ONLY JSON: {"kind":"alert|news|unknown","text":"cleaned message"}. "alert" = urgent notice/closure/reminder for the homepage banner. "news" = a post for the news feed. "unknown" = question/chat/anything else. Preserve facts exactly.',
              },
            ],
          },
          contents: [{ role: 'user', parts: [{ text: raw.slice(0, 2000) }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 },
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    const parsed = JSON.parse(data?.candidates?.[0]?.content?.parts?.[0]?.text || 'null');
    if (!parsed || !['alert', 'news', 'unknown'].includes(parsed.kind)) return null;
    return { kind: parsed.kind, text: String(parsed.text || raw) };
  } catch {
    return null;
  }
}
