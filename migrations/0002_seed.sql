-- Seed: safe defaults + verified 2026/2027 term dates (audit §8.1).
-- Live operational values are changed by the office via WhatsApp / admin portal.

INSERT OR IGNORE INTO site_config (key, value) VALUES
  ('academic_year', '2026/2027'),
  ('admissions_status', 'closed'),
  ('admissions_year', '2026/2027'),
  ('intake_open_date', ''),
  ('intake_close_date', ''),
  ('office_hours', 'Available during school hours');

INSERT OR IGNORE INTO events (id, term, title, start, end, type, time, verify, verify_note, source) VALUES
  ('t1-first-day', 1, 'First day of school', '2026-08-31', '2026-08-31', 'term', NULL, 0, NULL, 'calendar'),
  ('t1-seerah', 1, 'Seerah event', '2026-10-19', '2026-10-19', 'event', '11:15–11:45', 0, NULL, 'calendar'),
  ('t1-oct-break', 1, 'Mid-term (October) break', '2026-10-26', '2026-10-30', 'break', NULL, 0, NULL, 'calendar'),
  ('t1-ptm1', 1, 'First Parent/Teacher Meeting', '2026-12-14', '2026-12-14', 'meeting', NULL, 0, NULL, 'calendar'),
  ('t1-winter-event', 1, 'Winter event', '2026-12-21', '2026-12-21', 'event', '11:15–11:45', 0, NULL, 'calendar'),
  ('t1-winter-break', 1, 'Winter break', '2026-12-23', '2027-01-05', 'break', NULL, 0, NULL, 'calendar'),
  ('t2-reopen', 2, 'School reopens', '2027-01-06', '2027-01-06', 'term', NULL, 0, NULL, 'calendar'),
  ('t2-quran-arabic-exams', 2, 'Quran & Arabic exams', '2027-01-25', '2027-01-29', 'exam', NULL, 0, NULL, 'calendar'),
  ('t2-feb-bank-holiday', 2, 'Bank holiday (February)', '2027-02-01', '2027-02-01', 'holiday', NULL, 0, NULL, 'calendar'),
  ('t2-welcome-ramadan', 2, 'Welcome Ramadan', '2027-02-01', '2027-02-01', 'event', NULL, 1, 'PDF date inconsistent with the Hijri calendar — confirm actual Ramadan 2027 date', 'calendar'),
  ('t2-spring-break', 2, 'Mid-term (spring) break', '2027-02-18', '2027-02-19', 'break', NULL, 0, NULL, 'calendar'),
  ('t2-ramadan-eid-break', 2, 'Ramadan & Eid al-Fitr break', '2027-03-01', '2027-03-10', 'break', NULL, 1, 'Lunar dates — sign off against Hijri calendar', 'calendar'),
  ('t2-eid-party', 2, 'Eid party', '2027-03-11', '2027-03-11', 'event', NULL, 1, 'Follows lunar Eid date', 'calendar'),
  ('t2-patricks-day', 2, 'Bank holiday (St Patrick''s Day)', '2027-03-17', '2027-03-17', 'holiday', NULL, 0, NULL, 'calendar'),
  ('t2-easter-monday', 2, 'Bank holiday (Easter Monday)', '2027-03-29', '2027-03-29', 'holiday', NULL, 0, NULL, 'calendar'),
  ('t3-may-bank-holiday', 3, 'Bank holiday (May)', '2027-05-03', '2027-05-03', 'holiday', NULL, 0, NULL, 'calendar'),
  ('t3-hajj-event', 3, 'Hajj event', '2027-05-10', '2027-05-10', 'event', NULL, 1, 'Islamic event — sign off against Hijri calendar', 'calendar'),
  ('t3-eid-adha', 3, 'Eid al-Adha holiday', '2027-05-17', '2027-05-17', 'holiday', NULL, 1, 'Lunar date — sign off against Hijri calendar', 'calendar'),
  ('t3-eid-party', 3, 'Eid party', '2027-05-18', '2027-05-18', 'event', NULL, 1, 'Follows lunar Eid date', 'calendar'),
  ('t3-june-bank-holiday', 3, 'Bank holiday (June)', '2027-06-07', '2027-06-07', 'holiday', NULL, 0, NULL, 'calendar'),
  ('t3-quran-exams', 3, 'Quran exams', '2027-06-08', '2027-06-11', 'exam', NULL, 0, NULL, 'calendar'),
  ('t3-arabic-exams', 3, 'Arabic exams', '2027-06-14', '2027-06-18', 'exam', NULL, 0, NULL, 'calendar'),
  ('t3-graduation', 3, 'Graduation day', '2027-06-17', '2027-06-17', 'event', NULL, 0, NULL, 'calendar'),
  ('t3-ptm2', 3, 'Second Parent/Teacher Meeting', '2027-06-28', '2027-06-28', 'meeting', NULL, 0, NULL, 'calendar'),
  ('t3-last-day', 3, 'Last day of school', '2027-06-30', '2027-06-30', 'term', NULL, 0, NULL, 'calendar');
