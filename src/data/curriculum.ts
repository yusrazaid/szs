/**
 * Curriculum model — side-by-side Irish National Curriculum + Islamic & Quranic
 * Studies, per the legacy About page aims (corrected) and the target IA.
 * VERIFY (audit §11.18): Principal/Board approve the compiled list — the legacy
 * "Staff & Curriculum" page contained no actual curriculum section.
 */

export const irishCurriculum = {
  title: 'Irish National Curriculum',
  blurb:
    'The full Primary School Curriculum (Curaclam na Bunscoile) as set out by the Department of Education, taught by qualified teachers.',
  areas: [
    { name: 'English', detail: 'Reading, writing, oral language — literacy across the curriculum' },
    { name: 'Gaeilge', detail: 'Irish language — listening, speaking, reading and writing' },
    { name: 'Mathematics', detail: 'Number, algebra, shape & space, measures, data' },
    { name: 'SESE', detail: 'Social, Environmental & Scientific Education — History, Geography, Science' },
    { name: 'SPHE', detail: 'Social, Personal & Health Education — wellbeing, relationships, safety' },
    { name: 'Arts', detail: 'Visual Art, Music, Drama' },
    { name: 'Physical Education', detail: 'PE, aquatics, athletics, dance, games' },
  ],
} as const;

export const islamicCurriculum = {
  title: 'Islamic & Quranic Studies',
  blurb:
    'Integrated daily alongside the national curriculum — the added value of a Shaheeda Zainab education, from Junior Infants to 6th Class.',
  areas: [
    { name: 'Quran Recitation', detail: 'Correct reading of the Glorious Quran with understanding' },
    { name: 'Hifz (Memorisation)', detail: 'Structured memorisation of the Quran, age-appropriate pace' },
    { name: 'Tajweed', detail: 'Rules of Quranic pronunciation and articulation' },
    { name: 'Arabic Language', detail: 'Reading, writing and comprehension of Arabic' },
    { name: 'Tawheed & Islamic Beliefs', detail: 'Foundations of faith and Islamic understanding' },
    { name: 'Hadith & Seerah', detail: 'Sayings of the Prophet ﷺ and his life example' },
    { name: 'Akhlaq (Manners & Ethics)', detail: 'Good character, respect, honesty and community responsibility' },
  ],
} as const;

/**
 * Typical school day — PLACEHOLDER.
 * VERIFY (audit §11 / user spec): Office Admin must confirm the real timetable
 * (start/end times, break times, subject periods) before this is published as
 * fact. Rendered with a visible "sample day — to be confirmed" notice.
 */
export const schoolDayPlaceholder = {
  confirmed: false,
  note: 'Sample structure — the legacy Attendance Policy cites an 08:45 start (10:00 roll call); the school office will confirm the exact 2026/2027 daily timetable.',
  rows: [
    { time: '08:45', activity: 'Doors open & school begins — supervised arrival' },
    { time: '09:00', activity: 'Assembly, Quran recitation & du\'a' },
    { time: '09:20', activity: 'National curriculum block (English / Gaeilge / Maths)' },
    { time: '10:40', activity: 'Break — yard play' },
    { time: '11:00', activity: 'Islamic & Quranic Studies (Hifz, Tajweed, Arabic)' },
    { time: '12:00', activity: 'Lunch break' },
    { time: '12:40', activity: 'SESE, SPHE, Arts & PE' },
    { time: '14:00', activity: 'Akhlaq / story & reflection, tidy-up' },
    { time: '14:30', activity: 'Home time — supervised collection' },
  ],
} as const;

/** Staff records are consent-gated (audit §11.17): no bios migrate until the
 * 2026/27 postholders are confirmed and give written publication consent. */
export const staffNote =
  'Our team of qualified teachers — national curriculum and Arabic/Islamic studies departments — will be introduced here for the 2026/2027 school year once staff publication consent is confirmed.';
