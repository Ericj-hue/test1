"""Draws the app icon, splash and web icons.   python scripts/generate-icons.py   (needs pillow)"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
S = 1024


def lerp(a, b, t):
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


def mark(size, scale=1.0, bg=True):
    """A competition plate seen from the front, lit from below, with the forge slash."""
    n = size * 2
    im = Image.new('RGBA', (n, n), (8, 9, 11, 255 if bg else 0))
    c = n / 2
    R = n * .385 * scale
    if bg:
        g = Image.new('L', (n, n), 0)
        ImageDraw.Draw(g).ellipse((c - R * 1.25, c - R * .6, c + R * 1.25, c + R * 1.9), fill=120)
        g = g.filter(ImageFilter.GaussianBlur(n * .09))
        im.paste(Image.new('RGBA', (n, n), (160, 50, 6, 255)), (0, 0), g)
    d = ImageDraw.Draw(im)
    rings = [(1.0, (255, 148, 70), (196, 60, 8)), (.93, (24, 25, 29), (14, 15, 18)), (.80, (44, 46, 52), (26, 27, 31)), (.74, (20, 21, 25), (12, 13, 15))]
    for k, top, bot in rings:
        r = R * k
        layer = Image.new('RGBA', (n, n))
        ld = ImageDraw.Draw(layer)
        for y in range(int(c - r), int(c + r) + 1):
            h = math.sqrt(max(0, r * r - (y - c) ** 2))
            ld.line((c - h, y, c + h, y), fill=(*lerp(top, bot, (y - c + r) / (2 * r)), 255))
        im.alpha_composite(layer)
    d = ImageDraw.Draw(im)
    w, h = R * .30, R * 1.12
    for dx, col in ((-R * .27, (255, 255, 255, 255)), (R * .27, (249, 115, 22, 255))):
        x = c + dx
        sl = R * .20
        d.polygon([(x - w / 2 + sl, c - h / 2), (x + w / 2 + sl, c - h / 2), (x + w / 2 - sl, c + h / 2), (x - w / 2 - sl, c + h / 2)], fill=col)
    return im.resize((size, size), Image.LANCZOS)


os.makedirs(f'{ROOT}/assets/images', exist_ok=True)
os.makedirs(f'{ROOT}/public', exist_ok=True)
mark(S).convert('RGB').save(f'{ROOT}/assets/images/icon.png')
mark(S, .72, False).save(f'{ROOT}/assets/images/adaptive.png')
mark(512, 1.1, False).save(f'{ROOT}/assets/images/splash.png')
mark(64, 1.2, False).save(f'{ROOT}/assets/images/favicon.png')
for s in (192, 512):
    mark(s).convert('RGB').save(f'{ROOT}/public/icon-{s}.png')
mark(180).convert('RGB').save(f'{ROOT}/public/apple-touch-icon.png')
