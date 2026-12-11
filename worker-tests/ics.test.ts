import { describe, it, expect } from 'vitest';
import { parseIcs, generateIcs } from '../functions/_lib/ics';

const GOOGLE_FEED = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
  'X-WR-CALNAME:School Calendar',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20270301',
  'DTEND;VALUE=DATE:20270311',
  'SUMMARY:Ramadan & Eid break\\, school closed',
  'DESCRIPTION:Line one\\nLine two',
  'UID:abc123@google.com',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20261214T180000Z',
  'DTEND:20261214T200000Z',
  'SUMMARY:Parent meeting',
  'UID:def456@google.com',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20270617',
  'DTEND;VALUE=DATE:20270618',
  'SUMMARY:A very long summary line that has been folded by the calendar server',
  '  onto a continuation line per RFC 5545',
  'UID:ghi789@google.com',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('parseIcs', () => {
  const events = parseIcs(GOOGLE_FEED);

  it('parses all VEVENTs', () => {
    expect(events).toHaveLength(3);
  });

  it('converts exclusive DTEND to inclusive end date', () => {
    expect(events[0].start).toBe('2027-03-01');
    expect(events[0].end).toBe('2027-03-10');
  });

  it('unescapes text and keeps UIDs', () => {
    expect(events[0].title).toBe('Ramadan & Eid break, school closed');
    expect(events[0].description).toBe('Line one\nLine two');
    expect(events[0].id).toBe('abc123@google.com');
  });

  it('handles timed events', () => {
    expect(events[1].start).toBe('2026-12-14');
    expect(events[1].end).toBe('2026-12-14');
    expect(events[1].time).toBe('18:00 UTC');
  });

  it('unfolds continuation lines', () => {
    expect(events[2].title).toBe(
      'A very long summary line that has been folded by the calendar server onto a continuation line per RFC 5545'
    );
  });

  it('survives garbage input', () => {
    expect(parseIcs('')).toEqual([]);
    expect(parseIcs('not a calendar')).toEqual([]);
    expect(parseIcs('BEGIN:VEVENT\nEND:VEVENT')).toEqual([]);
  });
});

describe('generateIcs', () => {
  const stamp = new Date('2026-12-11T12:00:00Z');

  it('round-trips through parseIcs (dates + escaped title)', () => {
    const ics = generateIcs(
      [{ id: 'winter-break', title: 'Winter break, school closed', start: '2026-12-23', end: '2027-01-05' }],
      'Test Calendar',
      stamp
    );
    const parsed = parseIcs(ics);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].start).toBe('2026-12-23');
    expect(parsed[0].end).toBe('2027-01-05');
    expect(parsed[0].title).toBe('Winter break, school closed');
    expect(ics).toContain('DTSTAMP:20261211T120000Z');
    expect(ics).toContain('UID:winter-break@szainabschool.com');
  });

  it('single-day event has DTEND = next day', () => {
    const ics = generateIcs([{ id: 'x', title: 'Graduation', start: '2027-06-17', end: '2027-06-17' }], 'Cal', stamp);
    expect(ics).toContain('DTSTART;VALUE=DATE:20270617');
    expect(ics).toContain('DTEND;VALUE=DATE:20270618');
  });

  it('folds long lines to <= 75 octets', () => {
    const ics = generateIcs(
      [{ id: 'y', title: 'A'.repeat(200), start: '2027-01-01', end: '2027-01-01' }],
      'Cal',
      stamp
    );
    const enc = new TextEncoder();
    for (const line of ics.split('\r\n')) {
      expect(enc.encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(parseIcs(ics)[0].title).toBe('A'.repeat(200));
  });

  it('folds by OCTETS for multi-byte text (review regression)', () => {
    const title = 'Éid al-Fitr — celebration 🎉 '.repeat(8); // 2-4 byte code points
    const ics = generateIcs([{ id: 'mb', title, start: '2027-03-11', end: '2027-03-11' }], 'Cal', stamp);
    const enc = new TextEncoder();
    for (const line of ics.split('\r\n')) {
      expect(enc.encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(parseIcs(ics)[0].title).toBe(title.trim()); // parser trims SUMMARY edges
  });
});

describe('UID-less fallback ids', () => {
  it('are content-stable across feed reordering (no duplicate rows on sync)', () => {
    const evA = 'BEGIN:VEVENT\nDTSTART;VALUE=DATE:20270501\nDTEND;VALUE=DATE:20270502\nSUMMARY:Sports day\nEND:VEVENT';
    const evB = 'BEGIN:VEVENT\nDTSTART;VALUE=DATE:20270601\nDTEND;VALUE=DATE:20270602\nSUMMARY:Art show\nEND:VEVENT';
    const feed1 = `BEGIN:VCALENDAR\n${evA}\n${evB}\nEND:VCALENDAR`;
    const feed2 = `BEGIN:VCALENDAR\n${evB}\n${evA}\nEND:VCALENDAR`;
    const ids1 = parseIcs(feed1).map((e) => e.id).sort();
    const ids2 = parseIcs(feed2).map((e) => e.id).sort();
    expect(ids1).toEqual(ids2);
  });
});
