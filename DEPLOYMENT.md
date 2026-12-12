# DEPLOYMENT.md — szainabschool.com on Cloudflare

Step-by-step for the web maintainer. Estimated time: 60–90 minutes (plus Meta app review if a new WhatsApp number is used).

> ⚠️ **Before go-live:** complete the human verification checklist in `MIGRATION_AUDIT.md` §11 (safeguarding re-ratification, photo consent, current certificates, admissions status). The site ships with honest "pending" states — never publish unverified policies or photos.

---

## 0. Prerequisites

| Item | Where |
|---|---|
| GitHub repo access | `https://github.com/yusrazaid/szs` (push access) |
| Cloudflare account | dash.cloudflare.com (free plan works) |
| Domain | `szainabschool.com` — **currently using Google Workspace email; MX/SPF/DKIM/DMARC must survive** |
| Meta developer app | developers.facebook.com (WhatsApp Cloud API) |
| Resend account (email) | resend.com — for magic links + contact-form forwarding |
| Cloudflare Turnstile widget | dash.cloudflare.com → Turnstile |
| School Google Calendar | managed by the school office |

Node ≥ 22 locally. All commands run from the repo root.

```bash
npm install
npm test          # worker unit tests must pass
npm run build     # static site → dist/
```

---

## Hosting status — Vercel static frontend (matching `shuhadafoundation.com`)

- **Legacy Weebly site: untouched**, live at `szainabschool.weebly.com`. Nothing in this project modifies it.
- **New site on Vercel:** deployed as project `szs` under the `zaidabbasi-6309` team (same account/team as `shuhadafoundation.com`), configured by `vercel.json` (security headers, 29 × 301 legacy redirects, static `.ics` calendar exports + rewrites, and `X-Robots-Tag: noindex, nofollow` on `/admin/`).
- **szainabschool.com today:** Google Cloud DNS (`ns-cloud-b1..b4.googledomains.com.`); apex `A` records currently point at Squarespace, which 302-redirects to the Weebly site; **Google Workspace email (`aspmx.l.google.com` MX + SPF) is live on the domain — preserve it**.
- The static host serves all 20 HTML pages plus `.ics` calendar downloads. Forms show an upfront notice and a pre-filled `mailto:` / phone fallback (omitting special-category medical details for GDPR safety). The WhatsApp/admin **backend requires Cloudflare Pages Functions** (sections 1–8 below).

### DNS cutover to Vercel (at Google Cloud DNS)

1. **Do NOT touch:** all 5 Google Workspace `MX` records (`aspmx.l.google.com`, `alt1..alt4`), `TXT` SPF (`v=spf1 include:_spf.google.com ~all`), any DKIM (`google._domainkey`) or DMARC (`_dmarc`) records. Email must keep working.
2. In Vercel → project `szs` → **Settings → Domains**, add `szainabschool.com` and `www.szainabschool.com`, and verify the exact records Vercel displays.
3. **Replace** the four Squarespace apex `A` records (`198.185.159.144`, `198.185.159.145`, `198.49.23.144`, `198.49.23.145`) with Vercel's apex `A` record (`76.76.21.21`, or the project-specific IP shown in Vercel's Domains tab).
4. **Add** `www` `CNAME` → `cname.vercel-dns.com.` (or the project-specific target shown in Vercel's Domains tab).
5. Verify once DNS propagates: `curl -I https://szainabschool.com` → `200` from `server: Vercel`; send/receive a test email to `info@szainabschool.com` to confirm Google Workspace is intact.

### Later: move to Cloudflare Pages for the full backend (or keep GitHub Pages)

Follow sections 1–8 below when a Cloudflare account/API token is available (free plan suffices). The same `dist/` builds there; `/functions` adds `/api/*`, the WhatsApp bot, D1/R2, and `/admin`. At that point the DNS `A`/`CNAME` records switch from Vercel to the Cloudflare Pages target (section 4), again preserving all email records.

> Interim GitHub Pages backup script remains available in `scripts/deploy-github-pages.sh` (`zaidabbasi/zaidabbasi.github.io`), with legacy `.html` redirects handled by `public/404.html` on GitHub Pages, `vercel.json` (301) on Vercel, and `public/_redirects` (301) on Cloudflare Pages.

---

## 1. Connect Cloudflare Pages to GitHub

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select `yusrazaid/szs`. Production branch: `main`.
3. Build settings:
   - Framework preset: **Astro**
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variable: `NODE_VERSION = 22`
4. Every push to `main` → production deploy; every PR → preview deployment.
5. Note the project name (`szs`) — used in all commands below.
6. Optional GitHub Actions CI (unit tests + build + privacy gate): enable
   `docs/github-actions-ci.yml` per the instructions in its header (the deploy
   token lacks the `workflow` scope, so it ships under `docs/`).

## 2. Create D1 + R2

```bash
npx wrangler d1 create szs-db
# → copy database_id into wrangler.toml AND wrangler.cron.toml (replace REPLACE_WITH_D1_DATABASE_ID)

npx wrangler r2 bucket create szs-media

# Apply schema + seed (verified 2026/2027 term dates)
npx wrangler d1 migrations apply szs-db --remote
```

Bindings (`DB`, `MEDIA`) are already declared in `wrangler.toml`; Pages picks them up on the next deploy.

## 3. Secrets & variables

Set secrets (never commit them):

```bash
npx wrangler pages secret put WHATSAPP_APP_SECRET --project-name szs
npx wrangler pages secret put WHATSAPP_ACCESS_TOKEN --project-name szs
npx wrangler pages secret put WHATSAPP_VERIFY_TOKEN --project-name szs   # any random string you invent
npx wrangler pages secret put ALLOWED_ADMINS --project-name szs          # "+3538XXXXXXXX,+3538YYYYYYYY"
npx wrangler pages secret put ALLOWED_ADMIN_EMAILS --project-name szs    # principal@…, admin@…, trustee emails
npx wrangler pages secret put AUTH_SECRET --project-name szs             # random 32+ bytes (openssl rand -hex 32)
npx wrangler pages secret put RESEND_API_KEY --project-name szs
npx wrangler pages secret put TURNSTILE_SECRET_KEY --project-name szs
npx wrangler pages secret put GOOGLE_CALENDAR_ICS_URL --project-name szs
# Optional LLM formatting:
npx wrangler pages secret put GEMINI_API_KEY --project-name szs
```

Non-secret vars are in `wrangler.toml` (`SITE_URL`, `CONTACT_FORWARD_EMAIL`, `WHATSAPP_PHONE_NUMBER_ID` — add the phone number ID as a var or secret). Set `LLM_FORMATTING_ENABLED=true` only if you want Gemini to tidy drafts (it never publishes anything by itself).

## 4. DNS cutover — PRESERVE GOOGLE WORKSPACE EMAIL

**The school's email (info@szainabschool.com) runs on Google Workspace. Changing the website must not touch email records.**

1. **Export first:** Cloudflare DNS → Advanced → Export zone file (or screenshot every record). Keep a copy.
2. Records that must remain **exactly as they are** (typical Workspace set — verify against the live zone):

   | Type | Name | Value (example — do not guess, copy existing) |
   |---|---|---|
   | MX | `@` | `aspmx.l.google.com` (pri 1) + alt1–alt4 |
   | TXT | `@` | `v=spf1 include:_spf.google.com ~all` |
   | TXT | `google._domainkey` | DKIM public key |
   | TXT | `_dmarc` | DMARC policy |
   | TXT/CNAME | any `google-site-verification` used by Workspace | keep |

3. **Only add/modify web records:**
   - Apex `szainabschool.com`: CNAME → `<your-pages-project>.pages.dev` (Cloudflare flattens at apex) — or the A/AAAA records Pages shows under **Custom domains**.
   - `www`: CNAME → apex (or Pages target). Pages handles the www↔apex redirect.
4. In Pages → **Custom domains** → add `szainabschool.com` and `www.szainabschool.com`. Cloudflare issues TLS automatically.
5. **Verify email after cutover:** send a test message to info@szainabschool.com from an external account and reply. Check MX/SPF/DKIM/DMARC with a DNS lookup. If anything changed, restore from the export.
6. Resend (website email) uses its **own sending subdomain** (e.g. `send.szainabschool.com`) — add the TXT/MX records Resend gives you **on that subdomain only**. Never add Resend's MX at the apex (it would break Workspace). Verify `EMAIL_FROM=website@szainabschool.com`… actually set `EMAIL_FROM` to an address on the verified Resend subdomain (e.g. `website@send.szainabschool.com`) and update `wrangler.toml`.

## 5. Meta WhatsApp Cloud API (Channel A)

1. developers.facebook.com → create app (type **Business**) → add **WhatsApp** product.
2. API Setup: note **Phone number ID** and generate a token. For production, create a **System User** token with `whatsapp_business_messaging` + `whatsapp_business_management` (permanent; the 24h test token expires).
3. Register/verify the school's WhatsApp Business number (Meta business verification may be required).
4. Configuration → **Webhook**:
   - Callback URL: `https://szainabschool.com/api/webhooks/whatsapp`
   - Verify token: the same string you set as `WHATSAPP_VERIFY_TOKEN`
   - Subscribe to the **messages** field.
5. App Settings → Basic → **App secret** → `WHATSAPP_APP_SECRET`.
6. Set `ALLOWED_ADMINS` to the E.164 numbers of the Principal, School Admin and Web Maintainer (comma-separated). Anyone else is silently ignored.
7. Test: send `STATUS` from an allowlisted number → you should get the status reply. Then run the full draft→PUBLISH flow with a test alert and `CLEAR ALERT`.
8. Replies are free-form service messages inside the 24-hour window — no paid templates needed. Admins initiate; the bot replies.

## 6. Turnstile (public forms)

1. Cloudflare dashboard → Turnstile → **Add widget**: hostname `szainabschool.com` (add the preview hostname too if desired), mode **Managed**.
2. Site key → Pages var `TURNSTILE_SITE_KEY` (public; served via `/api/config`). Secret key → `TURNSTILE_SECRET_KEY` secret.
3. Forms load the widget at runtime; without keys they still work in dev (honeypot + rate limits apply) but **production must have both keys set** — the API fails closed when the secret is configured.

## 7. Admin portal (Channel B)

**Option 1 (recommended): Cloudflare Access as an edge gate**
1. Zero Trust → Access → Applications → **Self-hosted**, domain `szainabschool.com/admin*` (and `/admin/api/*`).
2. Policy: allow emails `@szainabschool.com` + specific trustee emails (One-time PIN or Google IdP — the school already uses Google).
3. App-level sign-in is **always** the magic-link session cookie — the Functions deliberately do **not** trust the `Cf-Access-Authenticated-User-Email` header (it is spoofable anywhere Access is not enforced, e.g. preview URLs or local dev). Access adds defence-in-depth at the edge; admins still sign in once per 12h via email link.

**Option 2: magic-link fallback** — works with no extra Cloudflare product: set `ALLOWED_ADMIN_EMAILS`, `AUTH_SECRET`, `RESEND_API_KEY`; admins enter their email at `/admin` and click the 15-minute link.

## 8. Calendar sync (Channel C)

1. School office: Google Calendar → the school calendar → Settings → **Integrate calendar** → copy the *Secret address in iCal format* (or the public address if the calendar is public).
2. `npx wrangler pages secret put GOOGLE_CALENDAR_ICS_URL --project-name szs` — server-side only, never exposed to browsers.
3. `/api/events` lazily fetches + caches it (default 15 min). Optional pre-warm worker:

```bash
npx wrangler secret put GOOGLE_CALENDAR_ICS_URL --config wrangler.cron.toml
npx wrangler deploy --config wrangler.cron.toml   # cron every 15 min
```

## 9. Go-live verification

```bash
# Redirects (all must be 301 → new path)
for u in about.html policies.html school-calendar.html contact--location.html saftey-certifications.html feedback.html primary_application.html; do
  curl -sI "https://szainabschool.com/$u" | head -3
done

# APIs
curl -s https://szainabschool.com/api/config
curl -s https://szainabschool.com/api/alert
curl -sI https://szainabschool.com/api/calendar.ics | head -3
```

- [ ] `MIGRATION_AUDIT.md` §11 checklist signed off (Principal/Board/Office Admin)
- [ ] Lighthouse mobile ≥ 90 performance/accessibility; axe scan clean
- [ ] Contact form → email arrives at info@szainabschool.com
- [ ] WhatsApp: STATUS → ALERT draft → PUBLISH → banner live → CLEAR ALERT
- [ ] UNDO reverts the last publish
- [ ] `/admin` login works; photo upload strips EXIF (download the served image and check)
- [ ] Email test to/from info@szainabschool.com passes (Workspace intact)
- [ ] No legacy typo strings anywhere (`Saftey`, `startegies`, `szainabchool`) — CI privacy gate passes

## 10. Rollback

- Pages dashboard → Deployments → **Rollback** to the previous production deploy (instant).
- D1: `UNDO` via WhatsApp/portal reverts content changes; schema migrations are additive.
- DNS: restore the exported zone file if email was affected.
