/**
 * ICS (RFC 5545) parsing + generation — zero dependencies.
 * Parse: school office's public Google Calendar feed (Channel C).
 * Generate: full-year + per-event "Add to calendar" exports.
 */

export interface IcsEvent {
  id: string;
  title: string;
  start: string; // yyyy-mm-dd
  end: string;   // yyyy-mm-dd (inclusive)
  time?: string;
  description?: string;
  location?: string;
}

/** Unfold RFC5545 continuation lines, then split into property lines. */
function unfold(text: string): string[] {
  const raw = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const lines: string[] = [];
  for (const line of raw) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && lines.length) {
      lines[lines.length - 1] += line.slice(1);
    } else {
      lines.push(line);
    }
  }
  return lines;
}

function propValue(line: string): { params: Record<string, string>; value: string } {
  const colon = line.indexOf(':');
  if (colon < 0) return { params: {}, value: '' };
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const params: Record<string, string> = {};
  head.split(';').slice(1).forEach((p) => {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1);
  });
  return { params, value };
}

function toDate(value: string, params: Record<string, string>): { date: string; time?: string } | null {
  const v = value.trim();
  // DATE form: 20260831
  if (/^\d{8}$/.test(v)) {
    return { date: `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` };
  }
  // DATETIME form: 20260831T090000(Z)
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (m) {
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    if (params.TZID || m[7] !== 'Z') {
      return { date, time: `${m[4]}:${m[5]}` };
    }
    return { date, time: `${m[4]}:${m[5]} UTC` };
  }
  return null;
}

function minusOneDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** djb2 content hash for UID-less events (stable identity). */
function hashId(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function unescapeText(v: string): string {
  return v.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

/** Parse VEVENTs from an ICS feed. DTEND is exclusive per RFC → convert to inclusive. */
export function parseIcs(text: string): IcsEvent[] {
  const events: IcsEvent[] = [];
  let current: Partial<IcsEvent> & { dtend?: string } | null = null;
  for (const line of unfold(text)) {
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      current = {};
    } else if (upper === 'END:VEVENT') {
      if (current?.title && current.start) {
        const end = current.dtend
          ? minusOneDay(current.dtend) >= current.start
            ? minusOneDay(current.dtend)
            : current.start
          : current.start;
        events.push({
          // Content-hash fallback (stable across feed reordering — a
          // position-based id would rename rows and duplicate events).
          id: current.id || `gcal-${current.start}-${hashId(current.title)}`,
          title: current.title,
          start: current.start,
          end,
          time: current.time,
          description: current.description,
          location: current.location,
        });
      }
      current = null;
    } else if (current) {
      const name = upper.split(':')[0].split(';')[0];
      const { params, value } = propValue(line);
      if (name === 'UID') current.id = value.trim();
      else if (name === 'SUMMARY') current.title = unescapeText(value).trim();
      else if (name === 'DESCRIPTION') current.description = unescapeText(value).trim();
      else if (name === 'LOCATION') current.location = unescapeText(value).trim();
      else if (name === 'DTSTART') {
        const d = toDate(value, params);
        if (d) { current.start = d.date; current.time = d.time; }
      } else if (name === 'DTEND') {
        const d = toDate(value, params);
        if (d) current.dtend = d.date;
      }
    }
  }
  return events;
}

function escapeText(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function plusOneDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function compact(iso: string): string {
  return iso.replace(/-/g, '');
}

function foldLine(line: string): string {
  // RFC5545 §3.1: lines MUST NOT exceed 75 OCTETS (not characters); fold with
  // CRLF + space, never splitting a multi-byte code point.
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of line) {
    const size = enc.encode(ch).length;
    if (currentBytes + size > 75) {
      parts.push(current);
      current = ' ' + ch; // continuation line: leading space counts toward 75
      currentBytes = 1 + size;
    } else {
      current += ch;
      currentBytes += size;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n');
}

export interface ExportEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  time?: string;
  description?: string;
}

/** Generate a VCALENDAR. DTSTAMP injected for determinism/testability. */
export function generateIcs(events: ExportEvent[], calName: string, dtstamp = new Date()): string {
  const stamp = dtstamp.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SZS//School Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(calName)}`,
  ];
  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeText(ev.id)}@szainabschool.com`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${compact(ev.start)}`);
    lines.push(`DTEND;VALUE=DATE:${compact(plusOneDay(ev.end))}`);
    lines.push(`SUMMARY:${escapeText(ev.title)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeText(ev.description)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
