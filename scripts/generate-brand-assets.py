#!/usr/bin/env python3
"""
generate-brand-assets.py — generate clean transparent logo, favicons,
Apple touch icon, and default OpenGraph image from the school's approved
tree-and-open-book logo. Requires Pillow (dev-time only).

Usage:
  python3 scripts/generate-brand-assets.py [--source /path/to/logo.png]
Outputs:
  migration-archive/images-approved/school-logo.png (when --source is passed)
  public/school-logo.png
  public/favicon.svg
  public/favicon.ico
  public/apple-touch-icon.png (180x180)
  public/og-default.png (1200x630)
"""
import argparse
import base64
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
APPROVED_LOGO = ROOT / "migration-archive" / "images-approved" / "school-logo.png"
APPROVED_EMBLEM = ROOT / "migration-archive" / "images-approved" / "school-emblem.png"
PUBLIC_DIR = ROOT / "public"

EMERALD = (15, 76, 58, 255)
EMERALD_DARK = (10, 51, 39, 255)
CREAM = (250, 248, 244, 255)
CREAM_BORDER = (233, 225, 210, 255)
GOLD = (200, 155, 60, 255)
INK_BODY = (61, 70, 64, 255)
INK_MUTED = (92, 102, 95, 255)


def unmatte_logo(src_path: Path) -> Image.Image:
    im = Image.open(src_path).convert("RGBA")
    w, h = im.size
    px = im.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    white = 252.0
    for x in range(w):
        for y in range(h):
            r, g, b, _ = px[x, y]
            d = max(white - r, white - g, white - b, 0.0)
            if d < 6.0:
                opx[x, y] = (255, 255, 255, 0)
            else:
                af = min(1.0, d / (white - 45.0) * 1.35)
                ur = int(max(0, min(255, round(white - (white - r) / af))))
                ug = int(max(0, min(255, round(white - (white - g) / af))))
                ub = int(max(0, min(255, round(white - (white - b) / af))))
                opx[x, y] = (ur, ug, ub, int(round(af * 255)))
    bbox = out.getbbox()
    return out.crop(bbox) if bbox else out


def extract_emblem(logo: Image.Image) -> Image.Image:
    """Extract only the central tree-and-open-book emblem without surrounding text."""
    work = logo.copy()
    w, h = work.size
    wpx = work.load()
    # Sever the faint anti-aliasing fringe bridge between the arched 'I' and top-right leaf.
    for bx in range(109, 115):
        for by in (21, 22):
            if bx < w and by < h and wpx[bx, by][3] < 80:
                wpx[bx, by] = (0, 0, 0, 0)

    visited = [[False] * h for _ in range(w)]
    comps = []
    for x in range(w):
        for y in range(h):
            if wpx[x, y][3] > 0 and not visited[x][y]:
                q = deque([(x, y)])
                visited[x][y] = True
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h and not visited[nx][ny] and wpx[nx, ny][3] > 0:
                                visited[nx][ny] = True
                                q.append((nx, ny))
                comps.append(pts)

    if not comps:
        raise ValueError("No opaque pixels found in logo when extracting emblem.")

    main_pts = max(comps, key=len)
    clean = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cpx = clean.load()
    for px_x, px_y in main_pts:
        cpx[px_x, px_y] = wpx[px_x, px_y]

    bbox = clean.getbbox()
    emblem = clean.crop(bbox) if bbox else clean
    assert 125 <= emblem.width <= 140 and 125 <= emblem.height <= 140, (
        f"Unexpected emblem dimensions: {emblem.size}"
    )
    return emblem


def font(size: int, bold: bool = False, serif: bool = False):
    if serif and bold:
        candidates = [
            "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
    elif bold:
        candidates = [
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
    else:
        candidates = [
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/Helvetica.ttc",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def write_favicon_svg(emblem_png_path: Path):
    encoded = base64.b64encode(emblem_png_path.read_bytes()).decode("ascii")
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">\n'
        '  <rect x="1" y="1" width="62" height="62" rx="12" fill="#FAF8F4" stroke="#C89B3C" stroke-width="2" />\n'
        f'  <image x="7" y="7" width="50" height="50" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,{encoded}" />\n'
        "</svg>\n"
    )
    (PUBLIC_DIR / "favicon.svg").write_text(svg, encoding="utf-8")


def write_favicon_ico(emblem: Image.Image):
    canvas = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle([4, 4, 252, 252], radius=48, fill=CREAM, outline=GOLD, width=8)
    lw, lh = emblem.size
    scale = min(204 / lw, 204 / lh)
    nw, nh = int(round(lw * scale)), int(round(lh * scale))
    resized = emblem.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas.alpha_composite(resized, ((256 - nw) // 2, (256 - nh) // 2))
    canvas.save(
        PUBLIC_DIR / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )


def write_touch_icon(logo: Image.Image):
    img = Image.new("RGBA", (180, 180), CREAM)
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, 180, 6], fill=GOLD)
    lw, lh = logo.size
    scale = min(152 / lw, 156 / lh)
    aw, ah = int(round(lw * scale)), int(round(lh * scale))
    resized = logo.resize((aw, ah), Image.Resampling.LANCZOS)
    img.alpha_composite(resized, ((180 - aw) // 2, (180 - ah) // 2 + 3))
    img.convert("RGB").save(PUBLIC_DIR / "apple-touch-icon.png", optimize=True)


def write_og_image(emblem: Image.Image):
    img = Image.new("RGBA", (1200, 630), CREAM)
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, 1200, 12], fill=GOLD)
    draw.rectangle([0, 618, 1200, 630], fill=EMERALD)
    draw.rounded_rectangle(
        [64, 125, 364, 505],
        radius=24,
        fill=(255, 255, 255, 255),
        outline=CREAM_BORDER,
        width=2,
    )
    lw, lh = emblem.size
    scale = min(228 / lw, 228 / lh)
    ow, oh = int(round(lw * scale)), int(round(lh * scale))
    emblem_og = emblem.resize((ow, oh), Image.Resampling.LANCZOS).filter(
        ImageFilter.UnsharpMask(radius=0.9, percent=70, threshold=3)
    )
    img.alpha_composite(emblem_og, (64 + (300 - ow) // 2, 125 + (380 - oh) // 2))

    draw.text((410, 175), "Shaheeda Zainab", font=font(60, bold=True, serif=True), fill=EMERALD_DARK)
    draw.text((410, 258), "Muslim Independent Primary School", font=font(35), fill=EMERALD)
    draw.rectangle([410, 326, 610, 332], fill=GOLD)
    draw.text(
        (410, 366),
        "Irish National Curriculum + Quranic & Islamic Studies",
        font=font(27),
        fill=INK_BODY,
    )
    draw.text(
        (410, 416),
        "Junior Infants to 6th Class  ·  Blanchardstown, Dublin 15",
        font=font(27),
        fill=INK_MUTED,
    )
    img.convert("RGB").save(PUBLIC_DIR / "og-default.png", optimize=True)


def main():
    parser = argparse.ArgumentParser(description="Generate SZS school brand assets from official logo.")
    parser.add_argument("--source", type=Path, default=None, help="Source logo image to un-matte and approve.")
    args = parser.parse_args()

    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    APPROVED_LOGO.parent.mkdir(parents=True, exist_ok=True)

    if args.source is not None:
        logo = unmatte_logo(args.source)
        # Re-create clean PNG without source ancillary metadata
        clean = Image.new("RGBA", logo.size)
        clean.paste(logo)
        clean.save(APPROVED_LOGO, format="PNG", optimize=True)
        logo = clean
    else:
        if not APPROVED_LOGO.exists():
            raise FileNotFoundError(f"Missing approved logo at {APPROVED_LOGO}; pass --source to generate it.")
        logo = Image.open(APPROVED_LOGO).convert("RGBA")

    emblem = extract_emblem(logo)
    if args.source is not None or not APPROVED_EMBLEM.exists():
        clean_approved_emblem = Image.new("RGBA", emblem.size)
        clean_approved_emblem.paste(emblem)
        clean_approved_emblem.save(APPROVED_EMBLEM, format="PNG", optimize=True)

    public_logo = PUBLIC_DIR / "school-logo.png"
    clean_pub = Image.new("RGBA", logo.size)
    clean_pub.paste(logo)
    clean_pub.save(public_logo, format="PNG", optimize=True)

    public_emblem = PUBLIC_DIR / "school-emblem.png"
    clean_emblem = Image.new("RGBA", emblem.size)
    clean_emblem.paste(emblem)
    clean_emblem.save(public_emblem, format="PNG", optimize=True)

    write_favicon_svg(public_emblem)
    write_favicon_ico(emblem)
    write_touch_icon(logo)
    write_og_image(emblem)
    print(
        f"wrote {public_logo}, {public_emblem}, favicon.svg, favicon.ico, apple-touch-icon.png, og-default.png "
        f"(logo {logo.size[0]}x{logo.size[1]}, emblem {emblem.size[0]}x{emblem.size[1]})"
    )


if __name__ == "__main__":
    main()
