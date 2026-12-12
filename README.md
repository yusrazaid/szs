# szs — Shaheeda Zainab Muslim Independent Primary School

Modern website + self-managed "WhatsApp-first" content backend for
**Shaheeda Zainab Muslim Independent Primary School**, Blanchardstown, Dublin 15, Ireland.

- **Live site (target):** https://szainabschool.com — preview hosting on **Vercel** (`szs` project under `zaidabbasi-6309`; DNS cutover steps in `DEPLOYMENT.md`)
- **Legacy site (migration source, left untouched):** https://szainabschool.weebly.com/
- **Hosting:** Vercel (`vercel.json` static hosting + security headers + 301 redirects) → Cloudflare Pages + Functions / D1 / R2 for the live WhatsApp/admin backend (free plan; see `DEPLOYMENT.md`)
- **Admin channels:** WhatsApp bot (Meta Cloud API) → `/admin` mobile portal → passive Google Calendar sync

## Repository status

| Phase | Scope | Status |
|-------|-------|--------|
| 1 | Repo init, Weebly scrape & content audit (`MIGRATION_AUDIT.md`) | ✅ complete (2026-12-11) |
| 2 | Astro + Tailwind frontend (WCAG 2.1 AA, 6-section IA, 20 pages + `.ics` exports) | ✅ complete — build green |
| 3 | WhatsApp webhook worker, `/admin` portal, calendar sync (D1 + R2) | ✅ complete — 80/80 unit tests |
| 4 | Production readiness, redirects, `DEPLOYMENT.md`, `ADMIN_QUICKSTART_GUIDE.md` | ✅ complete — go-live gated on audit §11 checklist |

## Repository map

```
szs/
├── scripts/                  # scrape-weebly.py (stdlib-only crawler) + build helpers
├── migration-archive/        # scraped source of truth
│   ├── scraped-content.json  # structured content dump (tracked)
│   ├── documents/            # policy PDFs/DOCX, calendar (GITIGNORED — personal-data scrub pending, audit §2.3)
│   ├── documents-text/       # DOCX→text extractions (GITIGNORED — same scrub gate)
│   ├── text/                 # per-page plain-text dumps (tracked; personal contacts masked)
│   ├── images/               # raw scraped images (GITIGNORED — safeguarding review)
│   ├── raw-html/             # raw HTML snapshots (GITIGNORED)
│   └── images-approved/      # consent-verified images cleared for publishing
├── MIGRATION_AUDIT.md        # content audit: typos, stale dates, broken embeds, review flags
├── src/                      # Astro frontend: 6-section IA, admin portal shell
├── functions/                # Cloudflare Pages Functions: WhatsApp webhook, admin API, calendar, forms
├── migrations/               # D1 SQL migrations (schema + verified 2026/27 term-date seed)
├── worker/                   # optional cron worker: Google Calendar pre-warm sync
├── worker-tests/             # Vitest: signatures, parsing, EXIF stripping, ICS, allowlists
├── docs/api-contract.md      # frontend ⇄ backend endpoint contract
├── public/                   # static assets, _redirects (29×301), robots, sitemap, brand icons
├── DEPLOYMENT.md             # Cloudflare + DNS + Meta WhatsApp setup (Phase 4)
├── ADMIN_QUICKSTART_GUIDE.md # 1-page jargon-free staff cheat sheet (Phase 4)
└── .env.example              # all required environment variables (no secrets)
```

## Privacy & safeguarding

This repository is **public**. Raw scraped images are gitignored until a human
verifies parental photo consent; only then are they copied to
`migration-archive/images-approved/` (per-file approval log). Policy
documents/extractions (`documents/`, `documents-text/`) are gitignored until
personal data (DLP personal contacts, postholder names) is redacted and
board-verified — see `MIGRATION_AUDIT.md` §2.3. Personal mobile numbers and
staff names in archived text are masked (crawler-enforced redactions).
Uploaded images are EXIF/GPS-stripped in the Worker before storage. No
secrets are ever committed — see `.env.example`.

## Commands

```bash
# Re-run the legacy-site crawl (Python 3.10+, stdlib only)
python3 scripts/scrape-weebly.py

# Frontend (Phase 2+)
npm install
npm run dev        # local dev
npm run build      # static build → dist/

# Backend local dev (Phase 3+)
npx wrangler pages dev dist --d1 DB=szs-db --r2 MEDIA=szs-media
```

## Verification

- Scrape integrity: `migration-archive/crawl-log.txt` + `scraped-content.json` stats (29 pages / 85 images / 12 docs / 0 broken)
- Frontend: `npm run build` → 20 pages, zero errors; `npm run check` → 0 type errors
- Backend: `npm test` → 48/48 (HMAC signatures, command + expiry parsing, EXIF stripping, ICS round-trip, allowlists)
- CI: Cloudflare Pages Git integration (preview per PR, production on `main`). Optional GitHub Actions CI (tests + build + privacy gate) ships as `docs/github-actions-ci.yml` — enable instructions in its header
- Go-live gate: `MIGRATION_AUDIT.md` §11 human verification checklist (safeguarding, consent, certificates)
