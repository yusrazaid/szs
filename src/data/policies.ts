/**
 * Policy registry — mirrors MIGRATION_AUDIT.md §6.1.
 *
 * CLAIMS DISCIPLINE: no legacy policy is republished as current. The audit found
 * conflicting DLP names, an unsigned 2023 safeguarding statement, expired fire
 * certificates and image-only policies. Each entry carries an honest status;
 * verified PDFs arrive via the WhatsApp POLICY: command / admin portal (Phase 3)
 * and only then does `pdf` get a URL and the Download button activate.
 *
 * status:
 *  - awaiting-ratification: board must re-issue/verify before publication
 *  - draft-re-typeset: content exists only as scans/DOCX; re-typeset + proofread pending
 *  - historical: superseded document, kept for the record, never shown as current
 */

export type PolicyStatus = 'awaiting-ratification' | 'draft-re-typeset' | 'historical';

export interface Policy {
  slug: string;
  title: string;
  category: string;
  categoryOrder: number;
  summary: string;
  status: PolicyStatus;
  lastReviewed: string | null; // ISO date — set only on verified publication
  legacyPage: string;
  pdf: string | null; // public/documents/<file>.pdf once scrubbed & verified
  flags: string[];
}

export const policyCategories = [
  { order: 0, name: 'Safeguarding & Child Protection', highlight: true },
  { order: 1, name: 'Behaviour & Anti-Bullying', highlight: false },
  { order: 2, name: 'Attendance', highlight: false },
  { order: 3, name: 'Health & Safety', highlight: false },
  { order: 4, name: 'Governance & Complaints', highlight: false },
  { order: 5, name: 'Ethos & Uniform', highlight: false },
  { order: 6, name: 'Premises & Safety Certifications', highlight: false },
] as const;

export const policies: Policy[] = [
  {
    slug: 'child-protection',
    title: 'Child Protection Policy',
    category: 'Safeguarding & Child Protection',
    categoryOrder: 0,
    summary:
      'The school\'s child protection procedures, aligned with Children First Act 2015 and the Child Protection Procedures for Primary and Post-Primary Schools (2017). Designated Liaison Person (DLP) and Deputy DLP are appointed by the Board of Management; role-based contact details are displayed in the school office.',
    status: 'awaiting-ratification',
    lastReviewed: null,
    legacyPage: '/child-protection.html',
    pdf: null,
    flags: [
      'Four overlapping legacy documents disagree on postholders — Board consolidating to ONE ratified policy (audit blockers 5–7).',
      'Personal names/contacts are never published here; contact the school office for the current DLP.',
    ],
  },
  {
    slug: 'child-safeguarding-statement',
    title: 'Child Safeguarding Statement',
    category: 'Safeguarding & Child Protection',
    categoryOrder: 0,
    summary:
      'The statutory safeguarding statement under the Children First Act 2015, including the risk assessment and mandated-person reporting obligations to Tusla. The 2023 statement is being re-signed with current postholders before publication.',
    status: 'awaiting-ratification',
    lastReviewed: null,
    legacyPage: '/policies.html',
    pdf: null,
    flags: ['2023 statement has blank signature blocks — Board completing (audit blocker 8).'],
  },
  {
    slug: 'anti-bullying',
    title: 'Anti-Bullying Policy',
    category: 'Behaviour & Anti-Bullying',
    categoryOrder: 1,
    summary:
      'The school\'s anti-bullying procedures in line with the Anti-Bullying Procedures for Primary and Post-Primary Schools (2013), including prevention, reporting, investigation and annual review by the Board.',
    status: 'awaiting-ratification',
    lastReviewed: null,
    legacyPage: '/anti-bullying-policy.html',
    pdf: null,
    flags: ['Legacy PDF cites superseded 2011 guidance and has no completed annual-review date (audit §6.1).'],
  },
  {
    slug: 'code-of-behaviour',
    title: 'Code of Behaviour',
    category: 'Behaviour & Anti-Bullying',
    categoryOrder: 1,
    summary:
      'Standards of behaviour, the school\'s rewards and sanctions framework, and suspension/expulsion procedures under the Education (Welfare) Act 2000 — including the correct s.29 appeal route to the Secretary General of the Department of Education.',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/code-of-behaviour.html',
    pdf: null,
    flags: ['Legacy DOCX routes appeals to the abolished NEWB — being corrected to Tusla/NEWS (audit §6.2).'],
  },
  {
    slug: 'attendance-and-absence',
    title: 'Attendance & Absence Policy',
    category: 'Attendance',
    categoryOrder: 2,
    summary:
      'Expectations for punctuality and attendance, how to report absences, and the school\'s obligations under the Education (Welfare) Act 2000 (20-day absences reporting to Tusla).',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/attendance-and-absence-policy.html',
    pdf: null,
    flags: ['Published only as 3 image scans (2014-era) — re-typeset + proofread pending (audit blocker 12).'],
  },
  {
    slug: 'administration-of-medicines',
    title: 'Administration of Medicines Policy',
    category: 'Health & Safety',
    categoryOrder: 3,
    summary:
      'How the school safely administers prescribed medicines, the parental consent form required, storage arrangements, and the emergency procedures for allergies and medical conditions.',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/administration-of-medicines-policy.html',
    pdf: null,
    flags: ['8 image scans incl. blank appendix forms — re-typeset with clean fillable consent forms (audit §6.3).', 'Legacy review deadline (2016) long past — Board re-ratification required.'],
  },
  {
    slug: 'healthy-eating',
    title: 'Healthy Eating Policy',
    category: 'Health & Safety',
    categoryOrder: 3,
    summary:
      'The school\'s approach to healthy lunchboxes and snacks, aligned with current FSAI healthy-eating guidance, including treats-day arrangements and allergy awareness.',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/healthy-eating-policy.html',
    pdf: null,
    flags: ['2 PNG scans; legacy food-pyramid guidance superseded — refresh to current FSAI guidance (audit §6.1).'],
  },
  {
    slug: 'complaint-procedure',
    title: 'Complaints Procedure',
    category: 'Governance & Complaints',
    categoryOrder: 4,
    summary:
      'How parents and guardians raise concerns — informal resolution with the teacher, formal written complaints to the Principal, and appeals to the Board of Management, including complaints about the Principal or Board.',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/complaint-procedure.html',
    pdf: null,
    flags: ['Legacy DOCX covers teacher complaints only — Board-level route being added (audit §6.1).'],
  },
  {
    slug: 'code-of-conduct-for-parents',
    title: 'Code of Conduct for Parents',
    category: 'Governance & Complaints',
    categoryOrder: 4,
    summary:
      'Expectations for parent/guardian conduct on school premises and in communications with staff — respect, safety and partnership.',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/code-of-conduct-for-parents.html',
    pdf: null,
    flags: ['Orphan legacy page (no inbound links), image-only — now surfaced in the policies index.'],
  },
  {
    slug: 'ethos-statement',
    title: 'Ethos Statement',
    category: 'Ethos & Uniform',
    categoryOrder: 5,
    summary:
      'The school\'s ethos: balancing the Irish National Curriculum with Islamic and Quranic education, open to every child irrespective of race, origin or background.',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/ethos-statement.html',
    pdf: null,
    flags: ['Image-only scan; canonical wording awaiting Principal sign-off (audit §11.19). See About page for the corrected statement.'],
  },
  {
    slug: 'school-uniform',
    title: 'School Uniform',
    category: 'Ethos & Uniform',
    categoryOrder: 5,
    summary: 'Uniform requirements, suppliers and guidance for families.',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/school-uniform.html',
    pdf: null,
    flags: ['DOCX-only; suppliers/prices to be re-verified for 2026/27 (audit §6.1).'],
  },
  {
    slug: 'car-parking',
    title: 'Car Parking & Drop-off',
    category: 'Premises & Safety Certifications',
    categoryOrder: 6,
    summary:
      'Safe drop-off/collection and parking arrangements on the shared Warrenstown House campus.',
    status: 'draft-re-typeset',
    lastReviewed: null,
    legacyPage: '/car-parking.html',
    pdf: null,
    flags: ['Orphan legacy page, image-only; shared-campus arrangements to be re-verified (audit §6.1).'],
  },
  {
    slug: 'safety-certifications',
    title: 'Safety Certifications',
    category: 'Premises & Safety Certifications',
    categoryOrder: 6,
    summary:
      'Fire-safety and alarm certification for the school premises. Current, in-date certificates issued to the school are being obtained; historical scans are not published as current compliance evidence.',
    status: 'awaiting-ratification',
    lastReviewed: null,
    legacyPage: '/saftey-certifications.html',
    pdf: null,
    flags: [
      'All legacy certificates expired 2016–2017 or undated, and name other occupants of the shared premises (audit blockers 9–11).',
      'No certification claims are made until in-date documents are verified by the Board.',
    ],
  },
];

export const safeguardingNotice = {
  title: 'Safeguarding first',
  body:
    'If you have a child-protection concern, contact the school office immediately and ask for the Designated Liaison Person (DLP). In an emergency always call 112/999. Tusla\'s portal is available at tusla.ie. The current ratified policy and signed safeguarding statement will be published here once the Board of Management completes re-ratification.',
} as const;
