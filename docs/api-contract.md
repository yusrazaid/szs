# API contract — frontend ⇄ Pages Functions (Phase 2/3 boundary)

All endpoints live in `/functions/api/*` (Cloudflare Pages Functions, D1 `DB` + R2 `MEDIA` bindings).
Frontend pages are **static Astro** and hydrate these endpoints client-side; every page MUST render a
sensible static fallback when an endpoint is absent (e.g. `astro dev` without wrangler).
JSON only unless noted. Errors: `{ "error": "human-readable message" }` with 4xx/5xx status.

## GET /api/alert
Active homepage notice (WhatsApp `ALERT:` / `CLEAR ALERT`, or /admin Live Alert tab).
```json
{ "id": "a1b2c3", "active": true, "severity": "info|reminder|urgent",
  "message": "School closed tomorrow (snow).", "expiresAt": "2026-12-12T17:00:00Z" }
```
Inactive → `{ "active": false }`. Cache: `no-store` (urgent alerts must be immediate).
`urgent` renders role="alert" red banner; dismissal is per-session keyed by `id`.

## GET /api/config
Live operational config (D1 `site_config`, single row). WhatsApp `ADMISSIONS: OPEN 2026/2027` etc.
```json
{ "academicYear": "2026/2027", "admissionsStatus": "open|waitlist|closed",
  "admissionsYear": "2026/2027", "intakeOpenDate": "2026-11-01", "intakeCloseDate": "2027-02-28",
  "officeHours": "Mon–Fri 08:30–14:30", "turnstileSiteKey": "0x4AAAA…" }
```
Cache: 60s. Frontend falls back to `src/data/site.config.ts` `defaults`.

## GET /api/news?limit=6&category=<optional>
Published news (WhatsApp `NEWS:` + PUBLISH, or /admin). Only `published=1` rows, newest first.
```json
{ "items": [ { "id": 12, "slug": "toy-donation", "title": "…", "body": "plain text, paragraphs \n\n",
  "category": "news|event|announcement", "publishedAt": "2026-12-11T10:00:00Z",
  "imageUrl": "/media/news/…webp", "imageAlt": "…" } ] }
```
`imageUrl` null when no photo. Images are EXIF-stripped WebP in R2, served via `/media/*` function.
Cache: 60s. Empty state: friendly "no news yet" card (never undated legacy items).

## GET /api/events
Term dates & events: D1 `events` rows (seeded from `src/data/term-dates.json`) merged with the
cached Google Calendar ICS feed (Channel C). Shape matches term-dates.json `events[]`:
```json
{ "academicYear": "2026/2027", "events": [ { "id": "t1-first-day", "term": 1, "title": "…",
  "start": "2026-08-31", "end": "2026-08-31", "type": "term|break|holiday|exam|event|meeting",
  "time": "11:15–11:45", "verify": false, "source": "calendar|google" } ] }
```
Cache: 900s (`CALENDAR_CACHE_TTL_SECONDS`). Frontend falls back to the static JSON seed.

## GET /api/calendar.ics
Full-year ICS export (Content-Type `text/calendar; charset=utf-8`, Content-Disposition attachment).
Per-event ICS also available as `/api/calendar.ics?event=<id>`. Generated from the same events data.

## GET /api/policies
Runtime policy metadata overlay (D1 `policies`): merges over static `src/data/policies.ts`.
```json
{ "policies": [ { "slug": "anti-bullying", "pdf": "/media/policies/anti-bullying-2026.pdf",
  "lastReviewed": "2026-09-01", "status": "published" } ] }
```
Only slugs present here override the static registry (status→published enables Download).

## POST /api/contact
Enquiry/feedback form (Turnstile + honeypot). Forwards to `CONTACT_FORWARD_EMAIL` via email provider.
```json
// request
{ "name": "…", "email": "…", "phone": "optional", "topic": "enquiry|feedback",
  "message": "…", "cfTurnstileResponse": "…", "website": "" /* honeypot — must be empty */ }
// response 200
{ "ok": true, "reference": "SZS-2026-0001" }
// response 400
{ "error": "…", "fields": { "email": "invalid" } }
```
Rate limit: 5/hour/IP (D1 or Turnstile). Never echo secrets.

## POST /api/forms/application
Native admissions application (primary/secondary). Multi-step payload:
```json
{ "pathway": "primary|secondary", "academicYear": "2026/2027",
  "student": { "name": "…", "dob": "2019-05-01", "gender": "…", "classApplyingFor": "junior-infants|…|6th" },
  "parents": [ { "name": "…", "relationship": "…", "email": "…", "phone": "…", "occupation": "…", "nationality": "…" } ],
  "address": "…", "homeLanguages": "…",
  "previousEducation": "…", "emergencyContacts": "…",
  "medical": { "share": true, "details": "…" },
  "consent": { "privacyNotice": true, "dataProcessing": true, "photoPolicy": "yes|no" },
  "declaration": { "fullName": "…", "agreed": true },
  "cfTurnstileResponse": "…", "website": "" }
```
Response: `{ "ok": true, "reference": "APP-2026-0001", "nextStep": "The office will contact you…" }`.
PPSN is NOT collected at enquiry stage (data minimisation, audit §7.4). Stored in D1
`form_submissions` (access-controlled), never emailed in full.

## /media/* (R2)
`GET /media/<key>` streams R2 objects with immutable cache headers (keys are content-hashed).
Only whitelisted prefixes: `news/`, `policies/`, `gallery/`. Uploads are EXIF-stripped server-side.

## Admin (Channel B) — /admin/* (magic-link session; optional Cloudflare Access edge gate)
App-level auth is always the HMAC-signed session cookie; Access headers are never trusted.
`GET /admin/api/me`, `GET/POST /admin/api/alert`, `GET/POST /admin/api/news`,
`GET/POST /admin/api/policies`, `GET/POST /admin/api/config`, `GET /admin/api/audit`,
`GET/POST/DELETE /admin/api/admins` (WhatsApp allowlist). All require admin session; CSRF token on mutations.

## WhatsApp webhook (Channel A) — POST /api/webhooks/whatsapp
Meta Cloud API. Verifies `X-Hub-Signature-256` (HMAC-SHA256 of raw body with `WHATSAPP_APP_SECRET`).
GET variant handles Meta's hub.challenge verification. Allowlist: `ALLOWED_ADMINS` (E.164).
Commands: ALERT / CLEAR ALERT / NEWS / POLICY / ADMISSIONS / STATUS / UNDO / PUBLISH / EDIT / CANCEL.
Human-in-the-loop: drafts stored in D1 `drafts`; nothing publishes before PUBLISH.
