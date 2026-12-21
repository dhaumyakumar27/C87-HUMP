#!/usr/bin/env python3
"""
Weather & unify flashy/modern tiles in web/assets/c87_tileset.png to match the
weathered WW2 olive-drab steel, aged brass, oxidized rust, and dark gunmetal palette
of the C-87 F01..F10 die-cut equipment and door_lock_panel.png.

Preserves exact 512x576 (16x18 @ 32px) tile layout and alpha transparency.
Saves a one-time backup of the original tileset in the conversation scratch folder.
"""

import colorsys
import os
import random
import shutil
from PIL import Image, ImageDraw

TILESET_PATH = "/home/dhaumya/120/web/assets/c87_tileset.png"
BACKUP_PATH = "/home/dhaumya/.gemini/antigravity/brain/70eb0aed-d687-4c21-9041-061921be33fd/scratch/c87_tileset_orig.png"
TW, TH, COLS = 32, 32, 16


def gid_box(gid: int):
    idx = gid - 1
    return (idx % COLS) * TW, (idx // COLS) * TH


def clamp_byte(v):
    return max(0, min(255, int(round(v))))


def remap_hsv(im: Image.Image, gid: int, fn):
    x0, y0 = gid_box(gid)
    px = im.load()
    for y in range(y0, y0 + TH):
        for x in range(x0, x0 + TW):
            r, g, b, a = px[x, y]
            if a < 10:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            nr, ng, nb = fn(h, s, v, r, g, b, x - x0, y - y0)
            px[x, y] = (clamp_byte(nr), clamp_byte(ng), clamp_byte(nb), a)


def vintage_tone(h, s, v, r, g, b, sat_mult=0.52, val_mult=0.82, warmth=0.05):
    """Pull vivid modern neon colors toward muted weathered WW2 olive/amber/gunmetal."""
    # Preserve dark outlines cleanly
    if v < 0.16:
        return r * 0.92, g * 0.94, b * 0.90
    ns = max(0.0, min(0.68, s * sat_mult))
    nv = max(0.06, min(0.84, v * val_mult))
    rr, gg, bb = colorsys.hsv_to_rgb(h, ns, nv)
    # Blend subtly toward weathered olive-warm charcoal (66, 70, 56)
    rr = rr * 255 * (1 - warmth) + 66 * warmth
    gg = gg * 255 * (1 - warmth) + 70 * warmth
    bb = bb * 255 * (1 - warmth) + 56 * warmth
    return rr, gg, bb


def repaint_conduits(im: Image.Image):
    """Replace neon red/lime/orange striped pipes (57, 60, 61) with cloth-braided copper/olive looms."""
    for gid in (57, 60, 61):
        def fn(h, s, v, r, g, b, lx, ly, gid=gid):
            if v < 0.22:
                return 22, 26, 24
            # Green lime -> drab sage braided loom
            if 0.20 <= h <= 0.45 and s > 0.35:
                nr, ng, nb = (74, 96, 62)
            # Red stripe -> oxidized rust-crimson cloth cable
            elif (h <= 0.06 or h >= 0.92) and s > 0.35:
                nr, ng, nb = (118, 56, 44)
            # Bright orange/yellow -> aged ochre/brass conduit
            elif 0.06 < h < 0.20 and s > 0.35:
                nr, ng, nb = (142, 108, 54)
            else:
                nr, ng, nb = vintage_tone(h, s, v, r, g, b, 0.48, 0.80, 0.14)
            # Add subtle braided diagonal crosshatch sheen
            if (lx + ly) % 4 == 0:
                nr *= 0.86; ng *= 0.86; nb *= 0.86
            elif (lx - ly) % 6 == 0:
                nr *= 1.08; ng *= 1.08; nb *= 1.06
            return nr, ng, nb
        remap_hsv(im, gid, fn)


def repaint_ladders(im: Image.Image):
    """Replace bright toy-yellow ladders (73, 74) with weathered iron rails & aged brass rungs."""
    for gid in (73, 74):
        def fn(h, s, v, r, g, b, lx, ly):
            if v < 0.22:
                return 20, 24, 22
            # Bright yellow/gold -> aged tarnished brass/gunmetal iron
            if 0.08 <= h <= 0.20 and s > 0.35:
                shade = 0.84 if (ly % 4 == 3) else 1.04 if (ly % 4 == 1) else 0.96
                return 134 * shade, 114 * shade, 68 * shade
            return vintage_tone(h, s, v, r, g, b, 0.45, 0.78, 0.20)
        remap_hsv(im, gid, fn)


def repaint_cockpit_glass(im: Image.Image):
    """Soften bright cyan cockpit panes (46, 47) into frosted Himalayan slate-blue glass."""
    for gid in (46, 47):
        def fn(h, s, v, r, g, b, lx, ly):
            if v < 0.28:
                return 34, 42, 46
            # Subtle frost diagonal streak + dusty blue-slate tint
            rr, gg, bb = vintage_tone(h, s, v, r, g, b, 0.44, 0.74, 0.16)
            if (lx + ly) in (14, 15, 38, 39):
                rr += 18; gg += 22; bb += 24
            return rr, gg, bb
        remap_hsv(im, gid, fn)


def repaint_toolbox_area(im: Image.Image):
    """Fully repaint aft mechanic's workbench, pegboard & toolchests (GIDs 113..120) to match F10."""
    d = ImageDraw.Draw(im)
    rng = random.Random(113)

    def clear_tile(gid):
        x0, y0 = gid_box(gid)
        d.rectangle([x0, y0, x0 + 31, y0 + 31], fill=(0, 0, 0, 0))
        return x0, y0

    def steel_plate(x, y, w, h, base=(68, 76, 62), rim=(104, 114, 92)):
        d.rectangle([x, y, x + w - 1, y + h - 1], fill=base, outline=(22, 26, 24), width=1)
        d.line([(x + 1, y + 1), (x + w - 2, y + 1)], fill=rim, width=1)
        d.line([(x + 1, y + 1), (x + 1, y + h - 2)], fill=rim, width=1)
        # tiny corner rivets
        for rx, ry in [(x + 2, y + 2), (x + w - 3, y + 2), (x + 2, y + h - 3), (x + w - 3, y + h - 3)]:
            d.point((rx, ry), fill=(138, 146, 128))

    # GID 114: Weathered gunmetal tool pegboard (wrenches & screwdriver)
    x0, y0 = clear_tile(114)
    steel_plate(x0 + 1, y0 + 3, 30, 26, base=(44, 50, 46), rim=(84, 94, 78))
    for gy in range(y0 + 7, y0 + 26, 5):
        for gx in range(x0 + 5, x0 + 28, 5):
            d.point((gx, gy), fill=(26, 30, 28))
    # 2 hanging steel wrenches + brass-handled screwdriver
    for wx, wh in [(x0 + 7, 17), (x0 + 14, 14)]:
        d.rectangle([wx, y0 + 7, wx + 2, y0 + 7 + wh], fill=(142, 150, 148), outline=(22, 26, 24))
        d.ellipse([wx - 2, y0 + 5, wx + 4, y0 + 10], fill=(154, 162, 158), outline=(22, 26, 24))
    d.rectangle([x0 + 22, y0 + 7, x0 + 25, y0 + 14], fill=(148, 108, 48), outline=(22, 26, 24))
    d.line([(x0 + 23, y0 + 15), (x0 + 23, y0 + 25)], fill=(152, 160, 158), width=2)

    # GID 115: Riveted olive-steel tray pegboard (hacksaw, caliper, oil rag)
    x0, y0 = clear_tile(115)
    steel_plate(x0 + 1, y0 + 3, 30, 26, base=(44, 50, 46), rim=(84, 94, 78))
    # Hacksaw horizontal
    d.rectangle([x0 + 5, y0 + 8, x0 + 22, y0 + 10], fill=(116, 60, 44), outline=(22, 26, 24))
    d.line([(x0 + 6, y0 + 13), (x0 + 24, y0 + 13)], fill=(158, 166, 162), width=1)
    d.rectangle([x0 + 22, y0 + 8, x0 + 27, y0 + 14], fill=(138, 114, 62), outline=(22, 26, 24))
    # Brass ruler & pliers
    d.rectangle([x0 + 6, y0 + 20, x0 + 26, y0 + 23], fill=(158, 130, 68), outline=(22, 26, 24))

    # GID 118: Hanging hammer & brass square pegboard
    x0, y0 = clear_tile(118)
    steel_plate(x0 + 1, y0 + 3, 30, 26, base=(44, 50, 46), rim=(84, 94, 78))
    d.rectangle([x0 + 7, y0 + 8, x0 + 18, y0 + 12], fill=(92, 98, 96), outline=(22, 26, 24))
    d.rectangle([x0 + 11, y0 + 12, x0 + 14, y0 + 25], fill=(122, 90, 52), outline=(22, 26, 24))
    d.line([(x0 + 23, y0 + 7), (x0 + 23, y0 + 25)], fill=(158, 132, 70), width=2)
    d.line([(x0 + 19, y0 + 25), (x0 + 25, y0 + 25)], fill=(158, 132, 70), width=2)

    # GID 116: Weathered crimson-rust mechanic's drawer chest + oiled walnut bench top
    x0, y0 = clear_tile(116)
    d.rectangle([x0, y0 + 5, x0 + 31, y0 + 10], fill=(104, 78, 48), outline=(22, 26, 24))
    d.line([(x0 + 1, y0 + 6), (x0 + 30, y0 + 6)], fill=(138, 108, 68))
    steel_plate(x0 + 1, y0 + 10, 30, 22, base=(108, 48, 38), rim=(142, 68, 52))
    for dy in (14, 20, 26):
        d.line([(x0 + 3, y0 + dy), (x0 + 28, y0 + dy)], fill=(26, 22, 20))
        d.rectangle([x0 + 11, y0 + dy - 3, x0 + 20, y0 + dy - 1], fill=(168, 140, 74))

    # GID 117: Oiled bench top + olive steel cabinet + vintage brass oil can
    x0, y0 = clear_tile(117)
    d.rectangle([x0, y0 + 5, x0 + 31, y0 + 10], fill=(104, 78, 48), outline=(22, 26, 24))
    steel_plate(x0 + 1, y0 + 10, 30, 22, base=(64, 74, 58), rim=(98, 108, 86))
    for vx in range(x0 + 6, x0 + 26, 5):
        d.line([(vx, y0 + 14), (vx, y0 + 26)], fill=(30, 36, 32), width=2)
    # tiny brass oil can sitting on top
    d.rectangle([x0 + 18, y0 + 1, x0 + 25, y0 + 5], fill=(172, 138, 66), outline=(22, 26, 24))
    d.line([(x0 + 22, y0), (x0 + 27, y0 - 1)], fill=(192, 158, 82))

    # GID 119: Aged olive-drab & oxidized red fuel/solvent jerry cans
    x0, y0 = clear_tile(119)
    steel_plate(x0 + 2, y0 + 8, 12, 23, base=(74, 86, 62), rim=(108, 120, 88))
    d.rectangle([x0 + 5, y0 + 5, x0 + 10, y0 + 8], fill=(116, 124, 108), outline=(22, 26, 24))
    steel_plate(x0 + 17, y0 + 8, 12, 23, base=(122, 54, 42), rim=(154, 76, 58))
    d.rectangle([x0 + 20, y0 + 5, x0 + 25, y0 + 8], fill=(166, 136, 72), outline=(22, 26, 24))

    # GID 120: Small weathered olive/rust toolbox on bench
    x0, y0 = clear_tile(120)
    steel_plate(x0 + 3, y0 + 16, 26, 15, base=(96, 52, 40), rim=(134, 76, 58))
    d.line([(x0 + 9, y0 + 12), (x0 + 22, y0 + 12)], fill=(156, 132, 74), width=2)
    d.line([(x0 + 9, y0 + 12), (x0 + 9, y0 + 16)], fill=(120, 104, 62), width=2)
    d.line([(x0 + 22, y0 + 12), (x0 + 22, y0 + 16)], fill=(120, 104, 62), width=2)

    # GID 113: Vintage brass-dial bench meter box
    x0, y0 = clear_tile(113)
    steel_plate(x0 + 4, y0 + 8, 24, 22, base=(62, 70, 58), rim=(98, 108, 88))
    d.ellipse([x0 + 9, y0 + 12, x0 + 22, y0 + 25], fill=(224, 214, 182), outline=(22, 26, 24))
    d.line([(x0 + 15, y0 + 19), (x0 + 19, y0 + 14)], fill=(176, 48, 38), width=2)

    # Sprinkle subtle rust flecks across the repainted tool area
    for gid in range(113, 121):
        rx0, ry0 = gid_box(gid)
        px = im.load()
        for _ in range(10):
            tx, ty = rx0 + rng.randint(2, 29), ry0 + rng.randint(5, 29)
            if px[tx, ty][3] > 200 and sum(px[tx, ty][:3]) > 110:
                px[tx, ty] = (98, 58, 36, 255)


def main():
    if not os.path.isfile(BACKUP_PATH):
        os.makedirs(os.path.dirname(BACKUP_PATH), exist_ok=True)
        shutil.copy2(TILESET_PATH, BACKUP_PATH)
        print("Backed up original tileset to", BACKUP_PATH)

    im = Image.open(BACKUP_PATH).convert("RGBA")

    # 1. Weathered conduits, ladders, cockpit glass, and bespoke toolbox repaint
    repaint_conduits(im)
    repaint_ladders(im)
    repaint_cockpit_glass(im)
    repaint_toolbox_area(im)

    # 2. Muted WW2 crates, drums, floor boxes, foreground props (81..96, 137..142)
    for gid in list(range(81, 97)) + list(range(137, 143)):
        remap_hsv(im, gid, lambda h, s, v, r, g, b, x, y: vintage_tone(h, s, v, r, g, b, 0.44, 0.78, 0.24))

    # 3. Legacy wall gauges, cabinets & torn sparking wire indicators (97..112, 122..124)
    for gid in list(range(97, 113)) + [122, 123, 124]:
        remap_hsv(im, gid, lambda h, s, v, r, g, b, x, y: vintage_tone(h, s, v, r, g, b, 0.42, 0.78, 0.22))

    # 4. Gently age railings (70, 71, 72) & interior deck stripes so they blend smoothly
    for gid in (70, 71, 72):
        remap_hsv(im, gid, lambda h, s, v, r, g, b, x, y: vintage_tone(h, s, v, r, g, b, 0.40, 0.80, 0.16))

    # 5. Subtle cool grime softening on snow-wheel struts (65..67)
    for gid in (65, 66, 67):
        remap_hsv(im, gid, lambda h, s, v, r, g, b, x, y: vintage_tone(h, s, v, r, g, b, 0.48, 0.88, 0.12))

    im.save(TILESET_PATH, optimize=True)
    print(f"Weathered tileset saved: {TILESET_PATH} ({os.path.getsize(TILESET_PATH):,} B)")


if __name__ == "__main__":
    main()
