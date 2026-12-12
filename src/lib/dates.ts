/** Date formatting helpers (en-IE) shared by calendar/news components. */

export interface SchoolEvent {
  id: string;
  term?: number;
  title: string;
  start: string; // ISO yyyy-mm-dd
  end: string;
  type: string;
  time?: string;
  verify?: boolean;
  verifyNote?: string;
  source?: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parts(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return { d, day: d.getDate(), month: d.getMonth(), year: d.getFullYear(), weekday: d.getDay() };
}

/** "Mon 31 Aug 2026" */
export function formatDate(iso: string): string {
  const p = parts(iso);
  return `${DAYS[p.weekday]} ${p.day} ${MONTHS[p.month]} ${p.year}`;
}

/** "26–30 Oct 2026" (same month) or "23 Dec 2026 – 5 Jan 2027" */
export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatDate(start);
  const s = parts(start);
  const e = parts(end);
  if (s.month === e.month && s.year === e.year) {
    return `${s.day}–${e.day} ${MONTHS[s.month]} ${s.year}`;
  }
  if (s.year === e.year) {
    return `${s.day} ${MONTHS[s.month]} – ${e.day} ${MONTHS[e.month]} ${s.year}`;
  }
  return `${formatDate(start)} – ${formatDate(end)}`;
}

/** Current yyyy-mm-dd in Europe/Dublin (never UTC, so late-evening IST doesn't jump a day). */
export function dublinTodayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Events whose end date is today or later (Europe/Dublin), soonest first. */
export function upcoming(events: SchoolEvent[], today = new Date()): SchoolEvent[] {
  const t = dublinTodayIso(today);
  return events
    .filter((e) => e.end >= t)
    .sort((a, b) => a.start.localeCompare(b.start));
}

export const eventTypeLabels: Record<string, string> = {
  term: 'Term date',
  break: 'Break',
  holiday: 'Holiday',
  exam: 'Exams',
  event: 'Event',
  meeting: 'Meeting',
};

/** Token-based badge classes per event type (AA-checked pairs). */
export const eventTypeClasses: Record<string, string> = {
  term: 'bg-emerald-900 text-white',
  break: 'bg-gold-100 text-reminder-700',
  holiday: 'bg-cream-200 text-ink-900',
  exam: 'bg-emerald-100 text-emerald-950',
  event: 'bg-gold-500 text-emerald-950',
  meeting: 'bg-emerald-50 text-emerald-900',
};
