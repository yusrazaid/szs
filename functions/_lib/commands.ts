/**
 * WhatsApp command parsing — deterministic prefix commands + natural-language
 * expiry extraction ("until Friday 5pm"). Optional LLM intent classification
 * happens upstream (llm.ts) when no prefix matches.
 */

export type CommandKind =
  | 'alert' | 'clear-alert' | 'news' | 'policy' | 'admissions'
  | 'status' | 'undo' | 'publish' | 'edit' | 'cancel' | 'verify-policy' | 'unknown';

export interface ParsedCommand {
  kind: CommandKind;
  body?: string;            // alert message / news text / policy name / edit text
  severity?: 'info' | 'reminder' | 'urgent';
  expiresAt?: string | null; // ISO UTC for alerts
  admissionsStatus?: 'open' | 'waitlist' | 'closed';
  academicYear?: string;
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6,
};

function parseClock(token: string): { h: number; m: number } | null {
  const m = token.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ap = m[3];
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (!ap && h < 8) h += 12; // "until Friday 5" → 17:00 (school context)
  return { h, m: min };
}

/**
 * Extract an expiry clause from alert text. Supports:
 *  "until Friday 5pm", "until 5pm Friday", "until tomorrow", "until 17:00",
 *  "until 2026-12-15", "for 2 hours", "until Mon 9am".
 * Returns cleaned body + ISO expiry (UTC; input times treated as Europe/Dublin
 * local wall time — approximated with fixed offset handling below).
 */
export function parseExpiry(
  text: string,
  now = new Date()
): { body: string; expiresAt: string | null } {
  const patterns: RegExp[] = [
    /\buntil\s+(\d{4}-\d{2}-\d{2})(?:\s+(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?))?/i,
    /\buntil\s+(tomorrow|today)(?:\s+(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?))?/i,
    /\buntil\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\b(?:\s+(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?))?/i,
    /\buntil\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)(?:\s+(today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat))?\b/i,
    /\bfor\s+(\d+)\s*(hours?|hrs?|days?)\b/i,
  ];
  for (const pat of patterns) {
    const m = text.match(pat);
    if (!m) continue;
    const body = (text.slice(0, m.index) + text.slice((m.index || 0) + m[0].length))
      .replace(/\s{2,}/g, ' ')
      .trim()
      .replace(/[,.\s]+$/, '');
    let exp: Date | null = null;

    if (/^\d+$/.test(m[1]) && m[2] && /^(hours?|hrs?|days?)$/i.test(m[2])) {
      // "for 2 hours" / "for 3 days" — relative duration from now
      const n = Number(m[1]);
      exp = new Date(now.getTime() + n * (/day/i.test(m[2]) ? 86400000 : 3600000));
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(m[1])) {
      const clock = m[2] ? parseClock(m[2]) : { h: 23, m: 59 };
      if (clock) exp = localDublinToUtc(m[1], clock.h, clock.m, now);
    } else if (/^(tomorrow|today)$/i.test(m[1])) {
      const d = new Date(now);
      if (/tomorrow/i.test(m[1])) d.setUTCDate(d.getUTCDate() + 1);
      const clock = m[2] ? parseClock(m[2]) : { h: 23, m: 59 };
      if (clock) exp = localDublinToUtc(d.toISOString().slice(0, 10), clock.h, clock.m, now);
    } else if (WEEKDAYS[m[1].toLowerCase()] !== undefined && !/^\d/.test(m[1])) {
      const target = WEEKDAYS[m[1].toLowerCase()];
      const d = new Date(now);
      const delta = (target - d.getUTCDay() + 7) % 7 || 7; // next occurrence (today→next week)
      d.setUTCDate(d.getUTCDate() + delta);
      const clock = m[2] ? parseClock(m[2]) : { h: 17, m: 0 };
      if (clock) exp = localDublinToUtc(d.toISOString().slice(0, 10), clock.h, clock.m, now);
    } else if (/^\d/.test(m[1]) && parseClock(m[1])) {
      // "until 5pm [today|tomorrow|Friday]" — time on the named day, else today
      const clock = parseClock(m[1])!;
      const d = new Date(now);
      if (m[2]) {
        if (/^tomorrow$/i.test(m[2])) {
          d.setUTCDate(d.getUTCDate() + 1);
        } else if (!/^today$/i.test(m[2]) && WEEKDAYS[m[2].toLowerCase()] !== undefined) {
          const target = WEEKDAYS[m[2].toLowerCase()];
          const delta = (target - d.getUTCDay() + 7) % 7 || 7;
          d.setUTCDate(d.getUTCDate() + delta);
        }
      }
      exp = localDublinToUtc(d.toISOString().slice(0, 10), clock.h, clock.m, now);
      if (exp.getTime() <= now.getTime() && !m[2]) exp.setUTCDate(exp.getUTCDate() + 1);
    }
    if (exp && !isNaN(exp.getTime())) return { body, expiresAt: exp.toISOString() };
  }
  return { body: text.trim(), expiresAt: null };
}

/**
 * Europe/Dublin wall time → UTC. Ireland is UTC+0 (GMT, Oct–Mar) / UTC+1 (IST,
 * Mar–Oct). Approximate Irish Summer Time with the EU rule: last Sunday of
 * March 01:00 UTC → last Sunday of October 01:00 UTC.
 */
export function localDublinToUtc(dateIso: string, h: number, m: number, now = new Date()): Date {
  const probe = new Date(`${dateIso}T12:00:00Z`);
  const year = probe.getUTCFullYear();
  const lastSunday = (month: number) => {
    const d = new Date(Date.UTC(year, month + 1, 0)); // last day of month
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d;
  };
  const istStart = lastSunday(2); // March
  const istEnd = lastSunday(9);   // October
  const ist = probe >= istStart && probe < istEnd;
  return new Date(`${dateIso}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00${ist ? '+01:00' : '+00:00'}`);
}

const URGENT_WORDS = /\b(clos(?:ed|ure)|urgent|emergency|snow|ice|storm|danger|evacuat\w*|cancel(?:led|lation)?)\b/i;
const REMINDER_WORDS = /\b(reminder|remember|don'?t forget|due|bring|deadline|tomorrow)\b/i;

export function parseCommand(raw: string, now = new Date()): ParsedCommand {
  const text = raw.trim();
  const lower = text.toLowerCase();

  if (/^clear\s+alert\s*$/.test(lower)) return { kind: 'clear-alert' };
  if (/^verify\s+policy\s*$/.test(lower)) return { kind: 'verify-policy' };
  if (/^status\s*$/.test(lower)) return { kind: 'status' };
  if (/^undo\s*$/.test(lower)) return { kind: 'undo' };
  if (/^publish\s*$/.test(lower)) return { kind: 'publish' };
  if (/^cancel\s*$/.test(lower)) return { kind: 'cancel' };

  let m = text.match(/^edit\s*:\s*([\s\S]+)$/i);
  if (m) return { kind: 'edit', body: m[1].trim() };

  m = text.match(/^alert\s*:\s*([\s\S]+)$/i);
  if (m) {
    const { body, expiresAt } = parseExpiry(m[1].trim(), now);
    const severity = URGENT_WORDS.test(body) ? 'urgent' : REMINDER_WORDS.test(body) ? 'reminder' : 'info';
    return { kind: 'alert', body, severity, expiresAt };
  }

  m = text.match(/^news\s*:\s*([\s\S]+)$/i);
  if (m) return { kind: 'news', body: m[1].trim() };

  m = text.match(/^policy\s*:\s*([\s\S]+)$/i);
  if (m) return { kind: 'policy', body: m[1].trim() };

  m = text.match(/^admissions\s*:\s*(open|waitlist|closed)(?:\s+(\d{4}\s*\/\s*\d{4}))?\s*$/i);
  if (m) {
    return {
      kind: 'admissions',
      admissionsStatus: m[1].toLowerCase() as 'open' | 'waitlist' | 'closed',
      academicYear: m[2] ? m[2].replace(/\s/g, '') : undefined,
    };
  }

  return { kind: 'unknown', body: text };
}

export const HELP_TEXT = `Salaam! I can update the school website. Commands:
• ALERT: <message> [until Friday 5pm] — homepage notice
• CLEAR ALERT — remove the notice
• NEWS: <text> (+ photos) — draft a news post
• POLICY: <name> (+ PDF) — update a policy
• VERIFY POLICY — confirm the PDF is scrubbed + Board-approved
• ADMISSIONS: OPEN 2026/2027 | WAITLIST | CLOSED
• STATUS — current alert, admissions, last posts
• UNDO — revert the last published item
Drafts always need your PUBLISH reply before going live.`;

export const CONFIRM_PROMPT =
  'Reply PUBLISH to make this live, EDIT: <changes> to revise, or CANCEL to discard.';

export const PHOTO_CONSENT_REMINDER =
  '⚠️ Confirm parental photo consent is on file before replying PUBLISH.';
