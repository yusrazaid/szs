# School Website — Staff Quick Guide 📱

**One page. No technical knowledge needed.** You update the website by sending WhatsApp messages to the school website number, or by using the simple admin page.

**Save this number:** the school website WhatsApp number _(web maintainer fills this in: +353 …)_

---

## The golden rule

**Nothing goes live until you reply PUBLISH.** The bot always shows you a preview first. If you don't reply, nothing happens. Made a mistake after publishing? Send **UNDO**.

---

## Everyday examples (copy these)

### ❄️ Snow day / urgent closure
```
ALERT: School closed tomorrow due to snow. Updates on the website. until tomorrow 5pm
```
→ Bot shows a preview → reply **PUBLISH** → red banner appears on every page.
The "until Friday 5pm" part is optional — the banner then disappears by itself.

### ✅ Remove the banner
```
CLEAR ALERT
```
→ Gone immediately.

### 📰 Post news (with or without photos)
```
NEWS: Thank you to everyone who joined our book fair on Monday. We raised €340 for new library books!
```
→ Bot shows the cleaned-up headline + text → reply **PUBLISH**.
**With photos:** send the message, then send the photos in the same chat (or send a photo with the caption `NEWS: …`). The bot removes location data from photos automatically.
⚠️ **Only send photos of children if parental consent is on file.** The bot will remind you.

### 📄 Update a policy PDF
```
POLICY: Anti-Bullying Policy
```
→ Then send the PDF file with the caption `POLICY: Anti-Bullying Policy`.
→ Reply **VERIFY POLICY** to confirm the PDF has personal data scrubbed and is the Board-approved version.
→ Reply **PUBLISH**. The website's policy page updates with the new PDF and today's date.
(Without VERIFY POLICY, the policy stays safely unpublished.)

### 🎓 Open / close admissions
```
ADMISSIONS: OPEN 2026/2027
```
(or `ADMISSIONS: WAITLIST` / `ADMISSIONS: CLOSED`) → reply **PUBLISH**.
The homepage and Admissions page update together — they can never disagree.

### 🔍 Check what's live right now
```
STATUS
```
→ Shows the current banner, admissions status and your last 3 posts.

### ↩️ Undo the last thing you published
```
UNDO
```

### ✏️ Change a draft before publishing
```
EDIT: change Monday to Tuesday
```
→ New preview → **PUBLISH**. Or throw it away: **CANCEL**.

---

## The admin page (for bigger jobs)

1. Go to **szainabschool.com/admin** on your phone or computer.
2. Type your school email → click the link we email you. That's it — no password.
3. Six tabs:
   - **Live Alert** — set/clear the banner with a date picker
   - **News & Photos** — write posts, upload photos, publish/unpublish/delete
   - **Policies** — upload verified PDFs (tick the "scrubbed & Board-approved" box)
   - **Admissions** — the Open/Waitlist/Closed switch + academic year + office hours
   - **Admins & Audit** — who can use the WhatsApp bot + a log of every change
   - **Submissions** — read enquiry forms and applications (private — never forward)

---

## Good to know

- **Only approved numbers work.** If the bot ignores you, ask the web maintainer to add your number (Admins tab).
- **Photos:** location/EXIF data is stripped automatically; consent is still your responsibility.
- **Typos:** the bot can tidy spelling automatically (if enabled) — but you always see the preview before anything publishes.
- **Calendar:** term dates come from the school's Google Calendar. Update the calendar as usual; the website follows within ~15 minutes.
- **Stuck?** Send `STATUS` to see where things stand, `UNDO` to revert, or contact the web maintainer. Nothing you send can break the website — drafts are safe.

*Shaheeda Zainab Muslim Independent Primary School · Warrenstown House, Blanchardstown, Dublin 15 · info@szainabschool.com*
