import { describe, it, expect } from 'vitest';
import { parseCommand, parseExpiry, localDublinToUtc } from '../functions/_lib/commands';

// Fixed "now": Wednesday 9 Dec 2026, 10:00 UTC (winter → Ireland on GMT).
const NOW = new Date('2026-12-09T10:00:00Z');

describe('parseCommand prefixes', () => {
  it('parses ALERT with body', () => {
    const c = parseCommand('ALERT: Parent meeting moved to Monday', NOW);
    expect(c.kind).toBe('alert');
    expect(c.body).toBe('Parent meeting moved to Monday');
    expect(c.severity).toBe('info');
  });

  it('detects urgent severity for closures', () => {
    expect(parseCommand('ALERT: School closed tomorrow due to snow', NOW).severity).toBe('urgent');
    expect(parseCommand('alert: URGENT water leak', NOW).severity).toBe('urgent');
  });

  it('detects reminder severity', () => {
    expect(parseCommand('ALERT: Reminder — book fair tomorrow', NOW).severity).toBe('reminder');
  });

  it('parses CLEAR ALERT / STATUS / UNDO / PUBLISH / CANCEL case-insensitively', () => {
    expect(parseCommand('clear alert').kind).toBe('clear-alert');
    expect(parseCommand('STATUS').kind).toBe('status');
    expect(parseCommand('Undo').kind).toBe('undo');
    expect(parseCommand('publish').kind).toBe('publish');
    expect(parseCommand('CANCEL').kind).toBe('cancel');
  });

  it('parses EDIT with changes', () => {
    const c = parseCommand('EDIT: change Friday to Thursday');
    expect(c.kind).toBe('edit');
    expect(c.body).toBe('change Friday to Thursday');
  });

  it('parses NEWS and POLICY', () => {
    expect(parseCommand('NEWS: Great sports day!').body).toBe('Great sports day!');
    expect(parseCommand('POLICY: Anti-Bullying Policy').body).toBe('Anti-Bullying Policy');
  });

  it('parses ADMISSIONS with and without year', () => {
    const a = parseCommand('ADMISSIONS: OPEN 2026/2027');
    expect(a.kind).toBe('admissions');
    expect(a.admissionsStatus).toBe('open');
    expect(a.academicYear).toBe('2026/2027');
    expect(parseCommand('admissions: waitlist').admissionsStatus).toBe('waitlist');
    expect(parseCommand('ADMISSIONS: CLOSED').admissionsStatus).toBe('closed');
    expect(parseCommand('ADMISSIONS: MAYBE').kind).toBe('unknown');
  });

  it('returns unknown for natural language', () => {
    expect(parseCommand('hello how are you').kind).toBe('unknown');
  });
});

describe('parseExpiry', () => {
  it('"until Friday 5pm" from Wednesday → Friday 17:00 GMT', () => {
    const { body, expiresAt } = parseExpiry('School closed until Friday 5pm', NOW);
    expect(body).toBe('School closed');
    expect(expiresAt).toBe('2026-12-11T17:00:00.000Z');
  });

  it('"until 5pm Friday" (reversed order)', () => {
    const { expiresAt } = parseExpiry('Closure until 5pm Friday', NOW);
    expect(expiresAt).toBe('2026-12-11T17:00:00.000Z');
  });

  it('"for 2 hours"', () => {
    const { body, expiresAt } = parseExpiry('Water outage for 2 hours', NOW);
    expect(body).toBe('Water outage');
    expect(expiresAt).toBe('2026-12-09T12:00:00.000Z');
  });

  it('"until tomorrow" defaults to end of day', () => {
    const { expiresAt } = parseExpiry('Closed until tomorrow', NOW);
    expect(expiresAt).toBe('2026-12-10T23:59:00.000Z');
  });

  it('"until tomorrow 9am"', () => {
    const { expiresAt } = parseExpiry('Closed until tomorrow 9am', NOW);
    expect(expiresAt).toBe('2026-12-10T09:00:00.000Z');
  });

  it('explicit ISO date', () => {
    const { body, expiresAt } = parseExpiry('Works until 2026-12-15', NOW);
    expect(body).toBe('Works');
    expect(expiresAt).toBe('2026-12-15T23:59:00.000Z');
  });

  it('bare time today when still in future', () => {
    const { expiresAt } = parseExpiry('Notice until 5pm', NOW);
    expect(expiresAt).toBe('2026-12-09T17:00:00.000Z');
  });

  it('summer time (IST, UTC+1) handled', () => {
    const summer = new Date('2027-07-07T10:00:00Z'); // Wednesday
    const { expiresAt } = parseExpiry('Closed until Friday 5pm', summer);
    expect(expiresAt).toBe('2027-07-09T16:00:00.000Z'); // 17:00 IST = 16:00 UTC
  });

  it('no expiry clause → body unchanged, null expiry', () => {
    const { body, expiresAt } = parseExpiry('Book fair next week', NOW);
    expect(body).toBe('Book fair next week');
    expect(expiresAt).toBeNull();
  });

  it('"until 5pm tomorrow" anchors to TOMORROW (review regression)', () => {
    const { body, expiresAt } = parseExpiry('School closed until 5pm tomorrow', NOW);
    expect(body).toBe('School closed');
    expect(expiresAt).toBe('2026-12-10T17:00:00.000Z');
  });

  it('"until 9am tomorrow"', () => {
    const { expiresAt } = parseExpiry('Closure until 9am tomorrow', NOW);
    expect(expiresAt).toBe('2026-12-10T09:00:00.000Z');
  });

  it('"until 5pm today" stays today (no auto-roll with explicit day)', () => {
    const { expiresAt } = parseExpiry('Notice until 5pm today', NOW);
    expect(expiresAt).toBe('2026-12-09T17:00:00.000Z');
  });

  it('resolves tomorrow relative to Europe/Dublin calendar date near midnight IST', () => {
    // 2027-07-07T23:30:00Z is Thursday 2027-07-08 00:30 in Europe/Dublin (IST)
    const lateNightUtc = new Date('2027-07-07T23:30:00Z');
    const { expiresAt } = parseExpiry('Closed until tomorrow 9am', lateNightUtc);
    expect(expiresAt).toBe('2027-07-09T08:00:00.000Z');
  });
});

describe('verify-policy command', () => {
  it('parses VERIFY POLICY', () => {
    expect(parseCommand('VERIFY POLICY').kind).toBe('verify-policy');
    expect(parseCommand('verify policy').kind).toBe('verify-policy');
  });
});

describe('localDublinToUtc', () => {
  it('winter = GMT', () => {
    expect(localDublinToUtc('2026-12-11', 17, 0).toISOString()).toBe('2026-12-11T17:00:00.000Z');
  });
  it('summer = IST (+1)', () => {
    expect(localDublinToUtc('2027-07-09', 17, 0).toISOString()).toBe('2027-07-09T16:00:00.000Z');
  });
  it('handles March spring-forward DST boundary at 01:00 UTC', () => {
    // 2027-03-28: clocks jump 01:00 GMT -> 02:00 IST
    expect(localDublinToUtc('2027-03-28', 0, 30).toISOString()).toBe('2027-03-28T00:30:00.000Z');
    expect(localDublinToUtc('2027-03-28', 2, 30).toISOString()).toBe('2027-03-28T01:30:00.000Z');
  });
});
