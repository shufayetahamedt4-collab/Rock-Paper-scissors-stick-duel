#!/usr/bin/env python3
"""Generate Play Store listing assets (pure PIL):

  android-app/store/icon-512.png        512x512 full-bleed square app icon
  android-app/store/feature-graphic.png 1024x500 promotional banner
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'store'))
os.makedirs(OUT, exist_ok=True)

NAVY_TOP = (34, 60, 120)   # #223c78
NAVY_BOT = (10, 18, 44)    # #0a122c
CYAN = (79, 195, 247)
WHITE = (255, 255, 255)
GOLD = (255, 213, 79)

FONT_DIR = r'C:\Windows\Fonts'
def font(path, size):
    try:
        return ImageFont.truetype(os.path.join(FONT_DIR, path), size)
    except Exception:
        return ImageFont.load_default()


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vertical_gradient(w, h, top, bottom):
    grad = Image.new('RGB', (1, h))
    for y in range(h):
        grad.putpixel((0, y), lerp(top, bottom, y / (h - 1)))
    return grad.resize((w, h), Image.LANCZOS)


def blast_art(size, cx, cy, s, alpha=255):
    """The game's signature energy-blast orb (transparent bg)."""
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse(
        [cx - 95 * s, cy - 95 * s, cx + 95 * s, cy + 95 * s], fill=CYAN + (75,))
    glow = glow.filter(ImageFilter.GaussianBlur(46 * s))
    img.alpha_composite(glow)
    d = ImageDraw.Draw(img)
    d.ellipse([cx - 186 * s, cy - 186 * s, cx + 186 * s, cy + 186 * s],
              outline=CYAN + (int(110 * alpha / 255),), width=max(1, int(6 * s)))
    d.ellipse([cx - 150 * s, cy - 150 * s, cx + 150 * s, cy + 150 * s],
              outline=CYAN + (alpha,), width=max(1, int(16 * s)))
    d.ellipse([cx - 78 * s, cy - 78 * s, cx + 78 * s, cy + 78 * s],
              fill=(99, 200, 255, alpha))
    d.ellipse([cx - 52 * s, cy - 52 * s, cx + 52 * s, cy + 52 * s],
              fill=(143, 217, 255, alpha))
    d.ellipse([cx - 34 * s, cy - 34 * s, cx + 34 * s, cy + 34 * s],
              fill=(255, 255, 255, alpha))
    for ang in (math.radians(a) for a in (35, 130, 215, 310)):
        x = cx + math.cos(ang) * 176 * s
        y = cy + math.sin(ang) * 176 * s
        r = 9 * s
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, int(215 * alpha / 255)))
    return img


def make_icon():
    S = 512
    img = vertical_gradient(S, S, NAVY_TOP, NAVY_BOT).convert('RGBA')
    art = blast_art(S, S // 2, S // 2, 1.0)
    img.alpha_composite(art)
    img.convert('RGB').save(os.path.join(OUT, 'icon-512.png'))
    print('wrote store/icon-512.png')


def make_feature_graphic():
    W, H = 1024, 500
    img = vertical_gradient(W, H, NAVY_TOP, NAVY_BOT).convert('RGBA')

    # soft cyan ambience behind the orb (right third)
    amb = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(amb).ellipse([W * 0.72 - 240, H / 2 - 240, W * 0.72 + 240, H / 2 + 240],
                                fill=CYAN + (34,))
    amb = amb.filter(ImageFilter.GaussianBlur(80))
    img.alpha_composite(amb)

    # faint ground strip at the bottom (game arena feel)
    ground = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(ground).rectangle([0, int(H * 0.88), W, H], fill=(90, 170, 70, 160))
    ground = ground.filter(ImageFilter.GaussianBlur(3))
    img.alpha_composite(ground)

    d = ImageDraw.Draw(img)

    # --- title text (kept inside the safe middle zone) ---
    f_title = font('arialbd.ttf', 92)
    f_sub = font('arial.ttf', 40)
    f_tag = font('arial.ttf', 26)

    title = 'STICK DUEL'
    sub = 'ROCK  ·  PAPER  ·  SCISSORS'
    tag = 'Beat the CPU in a duel of hands!'

    # title with soft drop shadow
    for dx, dy in ((4, 5),):
        d.text((168 + dx, 120 + dy), title, font=f_title, fill=(0, 0, 20, 160))
    d.text((168, 120), title, font=f_title, fill=WHITE)

    d.text((170, 236), sub, font=f_sub, fill=CYAN)
    d.text((170, 296), tag, font=f_tag, fill=(215, 226, 246))

    # --- orb art on the right ---
    orb = blast_art(W, int(W * 0.72), int(H / 2) - 10, 1.35)
    img.alpha_composite(orb)

    img.convert('RGB').save(os.path.join(OUT, 'feature-graphic.png'))
    print('wrote store/feature-graphic.png')


if __name__ == '__main__':
    make_icon()
    make_feature_graphic()
