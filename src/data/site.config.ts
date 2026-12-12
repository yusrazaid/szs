/**
 * Canonical site configuration — single source of truth for static copy.
 * Live operational values (alert banner, admissions status, academic year,
 * news, events) are served from D1 via /functions/api/* at runtime so the
 * school office can change them from WhatsApp or /admin without a redeploy.
 * The values here are safe static fallbacks used at build time.
 *
 * Provenance: migration-archive crawl 2026-12-11 + MIGRATION_AUDIT.md.
 * Items marked VERIFY require human sign-off before go-live (audit §11).
 */

export const school = {
  name: 'Shaheeda Zainab Muslim Independent Primary School',
  shortName: 'Shaheeda Zainab School',
  // VERIFY (audit §11.27): house-style name order + acronym (SZIMPS per 2023
  // safeguarding statement vs SZMIPS in older docs). Legal name used everywhere.
  acronym: 'SZMIPS',
  patron: 'Shuhadaa Foundation of Ireland',
  foundedYear: 2014, // VERIFY (audit §11.15): sign off founding/operations year
  // VERIFY (audit §11.15): "Dublin's first" vs "Ireland's first" — body copy of
  // the legacy site says Dublin's first; use that narrower claim until verified.
  firstClaim: "Dublin's first Muslim independent primary school",
  rollNumber: '10268A', // from 2023 Child Safeguarding Statement; VERIFY before footer publication
  address: {
    line1: 'Warrenstown House',
    line2: 'Blanchardstown',
    city: 'Dublin 15',
    country: 'Ireland',
    eircode: '', // VERIFY (audit §11.26): Eircode absent from legacy site — obtain & publish
  },
  phone: {
    display: '086 881 2894',
    e164: '+353868812894',
    hoursNote: 'Available during school hours', // VERIFY: confirm actual office hours (audit §11.7)
  },
  email: 'info@szainabschool.com', // canonical — legacy typo info@szainabchool.com must never ship
  geo: { lat: 53.4025765, lng: -6.3776558 }, // extracted from legacy Weebly map iframe
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=53.4025765,-6.3776558',
  siteUrl: 'https://szainabschool.com',
} as const;

/** Build-time fallbacks; runtime values come from D1 site_config via /api/config. */
export const defaults = {
  academicYear: '2026/2027',
  admissionsStatus: 'closed' as 'open' | 'waitlist' | 'closed',
  // VERIFY (audit §11.1): Office Admin confirms real intake status before go-live.
  admissionsYear: '2026/2027',
} as const;

export const nav = [
  { label: 'Home', shortLabel: 'Home', href: '/' },
  { label: 'About & Curriculum', shortLabel: 'About', href: '/about/' },
  { label: 'Admissions', shortLabel: 'Admissions', href: '/admissions/' },
  { label: 'Calendar & News', shortLabel: 'Calendar & News', href: '/calendar-news/' },
  { label: 'Policies & Safeguarding', shortLabel: 'Policies', href: '/policies/' },
  { label: 'Contact & Location', shortLabel: 'Contact', href: '/contact/' },
] as const;

export const quickLinks = [
  { label: 'Term Dates', href: '/calendar-news/#calendar', icon: 'calendar' },
  { label: 'Policies & Safeguarding', href: '/policies/', icon: 'shield' },
  { label: 'Contact Office', href: '/contact/', icon: 'phone' },
  { label: 'Admissions', href: '/admissions/', icon: 'pencil' },
] as const;

export const ethos = {
  // Canonical ethos string — VERIFY (audit §11.19): Principal sign-off on
  // "with/within" drift between homepage and ethos-statement scan.
  statement:
    "Shaheeda Zainab Muslim Independent Primary School is Dublin's first Muslim private school, started in 2014. We balance the Irish National Curriculum with Islamic and Quranic studies, providing comprehensive religious and academic education to an exceptional standard in an environment suitable for every child, irrespective of race, origin or background, at an affordable fee that reflects the Islamic nature of the school.",
  vision:
    'Pioneering excellence in providing quality Islamic schooling in line with Irish and international educational standards.',
  // Mission — corrected: closed parenthesis, "blessings", "extracurricular" (audit §4).
  mission:
    "Applying a comprehensive and challenging curriculum that offers educational, Quranic, spiritual and moral growth for our children through a rich variety of teaching and learning experiences, along with exciting indoor and outdoor extracurricular activities and games (play & learn), following the high standards of education and the guidance of the Glorious Quran and the Sunnah of our dear Prophet Muhammad (may Allah's peace and blessings be upon him).",
  // Five Aims — corrected "startegies"→"strategies" etc. (audit §4). VERIFY house
  // style for transliterations ('ilm / da'ees / huffaz) per audit.
  aims: [
    'Establishing a high-quality private school implementing the Irish curriculum, with the added value of focusing on teaching: the Glorious Quran (recitation, memorisation, interpretation and understanding), Hadith and Dawah, Tawheed and Islamic beliefs, good manners and ethics, Arabic language and Tajweed.',
    'Providing our children with a distinguished educational and Islamic environment, empowering them with knowledge and skills to become pioneers and leaders in their future.',
    "Preparing our children to be qualified Ulama (Muslim scholars), effective da'ees (callers to Islam) and skilled huffaz (memorisers of the Glorious Quran).",
    'Applying proven strategies, modern teaching methods and procedures, and high IT means for developing and reinforcing pupils\' successful and creative learning.',
    'Encouraging parents\' and community engagement in achieving and carrying out the educational, religious, Quranic and social goals and activities of the school.',
  ],
} as const;

export const atAGlance = [
  { label: 'Founded', value: '2014' },
  { label: 'Classes', value: 'Junior Infants – 6th Class' },
  { label: 'Curriculum', value: 'Irish National Curriculum + Quran, Arabic & Islamic Studies' },
  { label: 'Location', value: 'Blanchardstown, Dublin 15' },
] as const;
