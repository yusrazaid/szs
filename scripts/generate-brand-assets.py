#!/usr/bin/env python3
"""
generate-brand-assets.py — reproducible OG image + apple-touch-icon from the
original geometric mark (eight-point star / tree / open book). No scraped
imagery is used (consent quarantine). Requires Pillow (dev-time only).

Usage: python3 scripts/generate-brand-assets.py
Outputs: public/og-default.png (1200x630), public/apple-touch-icon.png (180x180)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
EMERALD = (15, 76, 58)
EMERALD_DARK = (10, 51, 39)
CREAM = (250, 248, 244)
GOLD = (200, 155, 60)

STAR = [(32, 3), (38.5, 25.5), (61, 32), (38.5, 38.5), (32, 61), (25.5, 38.5), (3, 32), (25.5, 25.5)]
TREE = [(32, 18), (26, 24), (24, 31), (26, 38), (32, 42), (38, 38), (40, 31), (38, 24)]
BOOK = [(20, 44), (26, 42.5), (32, 44), (38, 42.5), (44, 44), (44, 50), (38, 48.5), (32, 50), (26, 48.5), (20, 50)]


def scaled(points, scale, ox=0.0, oy=0.0):
    return [(ox + x * scale, oy + y * scale) for x, y in points]


def draw_mark(d: ImageDraw.ImageDraw, scale: float, ox: float, oy: float):
    d.polygon(scaled(STAR, scale, ox, oy), fill=EMERALD, outline=GOLD, width=max(1, int(scale * 2)))
    d.polygon(scaled(TREE, scale, ox, oy), fill=CREAM)
    d.line(scaled([(32, 24), (32, 40)], scale, ox, oy), fill=EMERALD, width=max(1, int(scale * 1.6)))
    d.polygon(scaled(BOOK, scale, ox, oy), fill=GOLD)


def font(size: int, bold: bool = False):
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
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


def og_image():
    img = Image.new("RGB", (1200, 630), CREAM)
    d = ImageDraw.Draw(img)
    # subtle motif band right side
    for x in range(880, 1200, 56):
        for y in range(0, 630, 56):
            d.polygon(scaled(STAR, 0.7, x, y), outline=(220, 235, 228), width=1)
    d.rectangle([0, 0, 1200, 12], fill=GOLD)
    draw_mark(d, 4.2, 70, 160)
    d.text((380, 190), "Shaheeda Zainab", font=font(72, True), fill=EMERALD_DARK)
    d.text((380, 285), "Muslim Independent Primary School", font=font(40), fill=EMERALD)
    d.rectangle([380, 360, 560, 366], fill=GOLD)
    d.text((380, 400), "Irish National Curriculum + Quranic & Islamic Studies", font=font(30), fill=(61, 70, 64))
    d.text((380, 450), "Blanchardstown, Dublin 15  ·  Est. 2014", font=font(30), fill=(92, 102, 95))
    img.save(ROOT / "public" / "og-default.png", optimize=True)


def touch_icon():
    img = Image.new("RGB", (180, 180), CREAM)
    d = ImageDraw.Draw(img)
    draw_mark(d, 2.5, 10, 10)
    img.save(ROOT / "public" / "apple-touch-icon.png", optimize=True)


if __name__ == "__main__":
    og_image()
    touch_icon()
    print("wrote public/og-default.png + public/apple-touch-icon.png")
