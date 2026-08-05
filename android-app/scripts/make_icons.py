#!/usr/bin/env python3
"""Generate Stick Duel launcher icons + splash screen (pure PIL, no deps).

Outputs into the Capacitor android res tree:
  mipmap-*/ic_launcher.png          legacy launcher icon
  mipmap-*/ic_launcher_round.png    legacy round launcher icon
  mipmap-*/ic_launcher_foreground.png  adaptive-icon foreground layer
  drawable-nodpi/splash.png         launch splash (opaque navy + glow)
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.normpath(os.path.join(HERE, '..', 'android', 'app', 'src', 'main', 'res'))

S = 512  # master art size
NAVY_TOP = (34, 60, 120)   # #223c78
NAVY_BOT = (10, 18, 44)    # #0a122c
CYAN = (79, 195, 247)      # #4fc3f7 (game blast color)
WHITE = (255, 255, 255)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vertical_gradient(w, h, top, bottom):
    grad = Image.new('RGB', (1, h))
    for y in range(h):
        grad.putpixel((0, y), lerp(top, bottom, y / (h - 1)))
    return grad.resize((w, h), Image.LANCZOS).convert('RGBA')


def bg_master():
    """Rounded-square navy gradient background (the icon's backdrop)."""
    img = vertical_gradient(S, S, NAVY_TOP, NAVY_BOT)
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=118, fill=255)
    img.putalpha(mask)
    return img


def art_master():
    """Energy-blast motif (transparent bg): glow, rings, orb, sparkles."""
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cx = cy = S // 2

    # soft radial glow
    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([cx - 95, cy - 95, cx + 95, cy + 95], fill=CYAN + (75,))
    glow = glow.filter(ImageFilter.GaussianBlur(46))
    img.alpha_composite(glow)

    d = ImageDraw.Draw(img)
    # outer faint ring
    d.ellipse([cx - 186, cy - 186, cx + 186, cy + 186], outline=CYAN + (110,), width=6)
    # main shockwave ring
    d.ellipse([cx - 150, cy - 150, cx + 150, cy + 150], outline=CYAN + (255,), width=16)
    # orb layers
    d.ellipse([cx - 78, cy - 78, cx + 78, cy + 78], fill=(99, 200, 255, 255))
    d.ellipse([cx - 52, cy - 52, cx + 52, cy + 52], fill=(143, 217, 255, 255))
    d.ellipse([cx - 34, cy - 34, cx + 34, cy + 34], fill=WHITE + (255,))
    # sparkles
    for ang in (math.radians(a) for a in (35, 130, 215, 310)):
        x = cx + math.cos(ang) * 176
        y = cy + math.sin(ang) * 176
        d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=WHITE + (215,))
    return img


def full_icon(size):
    img = bg_master().resize((size, size), Image.LANCZOS)
    img.alpha_composite(art_master().resize((size, size), Image.LANCZOS))
    return img


def round_icon(size):
    img = full_icon(size)
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size - 1, size - 1], fill=255)
    img.putalpha(mask)
    return img


def splash():
    W, H = 1440, 2560
    img = vertical_gradient(W, H, NAVY_TOP, NAVY_BOT)
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([W / 2 - 240, H / 2 - 240, W / 2 + 240, H / 2 + 240],
                                 fill=CYAN + (58,))
    glow = glow.filter(ImageFilter.GaussianBlur(95))
    img.alpha_composite(glow)
    return img.convert('RGB')


def main():
    mipmap_sizes = {'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96,
                    'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192}
    fg_sizes = {'mipmap-mdpi': 108, 'mipmap-hdpi': 162, 'mipmap-xhdpi': 216,
                'mipmap-xxhdpi': 324, 'mipmap-xxxhdpi': 432}

    for folder, size in mipmap_sizes.items():
        out = os.path.join(RES, folder)
        full_icon(size).save(os.path.join(out, 'ic_launcher.png'))
        round_icon(size).save(os.path.join(out, 'ic_launcher_round.png'))
        print('wrote', os.path.join(folder, 'ic_launcher*.png'), size)

    for folder, size in fg_sizes.items():
        out = os.path.join(RES, folder)
        art_master().resize((size, size), Image.LANCZOS).save(
            os.path.join(out, 'ic_launcher_foreground.png'))
        print('wrote', os.path.join(folder, 'ic_launcher_foreground.png'), size)

    nodpi = os.path.join(RES, 'drawable-nodpi')
    os.makedirs(nodpi, exist_ok=True)
    splash().save(os.path.join(nodpi, 'splash.png'))
    print('wrote drawable-nodpi/splash.png')


if __name__ == '__main__':
    main()
