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

export interface PolicySection {
  heading: string;
  intro?: string;
  bullets?: string[];
}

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
  sections?: PolicySection[];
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
    sections: [
      {
        heading: 'Prevention, Reporting & Review',
        bullets: [
          'Defines and prohibits all forms of bullying (including cyber-bullying and identity-based bullying) in line with Department of Education Anti-Bullying Procedures.',
          'Sets out clear reporting channels via class teachers and the Principal, prompt investigation and restoration steps, and annual Board review.',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Core Principles',
        bullets: [
          'Promotes respect, honesty, kindness, self-discipline, and care for fellow pupils, staff, and school property across classrooms and playground.',
          'Uses a whole-school positive-behaviour approach with clear rewards, fair graduated sanctions, and parent partnership.',
          'Follows statutory Education (Welfare) Act 2000 procedures for suspension/expulsion and Department of Education Section 29 appeals.',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Punctuality & Daily Roll Call',
        bullets: [
          'Legacy policy records an 08:45 morning start (being re-confirmed for 2026/2027) with daily class roll call completed at 10:00 each morning.',
        ],
      },
      {
        heading: 'Reporting Absences & Collection Changes',
        bullets: [
          'Parents/guardians must provide a written note explaining every absence or early departure.',
          'Written notice is required if a child (especially in junior classes) is to be collected by someone not known to the class teacher.',
          'Routine medical/dental appointments and family holidays should be scheduled outside school term dates wherever possible.',
        ],
      },
      {
        heading: 'Attendance Support & Statutory Reporting',
        bullets: [
          'The school contacts families early if unexplained absences exceed 5 days in a 20-day period and fulfils statutory 20-day cumulative absence reporting to Tusla under the Education (Welfare) Act 2000.',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Key Medication Safeguards',
        bullets: [
          'Non-prescribed medicines are neither stored nor administered in school, and pupils should not carry loose medication in schoolbags or coats.',
          'Prescribed or emergency medication (such as inhalers or allergy medication) requires a formal written parental request, clear administration instructions, and Board/Management authorisation and indemnity forms.',
          'Parents/guardians are responsible for supplying in-date emergency medication and notifying the school office in writing of any change in condition or dosage.',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Balanced Lunchbox Ideas',
        bullets: [
          'Wholemeal bread, rolls, pitta, crackers, pasta or rice.',
          'Lean meat, chicken, turkey, tinned fish or cheese.',
          'Fresh fruit, salad and vegetables.',
          'Water, milk, yoghurt or low-sugar drinks.',
        ],
      },
      {
        heading: 'Not Permitted Monday–Thursday',
        bullets: [
          'Crisps, fizzy drinks, sweets, chocolate biscuits/bars, high-sugar cereal bars, chewing gum, fruit snacks/winders, and popcorn.',
        ],
      },
      {
        heading: 'Friday Treat Day, Safety & Allergies',
        bullets: [
          'Children may bring one small treat item (or popcorn) on Fridays only.',
          'No cans or glass containers are permitted in lunchboxes for safety reasons.',
          'Children take uneaten food and wrappers home in their lunchboxes (fruit peel only in compost bins).',
          'Parents/guardians of any child requiring a medical or special diet must notify the school office.',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Five-Stage Resolution Framework',
        bullets: [
          'Stage 1 (Informal) — discuss directly with the class teacher, then the Principal, and if unresolved, the Chairperson.',
          'Stage 2 (Written, 5 days) — lodge a signed written complaint with the Chairperson for informal resolution within 5 days.',
          'Stage 3 (Meeting, 10 days) — formal copy shared and meeting convened within 10 days.',
          'Stages 4–5 (Board Investigation & Decision) — formal report to the Board of Management, opportunity for both parties to present their case, and written determination issued within 5 days of the Board\'s decision.',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Parent & Guardian Expectations',
        bullets: [
          'Ensure children attend school regularly and punctually.',
          'Equip pupils with appropriate school materials, a healthy packed lunch, and full uniform.',
          'Be courteous towards all pupils and staff.',
          'Make an appointment through the school office to meet with a teacher or the Principal.',
          'Respect school property and encourage children to do the same.',
          'Clearly label coats and personal belongings.',
          'Strictly supervise pre-school children when on school premises.',
          'Respect all members of the school community and environment.',
        ],
      },
      {
        heading: 'On-Premises Safeguarding Rule',
        bullets: [
          'Parents and guardians must never approach or reprimand another person\'s child on school premises — always raise any concern directly with staff or School Management.',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Core Ethos & Educational Foundation',
        bullets: [
          'Provides comprehensive Islamic religious and academic studies alongside the Irish National Curriculum in a welcoming environment open to any child irrespective of race, origin or background.',
          'Aims to lay a strong educational and moral foundation so pupils grow as confident, responsible citizens in a multicultural society while remaining mindful of Islamic values and the hereafter.',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Boys Uniform',
        bullets: [
          'Navy trousers',
          'White shirt',
          'Green jumper with school crest',
          'Black shoes',
          'White cap',
        ],
      },
      {
        heading: 'Girls Uniform',
        bullets: [
          'White shirt',
          'Green cardigan with school crest',
          'Green and blue tartan pinafore',
          'Black tights or socks',
          'Black shoes',
          'White hijab',
        ],
      },
      {
        heading: 'PE Uniform',
        bullets: [
          'Green and navy school tracksuit with school crest',
          'White polo t-shirt',
          'Sports shoes',
        ],
      },
    ],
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
    sections: [
      {
        heading: 'Campus Parking & Drop-off Rules',
        bullets: [
          'Space directly in front of the school building is reserved for staff cars only.',
          'Parents and guardians are asked to park in the designated spaces in front of the Masjid or beside the shop.',
          'Drivers must observe the campus speed limit within the Shuhadaa Foundation grounds and remain vigilant for children and pedestrians at all times.',
        ],
      },
    ],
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
