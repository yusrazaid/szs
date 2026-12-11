# Shaheeda Zainab Muslim Independent Primary School — Website Migration Audit

**School:** Shaheeda Zainab Muslim Independent Primary School, Warrenstown House, Blanchardstown, Dublin 15
**Legacy site:** https://szainabschool.weebly.com/ — crawled 2026-12-11 (UTC)
**New site:** https://szainabschool.com — Astro + Tailwind on Cloudflare Pages, 6-section IA, WhatsApp-first admin backend
**Audit date:** 2026-12-11 · **Current academic year:** 2026/2027
**Privacy:** This file is published in a PUBLIC repository. Student names, staff personal names, personal phone numbers and personal emails are deliberately omitted or masked; postholders are referenced by role + document + section only. Public school contact details (office phone, info@ email, address) are included intentionally.

---

## 1. Executive summary

**Archive stats (migration-archive/, crawl 2026-12-11T20:04:55Z):**

| Metric | Value |
|---|---|
| URLs crawled | 29 (28 unique pages; `/` and `/index.html` are byte-duplicates) |
| Broken links | 0 |
| Images captured | 85 files (1 logo, 5 homepage/news photos, 16 policy scans, 12 certificate files incl. `_orig` pairs, 18 theme-stock assets, 33 homepage-slideshow photos — the 34-image autoplay slideshow's JS-config images, one already counted under news/photos) |
| Documents captured | 12 (4 PDF safeguarding docs, 4 DOCX policies, calendar PDF, slides PDF, 2 event DOCX) |
| Live embeds | 5 (2 Google Slides, 3 Google Forms) + 1 Weebly map iframe |
| Legacy analytics/scripts | Universal Analytics `UA-52858537-2` (dead since 2023) on 28/28 pages; Weebly footer + editmysite.com CDN on 28/28 pages |

**Findings:** 95 raw findings across the domain audits — 15 blocker-severity (consolidated into the 14 numbered go-live blockers in §3), 47 important, 33 minor.

**Overall readiness verdict: NOT READY FOR GO-LIVE.** The archive is complete and the redirect/IA plan is executable, but three classes of problem must be resolved by humans first: (a) **safeguarding** — four child-protection documents disagree on who the DLP/Deputy DLP are, the newest one is unsigned, and every policy lacks adoption/review dates; (b) **privacy/consent** — student photographs, personal staff data and third-party press content are embedded throughout, with no consent record; (c) **stale operational claims** — the site advertises a 2023/24 intake as currently open, expired fire certificates are presented as live compliance evidence, and one published email address is a typo that bounces. Nothing in the policies/safeguarding or photo media should migrate verbatim; the copy corrections (§4), config-variable rebuild (§5) and 301 map (§10) are safe to execute immediately once blockers are cleared.

---

## 2. Archive inventory & privacy handling

### 2.1 What lives where

| Path | Contents | Repo status |
|---|---|---|
| `migration-archive/scraped-content.json` | Structured per-page dump: headings, text blocks, links, embeds, contacts, per-page stats | Tracked |
| `migration-archive/text/` | 33 plain-text dumps: 28 page dumps + 5 embed dumps; DOCX extractions live in the sibling `documents-text/` (6 files), not inside `text/` | Tracked |
| `migration-archive/documents/` + `documents-text/` | 12 downloaded files (policies, calendar PDF, slides PDF) + 6 DOCX extractions | **GITIGNORED pending personal-data scrub — see 2.3** |
| `migration-archive/images/` | 85 raw scraped images (incl. all 34 homepage-slideshow images) | **GITIGNORED** |
| `migration-archive/raw-html/` | Raw HTML snapshots incl. `FB_PUBLIC_LOAD_DATA_` form payloads | **GITIGNORED** |
| `migration-archive/crawl-log.txt` | Crawler run log / integrity record | Tracked |
| `scripts/scrape-weebly.py` | Stdlib-only re-runnable crawler | Tracked |

### 2.2 Why images/ and raw-html/ are gitignored

- `images/` — raw photographs may show identifiable children and were scraped with **zero consent documentation**; a public repo push would be an immediate GDPR/child-protection incident. Untracked until per-file human approval.
- `raw-html/` — contains email-obfuscation payloads, full Google Form IDs of unlisted forms, and form description text that includes a staff member's **personal mobile number** and personal email addresses. It is the evidentiary source for this audit but must not be public.
- Staff names in the tracked dumps (`text/staff--curriculum.txt`, `scraped-content.json`) are **masked** via the same crawler redaction mechanism — legacy bios are stale and require fresh publication consent (§11 item 17); unmasked originals remain only in gitignored `raw-html/`.

### 2.3 documents/ personal-data handling (action taken at Phase-1 commit)

At least two files in `documents/` leak personal data: the 2019 "updated" safeguarding statement PDF prints the then-DLP's personal email and mobile in its body, and several policy documents name postholders with no consent record. **Action taken: `documents/` and `documents-text/` are GITIGNORED** (kept locally as the evidentiary source) and will be re-admitted to Git tracking only after redaction + board verification (§11 item 22). The 2026/2027 calendar PDF (no personal data) is re-hosted at `public/documents/` in Phase 2 after a verification pass; policy originals reach the new site only as re-typeset HTML + signed, scrubbed PDFs (§6.3). Personal mobile numbers and the associated staff name in the archived Google-Form text dumps (`text/embed-form-*.txt`) are masked; the unmasked originals remain only in gitignored `raw-html/`. Masking is enforced by the crawler itself on every run via gitignored `migration-archive/redactions.local.json` (format: tracked `redactions.example.json`), so re-crawls can never leak the redacted data into tracked outputs.

### 2.4 images-approved/ consent workflow

`migration-archive/images-approved/` is **to be created at Phase-2 start** (tracked, seeded with an empty approval-log template; the directory is currently absent from the archive — only raw `images/` exists) and populated **only** from a per-file approval log: `filename · purpose · consent basis (written parental consent ref + date, staff consent, or no-identifiable-persons rationale) · approver · review date`. Tiers:

- **Tier A — never publish without written parental consent:** any image with identifiable children (`4thclass2_orig.png`; the 3 slideshow exteriors with distant figures — §9.5; gallery photos inside `slides-1V2-rQp0_SgK.pdf` (22 embedded images), `_our_100th_day_of_school.docx`, `doodle_4_google_competition.docx` once extracted).
- **Tier B — publish after verification, no child consent needed if no identifiable persons:** `presents1.jpg`, `8919156.jpg`, building exteriors, the logo.
- **Tier C — blocked regardless of consent:** Irish Times screenshot `9391227.png` (third-party copyright), the 2018 enrolment flyer (stale campaign + old contact), certificate scans with personal contact fields (redact first), all `/files/theme/` Weebly stock (licence does not transfer).
- Build enforcement: content-security allow-list so **only `images-approved/` is buildable** into the Astro site; strip EXIF/GPS on upload (the Worker already does this); document right of withdrawal per GDPR Art. 6/8.

---

## 3. Go-live blockers

Each numbered blocker carries the owner action. Owners: **Principal**, **Office Admin**, **Web Maintainer**, **Board of Management**.

1. **Site-wide stale banner — "Application Forms for 2023/24 Now Open. Please go to Application Form link"** appears on all 28/29 pages, including every admissions and policy page. It tells families in 2026/27 that intake three cycles ago is open. **Owner: Office Admin (decision: is intake open now?) + Web Maintainer (rebuild as configurable field, §5).** Do not migrate verbatim.
2. **Homepage "2023-2024 Intake News" section** asserts "Applications … are now open. Limited places available." for the 2023/24 cycle — a live admissions claim with the wrong year. **Owner: Principal approves replacement; Web Maintainer converts to a dated, admin-editable news card driven by the 2026/27 intake calendar.**
3. **Photo consent — no consent record exists for any migrated photo.** Visual review (§9.5) of the 34-image auto-playing homepage slideshow (Weebly JS config, `autoplay:"1"`; all archived) found 3 exteriors with tiny distant figures (treated as children) and 30 no-people images; `4thclass2_orig.png` shows identifiable children and `9391227.png` is a third-party press screenshot. **Owner: Principal + Board: obtain written parental consent for every people-bearing image (or exclude/re-shoot); approve no-people images via the §2.4 approval log; disable autoplay.** Cross-ref §9.
4. **Typo email `info@szainabchool.com` (missing "s") on feedback.html** — present in both the visible Cloudflare-obfuscated mailto (hex decodes to it) and the page meta description. Feedback sent there bounces silently. `contact--location.html` has the correct address. **Owner: Web Maintainer — migrate as `info@szainabschool.com` everywhere; add a build-time check that all mailtos match the canonical domain.**
5. **DLP/Deputy DLP contradiction** — three different child-protection documents name different (or no) Designated Liaison Person and Deputy DLP; the undated DOCX contradicts itself. Current postholders are unverifiable from the site. **Owner: Board — verify current DLP, Deputy DLP and Chairperson, then publish ONE ratified policy + statement with matching names.** Checklist in §6.1.
6. **Self-contradictory `child_protection_policy.docx`** — Section 2–3 name one DLP pair ("deputy to be determined"), a later boilerplate section names a different principal/deputy "ratified by the Board"; likely unedited template text from another school (also typo "Natinal Youth Council"). **Owner: Board — DO NOT MIGRATE this DOCX; re-issue a single consistent policy and scrub leftover template names.**
7. **Two divergent Child Protection Policies live at once** — policies index links `2019_child_protection_policy.pdf` while child-protection.html embeds the undated DOCX. **Owner: Board — consolidate to one current document; remove the duplicate.**
8. **2023 Child Safeguarding Statement is incomplete** — the most recent document (ratified 26 Sept 2023) names **no DLP/Deputy DLP**, and Chairperson/Principal name, contact and signature blocks are blank lines, though it promises names are displayed school-wide. A blank-signature statement fails Tusla requirements. **Owner: Board — obtain fully signed, dated statement naming current postholders before publishing.**
9. **Expired fire certificates presented as live compliance** — all four extinguisher certificates expired 2016–2017 (e.g. serviced 26.08.2016, expiry 26.08.2017; Feb 2015/Feb 2016 pair). **Owner: Office Admin — obtain in-date 2026/2027 certificates; remove or label the archive scans as historical. Expired certificates must not appear as current claims (claims discipline).**
10. **Certificates name the wrong entity** — none of the six name the school or Shuhadaa Foundation of Ireland; they name "Dawah Community Centre", "Blanchardstown Mosque & Community Centre" and "Warrenstown House" (likely shared-premises occupant records). **Owner: Board — verify each entity's legal relationship to the school; republish only with explanatory captions, or not at all.**
11. **Alarm certificates unverifiable** — the two ATA Security certificates show no inspection/test date; one cites a ~2000–2006 install date and the issuer no longer trades under that name. **Owner: Office Admin — request dated alarm service records from the current provider before any certification claim on the new site.**
12. **Image-only policies (promoted from important)** — six policy pages (medicines, attendance, healthy eating, ethos, parent conduct, car parking) plus the certifications page carry **zero crawlable text**: content exists only as 22 scanned images, unreadable, unsearchable, inaccessible. **Owner: Web Maintainer + Office Admin — execute the re-typeset conversion plan in §6.2 before any policy page ships.**
13. **Complete 301 redirect map must ship at cutover** — every legacy URL is a root-level `.html` page with real bookmarks/Google rankings; without all 29 rules (full table §10), the site 40s on launch day. **Owner: Web Maintainer — `_redirects` file deployed with the first Pages build + matching canonicals.**
14. **Typo slug `saftey-certifications` baked into URL, `<title>` and nav of all 28 pages** — Google currently indexes "Saftey Certifications". **Owner: Web Maintainer — new path `/policies/safety-certifications/` (under Policies & Safeguarding per the target IA), 301 from the typo URL, corrected nav label everywhere.**

---

## 4. Content corrections register

Exact legacy text → corrected text. Staff/student personal names are omitted by rule; locations refer to roles + document + section.

| Page | Exact wrong text | Corrected text | Type |
|---|---|---|---|
| Nav, all 28 pages | `Saftey Certifications` | `Safety Certifications` | typo |
| about (Aim 4) | `Applying proven startegies, modern teaching methods…` | `Applying proven strategies, modern teaching methods…` | typo |
| about (Mission) | `…Sunnah of our dear Prophet Muhammad (May Allah's peace and blessing be upon him.` | `…the Sunnah of our dear Prophet Muhammad (May Allah's peace and blessings be upon him).` | grammar (unclosed parenthesis) |
| about (Mission) | `exciting indoor and outdoor extra-curriculum activities` | `exciting indoor and outdoor extra-curricular activities` | grammar/term |
| about (Vision) | `Pioneering and excellence in providing quality Islamic schooling in line with the Irish and International educational standards.` | `Pioneering excellence in providing quality Islamic schooling in line with Irish and international educational standards.` | grammar + capitalization |
| about (Aim 2) | `empowering them with the knowledge (ELM) and skills` | `empowering them with knowledge ('ilm) and skills` — **VERIFY intended term** | typo/transliteration |
| about (Aim 3) | `effective dayees (callers) to Islam, and skilled Hafiz (memorizers)` | `effective da'ees (callers to Islam), and skilled huffaz (memorizers)` — or consistent house style | transliteration (minor) |
| about (Aim 5) | `Encouraging the parents and community engagement in achieving…` | `Encouraging parents' and community engagement in achieving…` | grammar |
| index (H2) | `Shaheeda ZaiNAB InDEPENDENT Primary School` | `Shaheeda Zainab Muslim Independent Primary School` (one canonical form; also clean source case, not just CSS) | capitalization |
| index (meta description) | `…is Ireland first private muslim school that is based in Dublin.` | `…Ireland's first Muslim independent primary school, based in Dublin` — **only if the Ireland-first claim is verified; otherwise align with body wording "Dublin's first"** | grammar + capitalization + claim VERIFY |
| index (intake para) | `Applications for our Junior Infant Class for Junior Infant to Class 6 are now open.` | `Applications are now open from Junior Infant to Class 6.` | duplication/grammar |
| index (founding sentence) | `…started operations in 2014. At Shaheeda Zainab School we balance…` / missing `the` before Irish National Curriculum | `…started operations in 2014, and we balance… the Irish National Curriculum` (comma before "which"; add article) | grammar |
| index (heading) | `News & EVENTS ` (forced caps, trailing U+200B zero-width space) | `News & Events` (sentence case source text; strip zero-width spaces site-wide) | capitalization/formatting |
| index ("Thank YOU" block) | link `href="javascript:;"` | remove or repoint to a real target (donations/volunteer/feedback) | dead link |
| ethos-statement vs index | image reads `Islamic Standard within an environment suitable…`; homepage reads `…with an environment suitable…`; homepage adds the "Dublin's first… 2014" sentence the document lacks | adopt ONE canonical, sign-off-approved ethos string stored once in the CMS | inconsistency VERIFY |
| ethos-statement (para 2, from scan) | `The best outcome will be in the foundation laid that be a stepping stone for students…` | plain-English rewrite with school sign-off, e.g. `The best outcome is a strong foundation that is a stepping stone for students…` | grammar |
| ethos-statement (jargon) | `comprehensive Islamic Religious and Curricular Studies to an exceptional Islamic Standard` | `comprehensive Islamic religious and academic studies to an exceptional standard` — **confirm wording with school** | clarity/capitalization |
| staff--curriculum (bios) | hard line breaks mid-sentence producing `Bahrain,Spain`, `mostrecently`, `summercamps`, and one staff name run-together across a break (not reproduced here — see raw-html, gitignored) | migrate as clean single paragraphs; no manual wrapping; strip zero-width spaces | formatting |
| staff bio (Arabic dept, #1) | `Al-Furqan Quran centre in dublin` | `Al-Furqan Quran Centre in Dublin` | capitalization |
| staff bio (Arabic dept, #1) | `with shuhada foundation` | `Shuhadaa Foundation of Ireland` (match legal name) | spelling/naming |
| staff bio (#3) | `Bachelor of science` | `Bachelor of Science` | capitalization |
| staff bio (#4) | `for lybien school` | `for Libyan school` | typo |
| staff bio (#4) | `Achieved the nuranya` vs `Nuraniah` elsewhere | standardise one spelling of the award (suggest "Nuraniyyah") — **VERIFY intended form** | consistency |
| staff bio (#4) | `leave a great print` | `leave a great imprint` | typo |
| staff bio (#5) | `in coolmine.` (+ missing final full stop in a preceding sentence) | `in Coolmine.` | capitalization + punctuation |
| index (news) | `Muslim Sisters of Eire` | `Muslim Sisters of Éire` — **verify organisation's own spelling** | spelling VERIFY |
| both application forms (descriptions/Section 4) | `Tution Fees` (3 occurrences) | `Tuition Fees` | typo |
| both forms (Section 3 help) | `Incase there is an health issue` | `In case there is a health issue` | typo/grammar |
| primary form (Section 4) | `There are two option to pay` | `There are two options to pay` | grammar |
| secondary form (Section 4) | `if yearly fees is paid in lumpsum` | `if the yearly fee is paid in a lump sum` | grammar |
| both forms (confirmation) | `…you will be giving instructions to give the admission fees to secure place` | `…you will be given instructions to pay the admission fee to secure a place` | grammar |
| application.html | link label `secondary school application form` | `Secondary School Application Form` (match sibling) | capitalization |
| application forms (contact copy) | `info@SZainabSchool.com` (mixed case) | `info@szainabschool.com` | consistency |
| both forms (Section 4 vs description) | one-off fee called `Application Fee` in description but `Admission Fee` in Section 4 | standardise naming — **VERIFY which term the school intends** | consistency VERIFY |
| child-protection DOCX + 2019 PDF | `Natinal Youth Council of Ireland (NYCI)` | `National Youth Council of Ireland (NYCI)` | typo |
| 2019 PDF (Section 3 vs DLP section) | Deputy DLP first name spelled two ways in the same PDF (`Christ…ne` / `Christ…ine` — name withheld by rule) | single spelling once postholders are re-verified | typo |
| medicines policy scan p.1 | `Scholl Management` | `School Management` | typo |
| medicines policy scan p.1 | `adminitering` | `administering` | typo |
| medicines policy scan p.1 | `responSibility` | `responsibility` | capitalization/typo |
| code-of-conduct scan (bullet 9) | `Respect all those within the environ of the school.` | `Respect all those within the environment of the school.` | typo |
| healthy-eating scan | `Fruit winders` | likely `Fruit winners` — **VERIFY against the list's intent** | typo VERIFY |
| medicines risk table | `during school hour` | `during school hours` | grammar |
| anti-bullying PDF | `Child Protections policy` / `the in cident` / `Parent(s)/guardian(s)s` / `Post Pri mary` | `Child Protection Policy` / `the incident` / `Parent(s)/guardian(s)` / `Post-Primary` | typo ×4 |
| code-of-behaviour DOCX | `discplinary` / `Managment` / `will be give 3 warnings` / `no more that 3 days` | `disciplinary` / `Management` / `will be given 3 warnings` / `no more than 3 days` | typo/grammar ×4 |
| complaints DOCX | `School have adapted` | `School has adopted` | grammar |
| calendar PDF (header) | `Shaheeda Zainab Independent Muslim Primary School` | `Shaheeda Zainab Muslim Independent Primary School` (word order; also appears with all-caps and "INDEPENDENT PRIMARY MUSLIM SCHOOL" variants, and as two acronyms **SZMIPS** vs **SZIMPS**) | naming inconsistency — fix house style once |
| calendar PDF (Term 2) | `Raman dan and Eid break` (spaced as "R a m a n d a n") | `Ramadan and Eid break` | typo |

**Grouped minor notes (not per-line):** several bios missing final full stops; heading case should be sentence case in source HTML (Weebly CSS force-uppercasing masked source-case errors); `og:image` appears 4× in one page's head and content images carry `alt='og:image'` or empty alt (see §10 accessibility).

---

## 5. Stale dates & configurable variables

### 5.1 Stale-date register

| Item | Legacy text / state | Why it is wrong for 2026/27 |
|---|---|---|
| Site-wide banner | `Application Forms for 2023/24 Now Open. Please go to Application Form link` (all 28/29 pages) | current year 2026/2027; three intake cycles out of date |
| Homepage section | `2023-2024 Intake News` + "now open / limited places" claims | wrong intake year, live admissions claim |
| Homepage news ×2 | both items undated, say "A recent visit" | image upload timestamps prove May 2019 (presents1.jpg `?1558801599`) and a 2018 screenshot uploaded Feb 2019 — "recent" is ~7 years old |
| Staff bios | "this year", "third consecutive year", "last year", new-joiner phrasing | relative dates written at time of joining; postholders must be re-verified for 2026/27 |
| Application forms | `** Applications open for the current Session**` (no year stated) | deliberately vague; contradicts the 2023/24 banner on the same pages |
| Secondary form | `Books Fee: (to be decided soon) €x for the year` | unfinished internal placeholder exposed to applicants |
| Both form declarations | `all school policies … will be posted on the school website soon` | policies already exist (policies.html + 12 documents); founding-era promise |
| Medicines policy | `Ratified by the School Management in September 2014 … but no later than 2016` | review deadline a decade past |
| Safeguarding statement | filename says "updated" but body = risk assessment 8 Jan 2019, signed 31 Jan 2019; describes 60 pupils, JI–3rd class, 10 teachers, "pending amalgamation" | contradicted by the 2023 statement (JI–Sixth, 11 teachers) |
| Certificates | expiry 2016/2017, "current" presentation | see blockers 9–11 |
| Enrolment flyer | `screen-shot-2018-06-05…` 2018 "Enrolment Open Junior Infants" graphic | old intake, old URL structure, old phone |
| Every policy page | banner `2023/24` in content blocks; uploads timestamped Sep–Oct 2014 | nothing in the policies section has been touched since ~2019 |

### 5.2 Academic-year configuration design

The repo scaffold already anticipates this (`.env.example`): **`ACADEMIC_YEAR=2026/2027`** and **`ADMISSIONS_STATUS=closed`** exist as seed values; live values belong in **D1** so the Office Admin can change them from the `/admin` portal or a WhatsApp command without a redeploy.

- One server-side `site_config` row (D1) drives: banner text + on/off toggle, admissions status card (`open | waitlist | closed`), intake open/close dates, and the year string injected into the application-form header — so page and form **cannot disagree** (the current "current Session" vs "2023/24" contradiction becomes impossible).
- Rendered copy uses variables only: e.g. "Applications for {ACADEMIC_YEAR} are now open — closing {INTAKE_CLOSE_DATE}" or a policy link when closed. No hardcoded years anywhere in templates.
- News becomes date-stamped records (D1 table `news_items`: slug, date, body, image ref from `images-approved/` allow-list); undated "recent visit" items never render.
- Suggested additional build/runtime vars: `INTAKE_OPEN_DATE`, `INTAKE_CLOSE_DATE`, `TUITION_PLAN_JSON` (see §7 fee data), `POLICY_REVIEW_DATES_JSON` (per-policy "last reviewed" stamp).
- CI check: fail the build on any literal `2023/24`, `2023-2024`, or non-canonical email domain (`szainabchool`) in `src/`.

---

## 6. Policies & safeguarding register

### 6.1 Policy inventory

| Title | Category | Format | Version/date | Location (legacy page → archive file) | Review flags |
|---|---|---|---|---|---|
| Child Protection Policy (undated DOCX) | child-protection | DOCX (viewer fallback) | none — all signature fields blank; template names inconsistent with own sections | child-protection.html → `documents/child_protection_policy.docx` | BLOCKERS 5–6: self-contradictory DLP/deputy; no Children First 2015/Tusla language; do not migrate as-is |
| Child Protection Policy (2019 PDF) | child-protection | PDF (linked from index) | filename says 2019; document undated | policies.html → `documents/2019_child_protection_policy.pdf` | DLP + deputy named; deputy misspelled vs later section; HSE-era reporting (abolished 2014 intake path); duplicate of DOCX |
| Child Safeguarding Statement — "updated" (2019) | child-protection | PDF | risk assessment 8 Jan 2019; signed 31 Jan 2019 | policies.html → `documents/updated_child_safeguarding_statement.pdf` | Has Children First 2015/Tusla language, BUT stale roll (60 pupils, JI–3rd), **publishes DLP personal email + mobile (GDPR — strip)**, contains the only Social Media Policy (pp. 8–11) worth preserving; retire or merge |
| Child Safeguarding Statement — current (2023) | child-protection | PDF | ratified 26 Sept 2023 | policies.html → `documents/child_safety_statement.pdf` | Most current; full CF-2015/Tusla/mandated-persons language; **names NO DLP/DDLP; blank signatures (blocker 8)**; roll no 10268A; correct phone 086 881 2894 |
| Anti-Bullying Policy | behaviour | PDF (embedded) | undated; adopted/review fields blank; cites NEWB + Children First 2011 | anti-bullying-policy.html → `documents/anti-bullying_policy.pdf` | Statutory annual review claimed p.10 but never evidenced; stale header phone; typos (Pri mary, in cident, guardian(s)s) |
| Code of Behaviour | behaviour | DOCX (viewer fallback) | "created 2015"; Board ratification blank | code-of-behaviour.html → `documents/code_of_behaviour.docx` | Routes suspension/expulsion to **abolished NEWB** (dead 1890 helpline, Green St address, schoolreturn.ie); misstates s.29 appeals as "brought by NEPS" (parent appeals to Secretary General); needs PDF/HTML |
| Complaints Procedure | governance | DOCX (viewer fallback) | undated; "reviewed after three years" blank | complaint-procedure.html → `documents/complaints_procedure_shaheeda_zainab_school_.docx` | DES teacher-complaints template ONLY — no route for complaints about the principal/board (Education Act 1998 s.9); needs adoption/review dates |
| Attendance & Absence Policy | attendance | 3 image scans (2014-era) | none visible | attendance-and-absence-policy.html → `images/1410701196/250/319.jpg` | Image-only (blocker 12); stale header phone; predates current NEWS guidance — check vs Tusla NEWS |
| Administration of Medicines Policy | health-safety | 8 image scans (incl. 4 blank appendix forms) | body: "signed … September 2014"; signature blank | administration-of-medicines-policy.html → `images/14107017xx.jpg` | ~12 years old, no annual review; appendices are **blank forms — no student data in scans**; typos; stale header phone |
| Healthy Eating Policy | health-safety | 2 PNG scans (2014-era) | none | healthy-eating-policy.html → `images/1412714029/102.png` | Image-only; Food Pyramid guidance superseded (FSAI 2024 eatwell pyramid); "Treat Day Friday" — verify still current |
| Ethos Statement | ethos | 1 JPG scan | none (2014-era) | ethos-statement.html → `images/1410701007.jpg` | Image-only; entire page is one scan; letterhead phone conflicts with site (§6.2); verify vs current patron/DES ethos declaration |
| Code of Conduct for Parents | governance | 1 JPG scan | none (2014-era) | code-of-conduct-for-parents.html → `images/1410703184.jpg` | **ORPHAN page — zero inbound links in crawl**; image-only; typo "environ"; stale header phone |
| Car Parking | site-premises | 1 PNG scan | none (Oct 2014) | car-parking.html → `images/1412713386.png` | **ORPHAN page**; confirms shared campus (mosque + shop on site); re-verify "Masjid or beside the shop" against current premises |
| School Uniform | uniform | DOCX (viewer fallback) | none | school-uniform.html → `documents/uniform.docx` | Needs PDF/HTML; verify suppliers/prices/crest before relaunch |
| Safety Certifications (page) | safety-certifications | 6 image scans; no text/headings/alt | visible certs expired Aug 2017 | saftey-certifications.html → `images/img-3724/3725_1_orig.jpg`, `6204686/2031594/646872/2724837_orig.png` | BLOCKERS 9–11, 14: misspelled URL/title/nav; wrong occupant names; personal contact data in scans (redact); all expired/unverifiable |

### 6.2 Child-protection document overlap resolution + DLP verification checklist

**Overlap analysis:** 4 documents → 3 different deputy-DLP states (one name spelled two ways; one "to be determined"; one different name; the 2023 statement names none). The DLP role was held by the serving Principal across 2019–2023 documents (role referenced here by position only — name withheld per privacy rule), but the title flips between "Principal" and "Acting Principal". Children First 2015 / Tusla / mandated-persons language appears **only** in the two Safeguarding/Child Safety Statement PDFs; the child-protection DOCX+PDF and the anti-bullying PDF still run through the HSE/NEWB (abolished for child-protection intake in 2014).

**Resolution order (recommended):**
1. **Keep:** `child_safety_statement.pdf` (2023) as the base — only after blanks are completed with current DLP/DDLP and real signatures.
2. **Merge:** the Social Media Policy pages (pp. 8–11 of the 2019 "updated" statement) — that content appears nowhere else; salvage before retiring the file.
3. **Retire:** 2019 "updated" statement (stale roll/classes), 2019 PDF (pre-2017 procedures, conflicting postholders), undated DOCX (self-contradictory template).
4. Publish exactly ONE ratified Child Protection Policy + ONE Child Safeguarding Statement, HTML page + signed PDF download.

**DLP verification checklist (roles only — no personal names to be recorded in this public file):**
- [ ] Board confirms: current **Principal** (DLP by role), current **Deputy DLP**, current **Chairperson of the Board of Management** (each name goes only into the signed PDF/D1, and website display limited to role + office contact).
- [ ] 2023 statement re-signed: Chairperson name/contact + Principal name/contact + signatures + ratification date.
- [ ] Every published document's DLP section matches the single ratified list — no "to be determined" strings anywhere.
- [ ] All safeguarding docs rebased on Children First Act 2015 + Child Protection Procedures for Primary and Post-Primary 2017 (use the 2023 statement's wording); replace HSE/NEWB reporting paths with Tusla.
- [ ] Code of Behaviour: remove NEWB helpline/address/schoolreturn.ie → Tusla School Completion/NEWS; correct s.29 appeal route.
- [ ] Complaints: adopt full DES board-level procedure incl. complaints about the principal/board; add adoption + review dates.
- [ ] Strip the 2019 statement's DLP personal email/mobile from any web copy (role-based contacts only).
- [ ] Annual-review cadence recorded per policy ("Last reviewed: <date>" metadata) and diarised in the admin backend.

### 6.3 Image-only policies conversion plan

- Scope: 22 scanned images across 7 pages (medicines 8, attendance 3, healthy eating 2, ethos 1, parent conduct 1, car parking 1, certifications 6). Scans verified **legible** (first pages of all six + medicines appendix).
- Pipeline: re-key from the archive's DOCX/PDF originals where they exist (uniform, child protection, code of behaviour, complaints, anti-bullying); for scan-only policies, OCR → **mandatory human proofread** (raw OCR of 2014 scans will mangle the typos in §4; e.g. "responSibility" defeats naive spell-check).
- Re-typeset headers with verified canonical contacts only (office phone `086 881 2894`, `info@szainabschool.com`, address + **Eircode — currently unpublished, VERIFY**; the old letterhead number, masked in this file as `086 153 12xx`, is also cited in form copy as a staff member's personal mobile — treat as personal data and do not carry forward).
- Canonical-contact completeness — the phone's published hours qualifier must not be dropped: legacy copy reads `086 881 2894 (school hours only)` (`index.txt`) and "Available during school hours" (`contact--location.txt`). §11 item 7 should confirm/republish actual office hours (e.g. Mon–Fri 08:00–15:00) for the new contact page, since hours are an operational claim like the banner and should live in the D1 `site_config`.
- Output: native HTML policy page at `/policies/<slug>/` (deep-linkable from WhatsApp broadcasts, own title/OG/canonical) + signed PDF download; keep originals only as appendix images with alt text (and only after the §2.3 scrub).
- Blank appendix forms (medicines 1–4) can ship as clean fillable PDFs, replacing "Appendix 4 blank record form" scans.
- DOCX-only pages (4) additionally fix the "Your browser does not support viewing this document" fallback — same broken experience would carry to the new site if not converted.

---

## 7. Admissions & forms

### 7.1 Form field inventories (from raw-HTML `FB_PUBLIC_LOAD_DATA_` payloads)

**Form A — Primary application** (`primary_application.html`, unlisted `/forms/d/19m3mrwv…` embed; published `/d/e/…formResponse` URL recovered): 5 sections, ~24 fields.

| Section | Fields (type) | Verified required | Sensitive-data notes |
|---|---|---|---|
| 1 — Student Information | Name of Student (short text); Date of Birth (**short text, NO date validation**); Gender (radio: Male/Female only); Student PPS Number (short text) | Name*, DOB*, Gender*; **PPSN NOT required** despite helper text "PPS number is required to register students with the Education Welfare Board" (legal accuracy VERIFY for Irish primary registration) | PPSN = state identifier of a child, collected at enquiry stage |
| 2 — Parents Information | Parent 1 name/occupation/nationality; Parent 2 name/occupation/nationality; Home address; Email; Home phone; Mobile; Language(s) spoken at home (all short text) | **unknown — Google server-renders only page 1; Sections 2–5 required-flags unrecoverable from crawl (VERIFY by exporting both forms from owner account)** | parents' nationality, full address |
| 3 — Education, Health & Emergency | Previous-education report (long text, "email a copy … or drop at the centre"); Emergency contact person(s) (long text, third-party names/phones); Child GP name + number; "Explain your child's health condition" (allergies, medical conditions, hearing/speech/vision) | unknown | **GDPR Art. 9 health data + third-party PII — no privacy notice, no consent checkbox, no retention statement**; responses land in a personal Google account, not a school-controlled system |
| 4 — Fees, Deposits & Terms | Agreement radio (Yes/No) + terms text | unknown | fee figures — see table below |
| 5 — Declaration | "I am aware that all school policies … will be posted on the school website soon" [stale]; full-name signature field | unknown | binds parents to policies the form doesn't link |

**Form B — Secondary application** (`secondary_application.html`, **published** `/d/e/1FAIpQLSdgnd…` embed): same 5-section structure; differences: display title omits the school name ("Student Application Form - Muslim Independent Secondary School"); "Report of previous education from their Primary School"; 10% lump-sum + 5% sibling discounts listed (primary lists neither — VERIFY intentional); `Books Fee: (to be decided soon) €x` placeholder.

**Form C — Feedback** (`feedback.html`, unlisted `/forms/d/1IXLFCN…`): Name (optional), Email (optional), Comments (required). Anonymous possible, no evident spam protection; description contains NO email — confirming the typo email (blocker 4) is a page-copy issue only.

**Fee data (both forms):**

| | Primary | Secondary |
|---|---|---|
| Application/Admission fee (one-off, non-refundable) | €100 (named inconsistently) | €150 |
| Books fee / yr | €180 | **(to be decided soon) €x — placeholder (blocker-grade stale)** |
| Tuition / yr | €3,120 | €4,200 |
| 12-month plan | €260 × 12 = €3,120 ✓ | €350 × 12 = €4,200 ✓ |
| 9-month plan | €345 × 9 = **€3,105 (€15 short)** | €466 × 9 = **€4,194 (€6 short)** — Office Admin confirms intended figures |
| Discounts | none listed | 10% lump-sum, 5% per sibling |
| Payment | all fees by direct debit; bank details issued after confirmed admission; 2 months' notice for changes |

**Process contradiction:** description says the form "will add you to the waiting list", Section 4 says bank details come once "your child has been confirmed admission", confirmation says pay "the admission fees to secure place" — unclear whether/when waitlisted applicants owe the fee. **Office Admin: clarify the real process; model it as explicit statuses (Enquiry received → On waitlist → Offer → Fee paid → Place confirmed).**

### 7.2 Embed reliability

Primary + feedback forms use **unlisted `/forms/d/…/viewform` URLs** — they depend entirely on the owner's "anyone with link" sharing setting and break the day it is toggled; secondary uses the published `/d/e/…` format. Canonical published URLs were recovered from the archive, so all three are publishable. Standardize on published links as interim, but the recommendation is **native Astro forms → WhatsApp-first admin backend** (own the data, no sharing fragility, status-card integration, GDPR control). If Google Forms persist temporarily, keep them only as interim fallback during the 301 transition.

### 7.3 Secondary-pathway clarification flag

A **primary school** publishes a full Secondary School application pathway with different fees, and the secondary form's display title omits the school name entirely. Unclear whether this is a partner school, a sister school under Shuhadaa Foundation, or planned expansion. **Owner: Principal/Board — confirm status and legal entity before migration; if dormant, drop the live form and show a "coming soon / partner school" note instead.**

### 7.4 Recommended Phase-2 admissions UX

1. **Status card** Open / Waitlist / Closed driven by one admin-set field (D1 `ADMISSIONS_STATUS`) used by banner, admissions page and form header identically.
2. **Timeline**: Enquire → Submit application → Meet & Assess → Confirm place + pay fees (mirrors the form's own "registration purposes only" + confirm-then-pay wording).
3. **FAQ** derived from actual fields: fee amounts & 12-vs-9-month options; sibling/lump-sum discounts; direct-debit mechanics and when bank details issue; "2 months notice" withdrawal rule; why/when PPSN is needed; previous-education report submission; medical-needs handling & privacy; term dates (§8); who the secondary pathway is for; "application" vs "admission" fee naming.
4. **Multi-step native form** with progress, draft-save, post-submit reference number + status lookup; date-picker DOB with school-entry age validation; PPSN deferred to enrolment (data minimisation); privacy notice + explicit consent checkbox before Section 3; medical fields behind a "share medical needs?" toggle (purpose limitation); third-party consent wording for emergency contacts; documented retention schedule; access-controlled D1/R2 storage; honeypot + Cloudflare Turnstile anti-spam; fees stored as data with a computed schedule (kills the €15/€6 mismatches); confirmation restates next step + response time.
5. Replace the personal-mobile contact in all form copy and exported PDFs with office email/phone or the new WhatsApp Business line (**Office Admin: ask the staff member whether the personal number should be delisted**).

---

## 8. Calendar & term dates

### 8.1 Extracted 2026/2027 term dates

Source: `migration-archive/documents/school-year-calendar__2026_-2027.pdf` (created 2026-10-20 — current document; extracted 2026-12-11 during synthesis; weekday labels internally consistent). Note the PDF header uses the wrong name word order and the "Raman dan" typo (§4).

| Term | Event | Date |
|---|---|---|
| Term 1 | First day of school | Mon 31 Aug 2026 |
| Term 1 | Seerah event | Mon 19 Oct 2026, 11:15–11:45 |
| Term 1 | Mid-term (October) break | Mon 26 – Fri 30 Oct 2026 |
| Term 1 | First Parent/Teacher Meeting | Mon 14 Dec 2026 |
| Term 1 | Winter event | Mon 21 Dec 2026, 11:15–11:45 |
| Term 1 | Winter break | 23 Dec 2026 – 5 Jan 2027 |
| Term 2 | School reopens | Wed 6 Jan 2027 |
| Term 2 | Quran & Arabic exams | Mon 25 – Fri 29 Jan 2027 |
| Term 2 | Bank holiday (Feb) | Mon 1 Feb 2027 |
| Term 2 | "Welcome Ramadan" | Mon 1 Feb 2027 — **VERIFY**: inconsistent with the school's own March Eid break and with the Hijri calendar; confirm against the actual Ramadan 2027 dates |
| Term 2 | Mid-term (spring) break | Thu 18 & Fri 19 Feb 2027 |
| Term 2 | Ramadan & Eid al-Fitr break | 1 – 10 Mar 2027 (**VERIFY lunar dates**) |
| Term 2 | Eid party | Thu 11 Mar 2027 |
| Term 2 | Bank holiday (St Patrick's) | Wed 17 Mar 2027 |
| Term 2 | Bank holiday (Easter Monday) | Mon 29 Mar 2027 |
| Term 3 | Bank holiday (May) | Mon 3 May 2027 |
| Term 3 | Hajj event | Mon 10 May 2027 |
| Term 3 | Eid al-Adha holiday | Mon 17 May 2027 |
| Term 3 | Eid party | Tue 18 May 2027 |
| Term 3 | Bank holiday (June) | Mon 7 Jun 2027 |
| Term 3 | Quran exams | Tue 8 – Fri 11 Jun 2027 |
| Term 3 | Arabic exams | Mon 14 – Fri 18 Jun 2027 |
| Term 3 | Graduation day | Thu 17 Jun 2027 |
| Term 3 | Second Parent/Teacher Meeting | Mon 28 Jun 2027 |
| Term 3 | Last day of school | Tue 30 Jun 2027 |

Term boundaries (where Term 2 ends / Term 3 begins) are not labelled explicitly in the PDF — **Office Admin to confirm**. Islamic-event dates need sign-off against the Hijri calendar before publishing (claims discipline).

### 8.2 Calendar page current state

`school-calendar.html` contains **no text at all** — the dump is the "Your browser does not support viewing this document. Click here to download the document." Weebly viewer fallback around the live PDF embed (`/uploads/6/9/6/0/6960937/school-year-calendar__2026_-2027.pdf`). Zero crawlable dates; nothing for Google or screen readers.

### 8.3 ICS / native-table plan

1. Re-host the PDF locally at `/calendar/school-year-calendar-2026-27.pdf` (the Weebly CDN 404s on decommission).
2. Render the table above as the native HTML source of truth on `/calendar-news/` (Astro data file / D1 `events` rows), with per-event "Add to calendar" (generated `.ics` one-offs).
3. Publish a full-year ICS feed (served from a Pages Function reading D1) and sync **passively** to Google Calendar via `GOOGLE_CALENDAR_ICS_URL` (already scaffolded, server-side only; secret address never exposed); cache `CALENDAR_CACHE_TTL_SECONDS=900`.
4. Admin updates dates via WhatsApp command / `/admin` portal; the same `events` data feeds the News & Events cards (§5) — one source, two views.
5. Fix the header typo and name word order when the PDF is re-exported.

---

## 9. Media & photo-consent register

### 9.1 Classification summary (85 files in `migration-archive/images/`)

| Class | Count | Consent review required? | Migrate? |
|---|---|---|---|
| School logo (`1437933771.png`) | 1 | No | Yes (request hi-res/vector) |
| News/event photos, no identifiable people (`presents1.jpg`, `8919156.jpg`) | 2 | Verify context/date, no persons | Tier B — after verification |
| Children/identifiable-person images (`4thclass2_orig.png`, `9391227.png`) | 2 | **Yes — written parental consent (blocker 3)** | Tier A — quarantined |
| Stale marketing graphic (2018 enrolment flyer screenshot) | 1 | No (but obsolete) | Tier C — blocked |
| Certificate scans (6 documents; 12 files incl. `_orig` pairs) | 12 files | Privacy redaction of personal contact fields first | Tier C until §3.9–11 cleared |
| Policy document scans (medicines 8, attendance 3, healthy eating 2, ethos 1, conduct 1, parking 1) | 16 | Blank appendix forms carry no student data | Re-typeset (§6.3); keep originals gitignored |
| Weebly theme stock (banner/main-bg/ribbons/social-icons etc.) | 18 | n/a | Never — not school IP, licence does not transfer |
| Homepage-slideshow photos (JS-config `images:[…]`, archived 2026-12-11; 34 entries, 1 already counted above) | 33 | 3 with distant figures: **written consent**; 30 no-people: approval-log rationale (§9.5) | Quarantined until logged; 27 usable candidates |
| Tiny theme textures skipped at download | ~8 | n/a | Never — not part of the 85 |

**Reconciliation (85 files):** 1 + 5 + 12 + 16 + 18 + 33 = 85 — matches `images_downloaded: 85` in `scraped-content.json` (news/photos class = 2 no-people + 2 identifiable + 1 stale flyer).

Reviewed visually: 39 of the original 52 files; the 33 newly archived slideshow images are classified in §9.5. `events--pictures.html` contains **zero images** — the real gallery inventory is the homepage slideshow (34 images, now archived) plus photos inside `slides-1V2-rQp0_SgK.pdf` (22 embedded images), `_our_100th_day_of_school.docx` and `doodle_4_google_competition.docx`; **extract the deck/DOCX photos and run the consent review over every embedded photo before choosing new-site imagery.** Every policy scan and the 2018 flyer carry the old letterhead phone (masked `086 153 12xx`) vs the site's `086 881 2894` — contact verification item.

### 9.2 Certificate identification table

| File(s) | Document | Issuer | Issued to | Dates | Status |
|---|---|---|---|---|---|
| `img-3724_1(_orig).jpg` | Fire Extinguisher Certificate (23-unit schedule) | PROSafe Security Systems Ltd (Rush, Co Dublin) | Dawah Community Centre, Warrenstown Hse | service 26.08.2016; due 26.08.2017 | **EXPIRED — blocker 9/10**; contact name/personal email visible → redact |
| `img-3725_1(_orig).jpg` | Fire Equipment Certificate (IS 291) | PROSafe Security Systems Ltd | Dawah Community Centre | service 26.08.2016; expiry 26.08.2017 | **EXPIRED — blocker 9/10** |
| `6204686(_orig).png` | Extinguisher Service Certificate #26082 (19 units) | AQUA Fire Prevention Ltd (Dublin 24, FIAI) | Blanchardstown Mosque & Community Centre | 05.02.2015; due 01.02.2016 | **EXPIRED — blocker 9/10** |
| `2031594(_orig).png` | Fire Equipment Certificate (IS 291) | AQUA Fire Prevention Ltd | Blanchardstown Mosque & Community Centre | Feb 2015; expiry Feb 2016 | **EXPIRED — blocker 9/10** |
| `646872(_orig).png` | Fire Alarm Periodic Inspection & Test (IS 3218:2009) | ATA Security Ltd (brand absorbed by BSEC) | Warrenstown House (handwritten) | no test date visible | **UNVERIFIABLE — blocker 11** |
| `2724837(_orig).png` | Intruder Alarm Installation & Test (IS EN 50131-1:2006) | ATA Security Ltd | Warrenstown House | install handwritten 30/08/2000 (standard era suggests ~2006) | **UNVERIFIABLE / ~20 yrs — blocker 11** |

Completeness gap: the plural "Certifications" page contains **no public-liability insurance, no charity/CRA registration and no statutory inspection evidence**. **Board decides** what the new Governance/Safety section evidences; request current insurance certificate + charity number, or drop certification claims entirely (claims discipline).

### 9.3 Quarantine list (consent or rights required — never publish as-is)

- `4thclass2_orig.png` — pupils in a line on the playground with one adult; children identifiable → written parental consent + adult consent, or do not publish.
- `9391227.png` — screenshot of a 2016 Irish Times article (journalist byline, staff-photographer credit, staff named in caption, pupils visible): **third-party copyright + privacy — Tier C regardless of consent**; replace with a link to the live article (verify URL) and at most a short attributed quote.
- 34-image homepage slideshow (fully archived 2026-12-11; autoplay must be disabled on migration) + any photos extracted from slides/DOCX decks → Tier A pending consent register.
- Certificate scans `img-3724/3725`, `6204686`, `2031594`, `646872`, `2724837` → redact personal contacts, resolve blockers 9–11 first.
- 2018 enrolment flyer → rebuild as a 2026/2027 graphic with verified contacts.
- All `/files/theme/*` assets → do not migrate (licence).

### 9.4 Usable assets

- `1437933771.png` — green tree-and-open-book logo ("SHAHEEDA ZAINAB / Independent Muslim School"); **request vector/high-res original**; logo wording lacks "Primary" — reconcile against legal name; regenerate favicon + og:image set from it.
- `presents1.jpg` — classroom table of wrapped gifts/books, no people (Tier B; verify news context before reuse).
- `8919156.jpg` — exterior window with coloured letters spelling the school name, no people (Tier B; modest resolution).

### 9.5 Homepage-slideshow classification (33 newly archived images — visual review 2026-12-11)

All 34 slideshow images (Weebly JS config `images:[…]`, `autoplay:"1"`) are archived; 33 were new (`8919156.jpg` already classified above). **Every file stays quarantined until it has a complete `images-approved/APPROVAL_LOG.md` row.**

| File | Class | People visible | Consent required | Usable candidate | Notes |
|---|---|---|---|---|---|
| `8125812.jpg` | interior | none | no | yes | classroom window display, craft materials |
| `6972439.jpg` | interior | none | no | yes | book shelves with subject labels |
| `3165298.jpg` | interior | none | no | yes | globe and stationery by window |
| `1974446.jpg` | interior | none | no | yes | resource storage shelves |
| `1803808.jpg` | graphic-artwork | none | no | **no** | display board charts — possible third-party print |
| `8048976.jpg` | interior | none | no | yes | children's artwork display + whiteboard, no people |
| `273575.jpg` | interior | none | no | yes | classroom shelves, craft materials |
| `6090181.jpg` | interior | none | no | yes | reading corner, beanbags and books |
| `6272340.jpg` | interior | none | no | yes | interactive whiteboard + projector |
| `3156817.jpg` | interior | none | no | yes* | door with word cards; framed calligraphy possibly third-party |
| `8205587.jpg` | interior | none | no | yes* | door with sight-word cards; flagged for print-rights check |
| `9769719.jpg` | grounds | none | no | yes | playground slides + basketball hoop |
| `1240731.jpg` | grounds | none | no | yes | schoolyard hoop and boundary wall |
| `1533792.jpg` | graphic-artwork | none | no | **no** | display board charts + drawing — possible third-party print |
| `7230797.jpg` | building-exterior | **distant figures** | **yes** | no | tiny unidentifiable figures at gate — treated as children |
| `1460693.jpg` | building-exterior | **distant figures** | **yes** | no | possible distant figures at frame edge |
| `6089692.jpg` | building-exterior | **distant figures** | **yes** | no | same grounds view, figures near gate |
| `6432985.jpg` | grounds | none | no | yes | basketball hoop against white wall |
| `7815711.jpg` | building-exterior | none | no | yes | playground equipment beside building |
| `2935072.jpg` | building-exterior | none | no | yes | playground slides beside building |
| `1010125.jpg` | building-exterior | none | no | yes | building with school-name sign |
| `733433.jpg` | building-exterior | none | no | yes | name sign + climbing frame |
| `2351252.jpg` | building-exterior | none | no | yes | wide yard, equipment, name sign |
| `2821137.jpg` | grounds | none | no | yes | grass area, picnic tables, trees |
| `2402084.jpg` | building-exterior | none | no | yes | yard with play equipment and tables |
| `9177464.jpg` | building-exterior | none | no | yes | yard, equipment, stone buildings |
| `4086867.jpg` | grounds | none | no | yes | field with picnic tables and sheds |
| `5085499.jpg` | building-exterior | none | no | yes | main building exterior with lawn |
| `1773685.jpg` | street-view | indeterminate specks | verify | **no** | street signboard and cars — excluded pending clarity |
| `879149.jpg` | grounds | none | no | yes | roadside grass and trees, distant buildings |
| `9918894.jpg` | grounds | none | no | yes | lane beside grounds, fencing, postbox |
| `6624852.jpg` | building-exterior | none | no | yes | field with goalposts and building |
| `7076880.jpg` | building-exterior | none | no | yes | driveway, buildings, parked cars on grounds |

**Summary:** 3 images show tiny unidentifiable distant figures (treated as children → written consent or exclude). 30 show no people; **27 are usable candidates** (buildings/grounds/interiors — approvable via the "no-identifiable-persons" rationale in the approval log, no child consent needed). 4 contain possibly third-party printed charts/calligraphy (`1803808`, `1533792`, `3156817`, `8205587` — *verify print rights before reuse). 1 street view excluded (indeterminate specks). **No readable personal data and no press screenshots in any of the 33.** Legible school-name signs are institutional identity, not personal data.

---

## 10. Technical, SEO & legacy redirects

### 10.1 Full 301 redirect map (ship as Cloudflare Pages `_redirects` at go-live)

| Legacy URL | New path | Status | Notes |
|---|---|---|---|
| `/` | `/` | keep | |
| `/index.html` | `/` | 301 | byte-duplicate; dedupe |
| `/about.html` | `/about/` | 301 | |
| `/ethos-statement.html` | `/about/#ethos` | 301 | merge into About narrative (re-typeset from scan) |
| `/staff--curriculum.html` | `/about/#curriculum` | 301 | deck 401-blocked/uncaptured; rebuild natively |
| `/saftey-certifications.html` | `/policies/safety-certifications/` | 301 | typo slug corrected (blocker 14); sits under Policies & Safeguarding per target IA |
| `/application.html` | `/admissions/` | 301 | |
| `/primary_application.html` | `/admissions/#primary` | 301 | replace Google Form with native form |
| `/secondary_application.html` | `/admissions/#secondary` | 301 | replace Google Form; pathway VERIFY (§7.3) |
| `/policies.html` | `/policies/` | 301 | index page |
| `/child-protection.html` | `/policies/child-protection/` | 301 | |
| `/anti-bullying-policy.html` | `/policies/anti-bullying/` | 301 | |
| `/administration-of-medicines-policy.html` | `/policies/administration-of-medicines/` | 301 | |
| `/attendance-and-absence-policy.html` | `/policies/attendance-and-absence/` | 301 | |
| `/healthy-eating-policy.html` | `/policies/healthy-eating/` | 301 | |
| `/code-of-behaviour.html` | `/policies/code-of-behaviour/` | 301 | Irish spelling kept |
| `/code-of-conduct-for-parents.html` | `/policies/code-of-conduct-for-parents/` | 301 | orphan page — surface in index |
| `/complaint-procedure.html` | `/policies/complaint-procedure/` | 301 | |
| `/school-uniform.html` | `/policies/school-uniform/` | 301 | add to policies index |
| `/car-parking.html` | `/policies/car-parking/` | 301 | orphan page — surface in index |
| `/school-calendar.html` | `/calendar-news/#calendar` | 301 | hosts current 2026-2027 PDF; re-host file |
| `/blog--news.html` | `/calendar-news/` | 301 | page empty of real content |
| `/announcements.html` | `/calendar-news/` | 301 | page empty |
| `/events--pictures.html` | `/calendar-news/#events` | 301 | gallery sub-nav page |
| `/100-days-of-school.html` | `/calendar-news/100-days-of-school/` | 301 | DOCX embed only; revive as post or 301 to /calendar-news/ |
| `/google-doodle.html` | `/calendar-news/` | 301 | novelty DOCX embed; recommend drop/noindex |
| `/links.html` | `/` | 301 | empty — zero outbound links |
| `/feedback.html` | `/contact/#feedback` | 301 | contains typo email + Google Form |
| `/contact--location.html` | `/contact/` | 301 | replace Weebly map iframe |

**Policy: policies get permanent `/policies/<slug>/` pages, not `#` anchors** — deep-linkable from WhatsApp broadcasts, own title/OG/canonical each, survives future IA moves; `/policies/` is the jump-table index. Also fix: policies index currently **omits** uniform, conduct and parking pages (last two are orphans with zero inbound links anywhere in the crawl) and mixes page-links with direct file-links — give every policy an HTML page + attached PDF, listed under categories.

### 10.2 SEO & accessibility gaps (legacy baseline — none may be inherited)

| Gap | Measured | Fix in Phase 2 |
|---|---|---|
| Viewport meta | **0 of 28 pages** (renders desktop-scaled on phones) | `<meta name="viewport" …>` + responsive images; Lighthouse mobile audit pre-launch |
| `<h1>` | 0 pages (headings start at h2) | exactly one H1 per page |
| Meta description | only 1 page (`index.html`); og:description on 27 | unique 150–160 char descriptions on every page |
| Canonical / og:type / twitter cards | 0 pages | canonical + og:type + `twitter:card` per page |
| Favicon | never declared | favicon set + apple-touch-icon |
| sitemap.xml / robots.txt | not archived | ship both; fresh Search Console property + **new** site-verification (old token `WqXd…` masked — bound to Weebly property); submit sitemap |
| Thin crawlable content | policy image pages 287–391 chars; index 1,455; about 1,881; staff 3,587; `links`/`announcements`/`blog--news` empty | re-author as HTML (§6.3); drop empty pages (redirect, don't recreate) |
| Alt text | 34 of 82 `<img>` lack alt; certifications page 7 of 8; `alt='og:image'` junk; 4× og:image on one page | descriptive alt on every content image (student-free where possible); exactly one branded og:image per page (post-consent) |
| Weak titles | "Primary School", "Secondary School", "Google Doodle", "Links", "Saftey Certifications … (typo in SERP)", "… - Home" | retitle e.g. "Primary School Application 2026/27 – Shaheeda Zainab…" |

### 10.3 Branding/scripts to remove (all site-wide on 28/28 pages)

- Universal Analytics `UA-52858537-2` via deprecated `analytics.js` — collects nothing since the 2023 sunset; replace with privacy-friendly analytics (Cloudflare Web Analytics / Plausible).
- "Powered by … Get Started" footer → `weebly.com/signup` — remove.
- `editmysite.com` theme CSS/JS (fancybox, slideshow) — remove; all `/uploads/6/9/6/0/6960937/…` image/document URLs 404 on Weebly decommission → re-host into `/public` **only** consent-cleared images (from `images-approved/`) and scrubbed/verified documents — never the raw 85-image archive (§2.3–2.4).
- Old `google-site-verification` token — do not carry over.

### 10.4 Embed replacement plan

| Embed | Page | State | Replacement |
|---|---|---|---|
| Google Slides `1V2-rQp0…` ("about" deck) | `/about.html` | captured as PDF | native HTML sections or hosted-PDF link |
| Google Slides `1A8zHwvybEeK…` ("School Vision/Mission") | `/staff--curriculum.html` | **NOT captured — `/pub` fetch returned a 297-byte German "enable JavaScript" stub (401-blocked)** | **URGENT: request owner access and manually export PDF + HTML before content is lost**; otherwise rebuild vision/curriculum as native `/about/` sections |
| Google Form `19m3mrwv…` (primary) | `/primary_application.html` | unlisted-format URL | native form + Turnstile (§7.4); Google only as interim |
| Google Form `1FAIpQLSdgnd…` (secondary) | `/secondary_application.html` | published URL | native form; pathway VERIFY first |
| Google Form `1IXLFCN…` (feedback) | `/feedback.html` | unlisted-format URL | native form + honeypot/Turnstile |
| Weebly `generateMap.php` iframe | `/contact--location.html` | dies with host | static map image (Mapbox/Google Static) + "Open in Google Maps" link at lat 53.4025765, lng −6.3776558; **obtain and publish the Eircode (absent everywhere — VERIFY)** |

GDPR note: every Google Forms/Slides/Maps iframe sets third-party cookies — for an Irish primary school, self-hosted forms + Turnstile is the compliant replacement. Email exposure: Cloudflare email-decode was active on 3 pages (index, feedback, contact); publish `info@szainabschool.com` via a Turnstile-protected contact form rather than a bare mailto; keep obfuscation on Pages if any mailto remains; **never migrate the typo address**.

### 10.5 Founding-article sensitivity flag

`/blog--news.html` contains the **only genuine external link in the entire crawl**: an independent.ie article about the father of a family bereaved in a fire planning the school in their memory — wrapped on a bare image anchor with **empty link text over insecure `http://`**. This is sensitive bereavement content tied to the school's founding story and would transfer to the new homepage/news feed if migrated blindly. **Owner: Principal + Board — verify family permission and editorial sensitivity before republishing or even linking; if kept: https:// URL, descriptive anchor text, `rel="noopener"`.** (Confirmed: no Aladdin portal or any other external domain exists in the crawl besides Weebly/Google assets.)

---

## 11. Human verification checklist (consolidated, pre-go-live)

Owners: **P** = Principal, **OA** = Office Admin, **WM** = Web Maintainer, **B** = Board of Management.

1. **P/OA** — Confirm 2026/27 admissions status (open/waitlist/closed) and intake dates; set `ADMISSIONS_STATUS` + `ACADEMIC_YEAR` in D1; retire the 2023/24 banner everywhere. (B1)
2. **P** — Approve replacement for the "2023-2024 Intake News" homepage block with a dated news card. (B2)
3. **P/B** — Photo consent register: written parental consent per people-bearing image (3 slideshow exteriors with distant figures, `4thclass2_orig.png`, all extracted gallery/deck photos), or exclude; approve the 27 no-people slideshow candidates + Tier-B images (`presents1.jpg`, `8919156.jpg`) via the approval log; verify third-party print rights on 4 display-board images; disable slideshow autoplay. (B3, §9.3, §9.5)
4. **WM** — Replace typo email `info@szainabchool.com` with `info@szainabschool.com` in page copy + meta; add domain-match CI check. (B4)
5. **B** — Verify current Principal/DLP, Deputy DLP, Chairperson (roles + signed PDFs; personal contacts stay off the website); complete the DLP checklist §6.2. (B5–B8)
6. **B/OA** — Obtain current fire extinguisher + alarm certificates (2026/27); verify legal relationship of the entities named on old certs; redact personal contact fields in any scan ever republished. (B9–B11)
7. **OA** — Confirm which phone is canonical (`086 881 2894` assumed) and whether the old letterhead number (masked, §6.3) is a delisted personal mobile; remove it from all re-typesets. Also confirm and republish the actual office phone hours (legacy copy says "school hours only", §6.3) — store them in D1 `site_config` and show them on the contact page wherever the number appears.
8. **WM** — Re-typeset image-only policies + DOCX-only pages per §6.3 with human proofread. (B12)
9. **WM** — Deploy `_redirects` with all 29 rules + canonicals **before** DNS cutover; test each 301. (B13–B14)
10. **OA** — Confirm actual "Secondary School" pathway status (partner/sister/planned/dormant). (B-§7.3)
11. **OA** — Confirm books fee (replace "€x" placeholder) and the 9-month plan figures (€15/€6 mismatches); confirm primary sibling/lump-sum discount policy; settle "Application" vs "Admission" fee naming.
12. **OA** — Clarify the fee-vs-waitlist process contradiction; define status labels shown to parents. (B-§7.1)
13. **OA/WM** — Export both Google Forms from the owner's account; diff per-field required flags (Sections 2–5 unrecoverable from crawl) against `data.forms`. (B-§7.1)
14. **OA** — Ask the staff member named in form descriptions whether their personal mobile should be delisted; replace with office/WhatsApp Business contact in all copy and PDFs.
15. **P/B** — Sign off unverifiable claims: founding/operations year 2014; "Dublin's first" vs "Ireland's first" Muslim school superlative (check DES patron/roll register; use ONE form site-wide); "affordable fee" (publish a fee schedule or remove); equality wording reviewed against Equal Status Act/intake policy; publish registration number (roll no 10268A known) in footer.
16. **OA** — Verify Education-Welfare-Board PPSN statement in form helper text (legal accuracy) and reword accordingly.
17. **P** — Staff page: confirm 2026/27 postholders for all 7 entries (2 have no bio; one bio is largely unreadable and must be rewritten with the postholder); obtain written staff publication consent; rewrite first-person/relative-date bios into role records.
18. **B/P** — Approve the compiled curriculum list (Irish National Curriculum + Quran/Hadith/Tawheed/ethics/Arabic/Tajweed, departments, sports/extras) — page titled "Staff & Curriculum" currently has no curriculum content.
19. **P** — Sign off canonical ethos string (resolve "with/within" drift) and the rewritten ethos para 2; verify current DES/patron ethos declaration.
20. **WM** — Recover the uncaptured Slides deck `1A8zHwvybEeK` (owner access, manual export) before content loss. (§10.4)
21. **B/OA** — Extract photos from `slides-1V2-rQp0_SgK.pdf` + the two event DOCX files; complete the real photo inventory, then consent-review (§9).
22. **WM** — Redact/scrub personal data in `documents/` + `documents-text/`, then board-verify before re-admitting them to Git tracking (currently gitignored; §2.3).
23. **WM** — Fix calendar PDF: name word order, "Raman dan" typo, Islamic-event dates against the Hijri calendar; publish native table + ICS (§8).
24. **WM** — Ship viewport, H1s, unique titles/descriptions/canonicals, single og:image + alt text, favicon set, sitemap, robots, Turnstile forms, fresh Search Console verification; no UA tag / Weebly footer / editmysite assets. (§10.2–10.3)
25. **P/B** — Founding-article decision: family permission + sensitivity review before linking the independent.ie piece; if kept, https + anchor text + `rel="noopener"`. (§10.5)
26. **OA** — Obtain and publish the school Eircode; add Pat/roll registration number to footer.
27. **B** — House style decision: legal name order ("Muslim Independent" vs variants) and acronym (**SZIMPS** per 2023 statement vs **SZMIPS** per anti-bullying doc) applied across template + all policy PDFs.
28. **B** — Annual-review policy: signed/dated versions or "last reviewed <date>" metadata for every policy; diarise reviews in the admin backend.
29. **WM** — Create `migration-archive/images-approved/` at Phase-2 start, tracked and seeded with an empty per-file approval-log template (§2.4); wire the build allow-list so only files with a completed approval-log entry compile into the Astro site.

---

## 12. Proposed repository tree & IA mapping

### 12.1 Phase 2–4 directory tree

```
szs/
├── src/
│   ├── layouts/                 # Base.astro (viewport, canonical, og, single H1 slot)
│   ├── components/              # AdmissionsStatusCard, PolicyCard, NewsCard, CalendarTable, SafetyCertGallery
│   ├── pages/
│   │   ├── index.astro          # Home
│   │   ├── about/index.astro    # 1 About & Curriculum (ethos, vision/mission/aims, curriculum, staff)
│   │   ├── admissions/index.astro   # 2 Admissions (status card, fees, FAQ, forms)
│   │   ├── calendar-news/index.astro # 3 Calendar & News (term dates, ICS, news feed)
│   │   ├── policies/[slug].astro    # 4 Policies & Safeguarding (per-slug pages incl. safety-certifications)
│   │   └── contact/index.astro      # 5 Contact & Location (+ #feedback)
│   ├── data/                    # site.config.ts (ACADEMIC_YEAR etc.), term-dates.json, curriculum.json
│   └── styles/                  # Tailwind
├── functions/                   # Phase 3 — Pages Functions: WhatsApp webhook, admin API, ICS feed, contact/feedback POST (Turnstile + validation)
├── migrations/                  # Phase 3 — D1: site_config, admissions_status, news_items, events, staff, policies(+last_reviewed), media_approvals, form_submissions, consent_log
├── public/
│   ├── _redirects               # 29×301 rules from §10.1
│   ├── robots.txt, sitemap.xml, favicon set, og-default.png
│   └── documents/               # scrubbed/re-typeset policy PDFs only (§2.3)
├── scripts/                     # scrape-weebly.py, migrate-content.py (corrections register §4), consent-check pre-commit hook
├── migration-archive/           # scraped source of truth (images/ + raw-html/ gitignored; images-approved/ tracked post-approval)
├── MIGRATION_AUDIT.md           # this file
├── DEPLOYMENT.md                # Phase 4 — Cloudflare + DNS + Meta WhatsApp setup
├── ADMIN_QUICKSTART_GUIDE.md    # Phase 4 — jargon-free staff cheat sheet
└── .env.example                 # already seeds ACADEMIC_YEAR / ADMISSIONS_STATUS / D1+R2+Turnstile vars
```

DNS plan for szainabschool.com: apex + www → Cloudflare Pages, 301 www↔apex to one origin.

### 12.2 Legacy page → new IA section mapping (6-section summary)

| New section | Absorbs legacy pages |
|---|---|
| Home | index (banner/news/slideshow replaced by config-driven + consent-cleared cards) |
| About & Curriculum | about, ethos-statement, staff--curriculum |
| Admissions | application, primary_application, secondary_application → native forms |
| Calendar & News | school-calendar, blog--news, announcements, events--pictures, 100-days-of-school, google-doodle (drop) |
| Policies & Safeguarding | policies + 10 policy pages (incl. orphans conduct/car-parking and unlisted uniform) + saftey-certifications → /policies/safety-certifications/ |
| Contact & Location | contact--location, feedback → map rebuild, Turnstile form |
| (no mapping) | links → 301 to / (empty); index.html duplicate → 301 |

---

*Provenance: generated 2026-12-11 from the legacy-site crawl by `scripts/scrape-weebly.py` (29 URLs, 0 broken links) + multi-agent domain audit (core copy/ethos, admissions & forms, policies & safeguarding, media & photo consent, technical/SEO/redirects) with calendar term-dates re-extracted from the archived 2026/2027 PDF during synthesis; 95 findings consolidated into this register.*
