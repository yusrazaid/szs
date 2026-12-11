# szs — Shaheeda Zainab Muslim Independent Primary School

Modern website + self-managed "WhatsApp-first" content backend for
**Shaheeda Zainab Muslim Independent Primary School**, Blanchardstown, Dublin 15, Ireland.

- **Live site (target):** https://szainabschool.com
- **Legacy site (migration source):** https://szainabschool.weebly.com/
- **Hosting:** Cloudflare Pages (static Astro frontend) + Pages Functions / Workers (D1 + R2)
- **Admin channels:** WhatsApp bot (Meta Cloud API) → `/admin` mobile portal → passive Google Calendar sync

## Repository status

| Phase | Scope | Status |
|-------|-------|--------|
| 1 | Repo init, Weebly scrape & content audit (`MIGRATION_AUDIT.md`) | in progress |
| 2 | Astro + Tailwind frontend (WCAG 2.1 AA, 6-section IA) | planned |
| 3 | WhatsApp webhook worker, `/admin` portal, calendar sync | planned |
| 4 | Production readiness, redirects, `DEPLOYMENT.md`, `ADMIN_QUICKSTART_GUIDE.md` | planned |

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
├── src/                      # Astro frontend (Phase 2)
├── functions/                # Cloudflare Pages Functions: WhatsApp webhook, admin API, calendar (Phase 3)
├── migrations/               # D1 SQL migrations (Phase 3)
├── public/                   # static assets, _redirects, robots.txt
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
board-verified — see `MIGRATION_AUDIT.md` §2.3. Personal mobile numbers in
archived form text are masked. Uploaded images are EXIF/GPS-stripped in the
Worker before storage. No secrets are ever committed — see `.env.example`.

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

- Scrape integrity: `migration-archive/crawl-log.txt` + `scraped-content.json` stats
- Frontend: `npm run build` (zero errors), Lighthouse/axe checks
- Backend: `npm test` (Vitest unit tests for parsing, allowlist, signature verification)
