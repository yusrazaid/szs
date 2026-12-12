# Image approval log — `migration-archive/images-approved/`

Only files with a **complete row** below may be copied into `images-approved/`
and built into the public site. Default state of every raw scraped image:
**QUARANTINED** (see `MIGRATION_AUDIT.md` §2.4 and §9).

| Filename | Purpose / placement | Consent basis (written parental consent ref + date / staff consent / no-identifiable-persons rationale) | Approver (role) | Review date | Tier |
|---|---|---|---|---|---|
| school-logo.png | Site header, footer, /admin, 404, social OG card & icons | Institutional school emblem (tree & open book) — zero identifiable persons; supplied & approved by School Admin (2026-12-12) | School Admin | 2026-12-12 | Tier B |
| school-emblem.png | Header, footer, /admin, favicons & social OG emblem card | Derived emblem crop of approved school-logo.png — zero identifiable persons | School Admin | 2026-12-12 | Tier B |

## Rules

- **Identifiable children:** written parental consent per child, referenced here
  (consent documents themselves are never published or committed).
- **Staff photos:** written staff publication consent.
- **Third-party press screenshots** (e.g. `9391227.png`): never publish (Tier C) —
  link to the original article with permission instead.
- **Weebly theme stock** (`/files/theme/*`): never publish — licence does not transfer.
- **Certificate scans:** redact personal contact fields and resolve audit
  blockers 9–11 before any republication.
- **EXIF/GPS metadata** must be stripped before copying (the Phase-3 Worker does
  this automatically for uploads; strip manually for archive copies).
- Right of withdrawal: if consent is withdrawn, remove the file from
  `images-approved/`, mark the row WITHDRAWN, and rebuild/redeploy.
