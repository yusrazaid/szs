#!/usr/bin/env python3
"""
scrape-weebly.py — crawl & archive https://szainabschool.weebly.com/

Stdlib-only (urllib + html.parser). Produces, under migration-archive/:
  raw-html/<slug>.html        raw page snapshots (gitignored)
  text/<slug>.txt             plain-text per-page dumps
  images/<filename>           all discovered images (gitignored until consent review)
  documents/<filename>        PDFs / office docs / calendar files
  scraped-content.json        structured dump: headings, body copy, dates, links,
                              embeds, forms, contact details, asset manifest
  crawl-log.txt               human-readable crawl log incl. broken links

Usage:  python3 scripts/scrape-weebly.py [--root URL] [--out DIR] [--max-pages N]
Polite: robots.txt respected, 0.4s delay between requests, retries with backoff.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

DEFAULT_ROOT = "https://szainabschool.weebly.com/"
UA = "szs-migration-bot/1.0 (school website migration; contact: info@szainabschool.com)"
DELAY = 0.4
TIMEOUT = 30
MAX_ASSET_BYTES = 30 * 1024 * 1024
IMG_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".ico", ".bmp", ".avif"}
DOC_EXT = {".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".ics", ".csv", ".rtf", ".odt"}
SKIP_PATH_MARKERS = ("/ajax/", "/apps/", "/_/", "/comments", "/feed/", "/rss", "/cdn-cgi/", "weebly.com/theme")
SKIP_HOSTS = ("editmysite.com", "weebly.com", "google-analytics.com", "googletagmanager.com",
              "facebook.com", "facebook.net", "doubleclick.net", "twitter.com", "jquery.com",
              "googleapis.com", "gstatic.com", "cloudflare.com")

MONTHS = (r"(?:January|February|March|April|May|June|July|August|September|October|November|December|"
          r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)")
DATE_PATTERNS = [
    re.compile(r"\b20\d{2}\s*[-–—/]\s*(?:20)?\d{2}\b"),                       # 2023-2024 / 2023/24
    re.compile(r"\b\d{1,2}(?:st|nd|rd|th)?\s+" + MONTHS + r"\.?,?\s+20\d{2}\b", re.I),  # 5 September 2024
    re.compile(r"\b" + MONTHS + r"\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+20\d{2}\b", re.I),  # September 5, 2024
    re.compile(r"\b" + MONTHS + r"\.?\s+20\d{2}\b", re.I),                    # September 2024
    re.compile(r"\b\d{1,2}[/.-]\d{1,2}[/.-]20\d{2}\b"),                       # 05/09/2024
]
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+353\s?|0)(?:\d[\s-]?){8,10}\d")
EIRCODE_RE = re.compile(r"\b(?:D\d{2}|[A-Z]{2}\d{2})\s?[A-Z0-9]{4}\b", re.I)
URL_IN_CSS = re.compile(r"url\(\s*['\"]?([^'\")]+)['\"]?\s*\)")


# Personal-data redactions applied to every TRACKED output (text dumps + JSON).
# Raw HTML snapshots stay unmasked — they are gitignored evidentiary source only.
# Patterns live in migration-archive/redactions.local.json (GITIGNORED — the
# patterns themselves contain the personal data being masked). See the tracked
# redactions.example.json for the format, and MIGRATION_AUDIT.md §2.3 / §6.3.
REDACTIONS_FILE = Path(__file__).resolve().parent.parent / "migration-archive" / "redactions.local.json"


def load_redactions() -> list[tuple[re.Pattern, str]]:
    if not REDACTIONS_FILE.exists():
        return []
    out = []
    for r in json.loads(REDACTIONS_FILE.read_text(encoding="utf-8")):
        flags = re.I if r.get("ignore_case", True) else 0
        out.append((re.compile(r["pattern"], flags), r["replacement"]))
    return out


REDACTIONS = load_redactions()


def sanitize(text: str) -> str:
    for pat, rep in REDACTIONS:
        text = pat.sub(rep, text)
    return text


def visible_text(html: str) -> str:
    """Strip scripts/styles/comments/tags so regexes only see rendered copy."""
    html = re.sub(r"<(script|style)\b[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
    html = re.sub(r"<!--.*?-->", " ", html, flags=re.S)
    return re.sub(r"<[^>]+>", " ", html)


def decode_cfemails(html: str) -> set[str]:
    """Decode Cloudflare email-protection (data-cfemail) obfuscation."""
    out = set()
    for m in re.finditer(r'data-cfemail="([0-9a-fA-F]+)"', html):
        try:
            b = bytes.fromhex(m.group(1))
            out.add("".join(chr(c ^ b[0]) for c in b[1:]))
        except (ValueError, IndexError):
            pass
    return out


def log(msg: str, logfile: list[str]) -> None:
    print(msg)
    logfile.append(msg)


def slug_for(url: str) -> str:
    p = urllib.parse.urlparse(url)
    path = p.path.strip("/") or "index.html"
    slug = path.replace("/", "__")
    if p.query:
        slug += "__q-" + hashlib.sha1(p.query.encode()).hexdigest()[:8]
    if not Path(slug).suffix:
        slug += ".html"
    return slug


def is_internal(url: str, root_host: str) -> bool:
    p = urllib.parse.urlparse(url)
    return p.scheme in ("http", "https") and p.netloc.lower() in (root_host, "www." + root_host)


def is_probable_page(url: str) -> bool:
    p = urllib.parse.urlparse(url)
    if any(m in url for m in SKIP_PATH_MARKERS):
        return False
    ext = Path(p.path).suffix.lower()
    if ext in IMG_EXT or ext in DOC_EXT or ext in (".css", ".js", ".xml", ".json"):
        return False
    return True


class PageParser(HTMLParser):
    """Extract structure, text, links and asset references from one HTML page."""

    BLOCK_TAGS = {"p", "div", "li", "blockquote", "td", "th", "tr", "figcaption",
                  "dt", "dd", "section", "article", "ul", "ol", "table", "br"}
    HEAD_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6"}

    def __init__(self, base_url: str):
        super().__init__(convert_charrefs=True)
        self.base = base_url
        self.title = ""
        self.meta_description = ""
        self.headings: list[dict] = []
        self.blocks: list[dict] = []          # ordered {tag, text, class}
        self.links: list[dict] = []           # {href, text}
        self.images: list[dict] = []          # {url, alt, context}
        self.embeds: list[dict] = []          # iframes/embeds/objects
        self.forms: list[dict] = []
        self.nav_items: list[dict] = []
        self.inline_bg: list[str] = []
        self._stack: list[str] = []
        self._attrs_stack: list[dict] = []
        self._buf: list[str] = []
        self._open_heads: list[str] = []
        self._in_title = False
        self._in_script = False
        self._link_href: str | None = None
        self._link_buf: list[str] = []
        self._in_nav = False
        self._last_heading = ""

    # -- helpers -------------------------------------------------
    def _abs(self, href: str) -> str | None:
        if not href:
            return None
        href = href.strip()
        if href.startswith(("mailto:", "tel:", "javascript:", "data:", "#")):
            return None
        try:
            url = urllib.parse.urljoin(self.base, href)
            url, _ = urllib.parse.urldefrag(url)
            if urllib.parse.urlparse(url).scheme not in ("http", "https"):
                return None
            return url
        except ValueError:
            return None

    def _add_image(self, url: str | None, alt: str = "") -> None:
        if url and not any(i["url"] == url for i in self.images):
            self.images.append({"url": url, "alt": alt, "context_heading": self._last_heading})

    def _flush_block(self, tag: str = "p") -> None:
        if self._buf:
            text = re.sub(r"\s+", " ", "".join(self._buf)).strip()
            if text:
                if tag in self.HEAD_TAGS:
                    self.headings.append({"level": int(tag[1]), "text": text})
                    self._last_heading = text
                self.blocks.append({"tag": tag, "class": "", "text": text})
        self._buf = []

    # -- parser callbacks ----------------------------------------
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self._stack.append(tag)
        self._attrs_stack.append(a)
        cls = a.get("class", "") or ""

        if tag == "title":
            self._in_title = True
        elif tag in ("script", "style"):
            self._in_script = True
        elif tag == "meta":
            if a.get("name", "").lower() == "description":
                self.meta_description = a.get("content", "")
            if a.get("property") == "og:image":
                self._add_image(self._abs(a.get("content", "")), "og:image")
        elif tag in self.HEAD_TAGS:
            self._flush_block()
            self._open_heads.append(tag)
        elif tag in self.BLOCK_TAGS:
            self._flush_block()
        elif tag == "a":
            href = a.get("href", "")
            absu = self._abs(href)
            if href.startswith(("mailto:", "tel:")):
                self.links.append({"href": href, "text": ""})
            elif absu:
                self._link_href = absu
                self._link_buf = []
            if self._in_nav and absu:
                self.nav_items.append({"url": absu, "text": ""})
        elif tag == "img":
            alt = a.get("alt", "")
            for attr in ("src", "data-src", "data-original"):
                self._add_image(self._abs(a.get(attr, "")), alt)
            for cand in (a.get("srcset") or a.get("data-srcset") or "").split(","):
                u = cand.strip().split(" ")[0]
                self._add_image(self._abs(u), alt)
        elif tag == "source":
            for cand in (a.get("srcset") or "").split(","):
                self._add_image(self._abs(cand.strip().split(" ")[0]))
            self._add_image(self._abs(a.get("src", "")))
        elif tag in ("iframe", "embed", "object"):
            src = a.get("src") or a.get("data") or ""
            self.embeds.append({"tag": tag, "src": self._abs(src) or src,
                                "width": a.get("width", ""), "height": a.get("height", "")})
        elif tag == "form":
            self.forms.append({"action": self._abs(a.get("action", "")) or a.get("action", ""),
                               "method": a.get("method", "get")})
        elif tag in ("ul", "div", "nav") and ("wsite-menu" in cls or "nav" in cls.lower() or tag == "nav"):
            self._in_nav = True

        style = a.get("style", "") or ""
        for m in URL_IN_CSS.finditer(style):
            u = self._abs(m.group(1))
            if u:
                self.inline_bg.append(u)
                self._add_image(u, "inline background")

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in ("img", "meta", "source", "br", "hr", "link", "input"):
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        elif tag in ("script", "style"):
            self._in_script = False
        elif tag == "a" and self._link_href is not None:
            text = re.sub(r"\s+", " ", "".join(self._link_buf)).strip()
            self.links.append({"href": self._link_href, "text": text})
            if self._in_nav and self.nav_items and self.nav_items[-1]["url"] == self._link_href:
                self.nav_items[-1]["text"] = text
            self._link_href = None
            self._link_buf = []
        elif tag in ("ul", "div", "nav") and self._in_nav:
            # close nav when the nav container itself closes (approximate via stack)
            if not any(("wsite-menu" in (at.get("class", "") or "") or t == "nav")
                       for t, at in zip(self._stack, self._attrs_stack)):
                self._in_nav = False

        if tag in self.HEAD_TAGS:
            self._flush_block(tag)
            if self._open_heads and self._open_heads[-1] == tag:
                self._open_heads.pop()
        elif tag in self.BLOCK_TAGS:
            self._flush_block("p" if tag in ("div", "section", "article") else tag)

        if self._stack and self._stack[-1] == tag:
            self._stack.pop()
            self._attrs_stack.pop()
        elif tag in self._stack:
            while self._stack and self._stack[-1] != tag:
                self._stack.pop()
                self._attrs_stack.pop()
            if self._stack:
                self._stack.pop()
                self._attrs_stack.pop()

    def handle_data(self, data):
        if self._in_title:
            self.title += data
            return
        if self._in_script:
            return
        self._buf.append(data)
        if self._link_href is not None:
            self._link_buf.append(data)


class Crawler:
    def __init__(self, root: str, out: Path, max_pages: int):
        self.root = root.rstrip("/") + "/"
        self.host = urllib.parse.urlparse(self.root).netloc.lower()
        self.out = out
        self.max_pages = max_pages
        self.loglines: list[str] = []
        self.pages: dict[str, dict] = {}
        self.assets: dict[str, dict] = {}
        self.broken: list[dict] = []
        self.disallow: list[str] = []
        self.ctx = ssl.create_default_context()
        self.last_fetch = 0.0
        (out / "raw-html").mkdir(parents=True, exist_ok=True)
        (out / "text").mkdir(parents=True, exist_ok=True)
        (out / "images").mkdir(parents=True, exist_ok=True)
        (out / "documents").mkdir(parents=True, exist_ok=True)

    # -- networking ----------------------------------------------
    def fetch(self, url: str, binary: bool = False):
        wait = DELAY - (time.monotonic() - self.last_fetch)
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
        for attempt in range(3):
            self.last_fetch = time.monotonic()
            try:
                with urllib.request.urlopen(req, timeout=TIMEOUT, context=self.ctx) as r:
                    data = r.read(MAX_ASSET_BYTES + 1)
                    ct = r.headers.get("Content-Type", "")
                    final = r.geturl()
                    if len(data) > MAX_ASSET_BYTES:
                        log(f"  !! oversized (>30MB), skipped: {url}", self.loglines)
                        return None, ct, final
                    return (data if binary else data.decode("utf-8", errors="replace")), ct, final
            except urllib.error.HTTPError as e:
                if e.code in (404, 410):
                    return None, f"HTTP {e.code}", url
                if attempt == 2:
                    return None, f"HTTP {e.code}", url
            except (urllib.error.URLError, TimeoutError, ssl.SSLError, ConnectionError) as e:
                if attempt == 2:
                    return None, f"ERR {e}", url
            time.sleep(1.0 + attempt)
        return None, "ERR retries", url

    def robots(self):
        body, ct, _ = self.fetch(urllib.parse.urljoin(self.root, "/robots.txt"))
        if body and "text/html" not in ct:
            ua_star = False
            for line in body.splitlines():
                line = line.strip()
                if line.lower().startswith("user-agent:"):
                    ua_star = line.split(":", 1)[1].strip() == "*"
                elif ua_star and line.lower().startswith("disallow:"):
                    p = line.split(":", 1)[1].strip()
                    if p:
                        self.disallow.append(p)
            log(f"robots.txt disallow rules: {self.disallow or '(none)'}", self.loglines)

    def allowed(self, url: str) -> bool:
        path = urllib.parse.urlparse(url).path
        return not any(path.startswith(d) for d in self.disallow)

    # -- assets ----------------------------------------------------
    def download_asset(self, url: str, source_page: str, kind_hint: str = "") -> dict | None:
        if url in self.assets:
            rec = self.assets[url]
            if source_page not in rec["source_pages"]:
                rec["source_pages"].append(source_page)
            return rec
        host = urllib.parse.urlparse(url).netloc.lower()
        if host != self.host and any(h in host for h in SKIP_HOSTS) and kind_hint != "document":
            self.assets[url] = {"url": url, "skipped": "theme/tracking host", "source_pages": [source_page]}
            return self.assets[url]
        data, ct, final = self.fetch(url, binary=True)
        if data is None:
            self.broken.append({"url": url, "source_page": source_page, "error": ct, "type": "asset"})
            log(f"  !! broken asset [{ct}]: {url} (on {source_page})", self.loglines)
            return None
        ext = Path(urllib.parse.urlparse(url).path).suffix.lower()
        if ext in IMG_EXT or ct.startswith("image/"):
            kind, subdir = "image", "images"
        elif ext in DOC_EXT or "pdf" in ct or "msword" in ct or "officedocument" in ct:
            kind, subdir = "document", "documents"
        else:
            kind, subdir = "other", "images"
        name = Path(urllib.parse.urlparse(url).path).name or "asset"
        name = urllib.parse.unquote(name)
        name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
        dest = self.out / subdir / name
        if dest.exists():
            existing = hashlib.sha256(dest.read_bytes()).hexdigest()
            new = hashlib.sha256(data).hexdigest()
            if existing != new:
                dest = self.out / subdir / (hashlib.sha1(url.encode()).hexdigest()[:8] + "_" + name)
        dest.write_bytes(data)
        rec = {
            "url": url, "kind": kind, "local_path": str(dest.relative_to(self.out.parent)),
            "filename": dest.name, "bytes": len(data), "content_type": ct,
            "sha256": hashlib.sha256(data).hexdigest(), "source_pages": [source_page],
        }
        self.assets[url] = rec
        log(f"  [{kind}] {dest.name} ({len(data)//1024} KB) <- {source_page}", self.loglines)
        return rec

    # -- pages -----------------------------------------------------
    def crawl_page(self, url: str) -> dict | None:
        if not self.allowed(url):
            log(f"SKIP (robots): {url}", self.loglines)
            return None
        body, ct, final = self.fetch(url)
        if body is None or "text/html" not in ct:
            self.broken.append({"url": url, "error": ct, "type": "page"})
            log(f"!! BROKEN PAGE [{ct}]: {url}", self.loglines)
            return None
        slug = slug_for(url)
        (self.out / "raw-html" / slug).write_text(body, encoding="utf-8")
        parser = PageParser(final)
        try:
            parser.feed(body)
            parser.close()
        except Exception as e:  # malformed HTML shouldn't kill the crawl
            log(f"  !! parse warning on {url}: {e}", self.loglines)

        page = {
            "url": url, "final_url": final, "slug": slug,
            "title": re.sub(r"\s+", " ", parser.title).strip(),
            "meta_description": parser.meta_description,
            "headings": parser.headings,
            "blocks": parser.blocks,
            "nav_items": parser.nav_items,
            "embeds": parser.embeds,
            "forms": parser.forms,
            "internal_links": [], "external_links": [], "special_links": [],
            "images": [], "documents": [],
            "emails": sorted(set(EMAIL_RE.findall(visible_text(body))) | decode_cfemails(body)),
            "phones": sorted(set(m.group(0).strip() for m in PHONE_RE.finditer(visible_text(body)))),
            "eircodes": sorted(set(EIRCODE_RE.findall(visible_text(body)))),
            "date_mentions": [],
            "word_count": sum(len(b["text"].split()) for b in parser.blocks),
        }

        full_text = "\n".join(b["text"] for b in parser.blocks)
        for pat in DATE_PATTERNS:
            for m in pat.finditer(full_text):
                s, e = max(0, m.start() - 70), min(len(full_text), m.end() + 70)
                page["date_mentions"].append({"match": m.group(0),
                                              "context": full_text[s:e].replace("\n", " ")})

        seen_links = set()
        for link in parser.links:
            href = link["href"]
            if href.startswith(("mailto:", "tel:")):
                page["special_links"].append(link)
                continue
            if href in seen_links:
                continue
            seen_links.add(href)
            if is_internal(href, self.host):
                page["internal_links"].append(link)
            else:
                page["external_links"].append(link)

        for img in parser.images:
            rec = self.download_asset(img["url"], url)
            if rec and not rec.get("skipped"):
                page["images"].append({**rec, "alt": img["alt"], "context_heading": img["context_heading"]})
        for u in parser.inline_bg:
            rec = self.download_asset(u, url)
            if rec and not rec.get("skipped"):
                page["images"].append({**rec, "alt": "background", "context_heading": ""})
        for link in page["internal_links"] + page["external_links"]:
            ext = Path(urllib.parse.urlparse(link["href"]).path).suffix.lower()
            if ext in DOC_EXT:
                rec = self.download_asset(link["href"], url, kind_hint="document")
                if rec and not rec.get("skipped"):
                    page["documents"].append({**rec, "anchor_text": link["text"]})
            elif ext in IMG_EXT and is_internal(link["href"], self.host):
                # Weebly lightboxes link full-resolution "_orig" images via <a href>
                rec = self.download_asset(link["href"], url)
                if rec and not rec.get("skipped"):
                    page["images"].append({**rec, "alt": "linked full-sized image",
                                           "context_heading": ""})
        for emb in parser.embeds:
            src = emb.get("src", "")
            if src.startswith("http") and Path(urllib.parse.urlparse(src).path).suffix.lower() in DOC_EXT:
                rec = self.download_asset(src, url, kind_hint="document")
                if rec and not rec.get("skipped"):
                    page["documents"].append({**rec, "anchor_text": f"embedded {emb['tag']}"})

        # Weebly JS slideshow configs reference images WITHOUT the /uploads/ prefix,
        # so they are invisible to <img>/link scanning. Extract and archive them.
        page["slideshow_images"] = []
        for m in re.finditer(r"wSlideshow\.render\(\{(.*?)\}\);", body, re.S):
            for u in re.findall(r'"url":"([^"]+)"', m.group(1)):
                full = u if u.startswith("http") else urllib.parse.urljoin(
                    self.root, "/uploads/" + u.lstrip("/"))
                rec = self.download_asset(full, url)
                if rec and not rec.get("skipped"):
                    page["slideshow_images"].append(rec)
        if page["slideshow_images"]:
            log(f"  [slideshow] {len(page['slideshow_images'])} JS-config images archived", self.loglines)

        self.archive_embeds(page)

        (self.out / "text" / (Path(slug).stem + ".txt")).write_text(
            sanitize(f"URL: {url}\nTITLE: {page['title']}\n\n" + full_text + "\n"), encoding="utf-8")
        log(f"PAGE {url} — {page['word_count']} words, {len(page['images'])} imgs, "
            f"{len(page['documents'])} docs, {len(parser.embeds)} embeds", self.loglines)
        return page

    def sitemap_urls(self) -> list[str]:
        body, ct, _ = self.fetch(urllib.parse.urljoin(self.root, "/sitemap.xml"))
        if not body or "<loc>" not in body:
            return []
        locs = re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)
        urls = [u for u in locs if is_internal(u, self.host) and is_probable_page(u)]
        log(f"sitemap.xml: {len(urls)} page URLs", self.loglines)
        return urls

    def run(self):
        t0 = time.monotonic()
        self.robots()
        queue = [self.root] + self.sitemap_urls()
        seen: set[str] = set()
        while queue and len(self.pages) < self.max_pages:
            url = queue.pop(0)
            url, _ = urllib.parse.urldefrag(url)
            if url in seen or not is_internal(url, self.host) or not is_probable_page(url):
                continue
            seen.add(url)
            page = self.crawl_page(url)
            if page is None:
                continue
            self.pages[url] = page
            for link in page["internal_links"]:
                u, _ = urllib.parse.urldefrag(link["href"])
                if u not in seen and is_probable_page(u):
                    queue.append(u)
            # CSS background images (same-host stylesheets only)
            for css_url in self._css_links(page):
                self._scan_css(css_url, url)

        docs = [a for a in self.assets.values() if a.get("kind") == "document"]
        imgs = [a for a in self.assets.values() if a.get("kind") == "image"]
        external = {}
        contact = {"emails": set(), "phones": set(), "eircodes": set()}
        for p in self.pages.values():
            for l in p["external_links"]:
                external.setdefault(l["href"], {"text": l["text"], "source_pages": []})
                if p["url"] not in external[l["href"]]["source_pages"]:
                    external[l["href"]]["source_pages"].append(p["url"])
            contact["emails"].update(p["emails"])
            contact["phones"].update(p["phones"])
            contact["eircodes"].update(p["eircodes"])

        result = {
            "site": self.root,
            "crawled_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "generator": "scripts/scrape-weebly.py (stdlib)",
            "pages": list(self.pages.values()),
            "navigation": self.pages.get(self.root, {}).get("nav_items", []),
            "external_links": [{"url": k, **v} for k, v in sorted(external.items())],
            "contact": {k: sorted(v) for k, v in contact.items()},
            "assets": {"images": imgs, "documents": docs,
                       "skipped": [a for a in self.assets.values() if a.get("skipped")]},
            "broken_links": self.broken,
            "stats": {"pages_crawled": len(self.pages), "images_downloaded": len(imgs),
                      "documents_downloaded": len(docs), "broken": len(self.broken),
                      "elapsed_seconds": round(time.monotonic() - t0, 1)},
        }
        (self.out / "scraped-content.json").write_text(
            sanitize(json.dumps(result, indent=2, ensure_ascii=False)), encoding="utf-8")
        (self.out / "crawl-log.txt").write_text("\n".join(self.loglines) + "\n", encoding="utf-8")
        log(f"\nDONE: {result['stats']}", self.loglines)
        (self.out / "crawl-log.txt").write_text("\n".join(self.loglines) + "\n", encoding="utf-8")
        return result

    def archive_embeds(self, page: dict) -> None:
        """Archive Google Slides/Form embed content and extract map coordinates."""
        archived = []
        for emb in page["embeds"]:
            src = emb.get("src") or ""
            if "docs.google.com/presentation" in src:
                m = re.search(r"/presentation/d/([^/]+)", src)
                if not m:
                    continue
                pid = m.group(1)
                exp = f"https://docs.google.com/presentation/d/{pid}/export/pdf"
                data, ct, _ = self.fetch(exp, binary=True)
                if data and "pdf" in ct:
                    dest = self.out / "documents" / f"slides-{pid[:12]}.pdf"
                    dest.write_bytes(data)
                    rec = {"url": exp, "kind": "document",
                           "local_path": str(dest.relative_to(self.out.parent)),
                           "filename": dest.name, "bytes": len(data), "content_type": ct,
                           "sha256": hashlib.sha256(data).hexdigest(),
                           "source_pages": [page["url"]]}
                    self.assets[exp] = rec
                    page["documents"].append({**rec, "anchor_text": "Google Slides deck (PDF export)"})
                    archived.append({"kind": "google-slides-pdf", "id": pid, "url": exp,
                                     "filename": dest.name})
                    log(f"  [embed] Google Slides {pid[:12]}… exported to PDF ({len(data)//1024} KB)", self.loglines)
                else:
                    log(f"  [embed] Google Slides {pid[:12]}… export blocked ({ct}); archiving viewer shell", self.loglines)
                    for variant in ("pub", "embed"):
                        u = f"https://docs.google.com/presentation/d/{pid}/{variant}"
                        body, ct2, _ = self.fetch(u)
                        if body and "text/html" in ct2 and len(body) > 2000:
                            slug = f"embed-slides-{pid[:12]}-{variant}.html"
                            (self.out / "raw-html" / slug).write_text(body, encoding="utf-8")
                            txt = sanitize(re.sub(r"[ \t]+", " ", visible_text(body)).strip())
                            (self.out / "text" / (Path(slug).stem + ".txt")).write_text(
                                f"URL: {u}\n\n" + txt + "\n", encoding="utf-8")
                            archived.append({"kind": "google-slides", "id": pid, "url": u,
                                             "raw_slug": slug, "text_chars": len(txt),
                                             "note": "JS-required shell; deck content NOT archived — manual export needed"})
                            log(f"  [embed] Google Slides {pid[:12]}… via /{variant} ({len(txt)} chars)", self.loglines)
                            break
            elif "docs.google.com/forms" in src:
                u = src.split("?")[0]
                body, ct, _ = self.fetch(u)
                if body and "text/html" in ct:
                    slug = "embed-form-" + hashlib.sha1(u.encode()).hexdigest()[:10] + ".html"
                    (self.out / "raw-html" / slug).write_text(body, encoding="utf-8")
                    txt = sanitize(re.sub(r"[ \t]+", " ", visible_text(body)).strip())
                    (self.out / "text" / (Path(slug).stem + ".txt")).write_text(
                        f"URL: {u}\n\n" + txt + "\n", encoding="utf-8")
                    archived.append({"kind": "google-form", "url": u, "raw_slug": slug,
                                     "text_chars": len(txt)})
                    log(f"  [embed] Google Form archived ({len(txt)} chars): {u[:80]}", self.loglines)
            elif "generateMap.php" in src:
                q = urllib.parse.parse_qs(urllib.parse.urlparse(src).query)
                if "lat" in q and "long" in q:
                    page["map_coordinates"] = {"lat": float(q["lat"][0]), "lng": float(q["long"][0])}
                    log(f"  [map] coordinates: {page['map_coordinates']}", self.loglines)
        page["archived_embeds"] = archived

    def _css_links(self, page: dict) -> list[str]:
        raw = (self.out / "raw-html" / page["slug"]).read_text(encoding="utf-8")
        hrefs = re.findall(r'<link[^>]+rel=["\']stylesheet["\'][^>]*>', raw, re.I)
        urls = []
        for tag in hrefs:
            m = re.search(r'href=["\']([^"\']+)["\']', tag)
            if m:
                u = urllib.parse.urljoin(page["final_url"], m.group(1))
                if is_internal(u, self.host):
                    urls.append(u)
        return urls

    def _scan_css(self, css_url: str, source_page: str):
        if css_url in self.assets:
            return
        body, ct, _ = self.fetch(css_url)
        self.assets[css_url] = {"url": css_url, "skipped": "stylesheet (scanned for assets)"}
        if not body:
            return
        for m in URL_IN_CSS.finditer(body):
            u = urllib.parse.urljoin(css_url, m.group(1))
            u, _ = urllib.parse.urldefrag(u)
            if Path(urllib.parse.urlparse(u).path).suffix.lower() in IMG_EXT:
                if is_internal(u, self.host):
                    self.download_asset(u, source_page + " (via CSS)")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--root", default=DEFAULT_ROOT)
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "migration-archive"))
    ap.add_argument("--max-pages", type=int, default=150)
    args = ap.parse_args()
    crawler = Crawler(args.root, Path(args.out), args.max_pages)
    result = crawler.run()
    return 0 if result["stats"]["pages_crawled"] > 0 else 1


if __name__ == "__main__":
    sys.exit(main())
