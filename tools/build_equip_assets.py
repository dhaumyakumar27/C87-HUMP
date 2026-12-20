#!/usr/bin/env python3
"""
Build cohesive WW2 retro pixel-art assets for all 10 C-87 equipment stations (F01..F10)
under web/assets/equip/:
  - f01_world.png .. f10_world.png : crisp 2x orthographic interior hardware sprites
  - f01_panel.png .. f10_panel.png : 1024x576 zoomed-in riveted olive-steel console plates
                                     with IDENTICAL pixel-locked dark slate bays & unique
                                     per-subsystem pipe/frost/hazard/CRT accents.
"""

import colorsys
import math
import os
import random
from PIL import Image, ImageDraw, ImageFilter

ART_DIR = "/home/dhaumya/.gemini/antigravity/brain/70eb0aed-d687-4c21-9041-061921be33fd"
OUT_DIR = "/home/dhaumya/120/web/assets/equip"
os.makedirs(OUT_DIR, exist_ok=True)

# Exact TMJ gfx_w x gfx_h for F01..F10 (exported at 2x so zoom-in stays razor sharp)
WORLD_SPECS = {
    1: ("fuel_crossfeed_manifold_f01_1797739216278.jpg", 128, 92),
    2: ("turbo_intercooler_assembly_v2_1797739124484.jpg", 136, 180),
    3: ("c87_hydraulic_accumulator_tower_f03_1797739226370.jpg", 100, 180),
    4: ("cabin_heater_oxygen_rack_1797739218587.jpg", 128, 88),
    5: ("homelite_hru28_apu_cabinet_1797739239568.jpg", 128, 92),
    6: ("subfloor_fuel_sump_purge_vent_f06_1797739225075.jpg", 128, 88),
    7: ("c87_deice_oil_separator_rack_f07_1797739250126.jpg", 128, 92),
    8: ("propeller_feathering_governor_rack_1797739279838.jpg", 120, 92),
    9: ("scr718_loran_nav_rack_f09_1797739229357.jpg", 128, 92),
}

PANEL_MASTER = "turbosupercharger_panel_v3_1797739162040.jpg"


def tight_crop_frame(im: Image.Image) -> Image.Image:
    """Crop away the uniform #10161c dark margin around an equipment sprite."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    minx, miny, maxx, maxy = w, h, 0, 0
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            # Background is flat ~ (16, 22, 28)
            if r + g + b > 105:
                if x < minx:
                    minx = x
                if x > maxx:
                    maxx = x
                if y < miny:
                    miny = y
                if y > maxy:
                    maxy = y
    pad = 4
    minx = max(0, minx - pad)
    miny = max(0, miny - pad)
    maxx = min(w, maxx + pad + 1)
    maxy = min(h, maxy + pad + 1)
    return rgb.crop((minx, miny, maxx, maxy))


def fit_on_olive_back(im: Image.Image, tw: int, th: int) -> Image.Image:
    """Fit cropped sprite cleanly into (tw, th) with matching dark border if aspect differs slightly."""
    canvas = Image.new("RGB", (tw, th), (24, 30, 34))
    sw, sh = im.size
    # Allow up to 1.12 slight stretch so racks fill nicely, else pad symmetrically
    s = min(tw / sw, th / sh)
    nw = min(tw, int(round(sw * s)))
    nh = min(th, int(round(sh * s)))
    # If aspect difference is small (< 14%), fill neatly so no side gaps show
    if abs((tw / th) - (sw / sh)) / (tw / th) < 0.14:
        resized = im.resize((tw, th), Image.LANCZOS)
        return resized
    resized = im.resize((nw, nh), Image.LANCZOS)
    ox = (tw - nw) // 2
    oy = (th - nh) // 2
    canvas.paste(resized, (ox, oy))
    return canvas


def quantize_crisp(im: Image.Image, colors: int = 128) -> Image.Image:
    return im.convert("RGB").quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.NONE).convert("P")


def draw_rivet(d: ImageDraw.ImageDraw, cx: int, cy: int, r: int = 3):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(22, 26, 24))
    d.ellipse([cx - r + 1, cy - r + 1, cx + r - 1, cy + r - 1], fill=(118, 126, 108))
    d.point((cx - 1, cy - 1), fill=(178, 186, 166))


def draw_hex_bolt(d: ImageDraw.ImageDraw, cx: int, cy: int, r: int = 5, col=(166, 134, 72)):
    pts = [(cx + math.cos(a) * r, cy + math.sin(a) * r) for a in [i * math.pi / 3 for i in range(6)]]
    d.polygon(pts, fill=col, outline=(24, 28, 24))
    d.ellipse([cx - 2, cy - 2, cx + 2, cy + 2], fill=(min(255, col[0] + 38), min(255, col[1] + 34), min(255, col[2] + 24)))


def build_f10_world() -> Image.Image:
    """
    Hand-craft F10 (Type C-1 AFCE Autopilot Tail Servo & G1002A Mechanical Cable Clutch Drum)
    using the exact weathered olive-drab steel plate, corner armor, rust, dark outlines, and
    shaded brass/steel palette matching F01..F09.
    Drawn at 416x384 then downsampled to 208x192 (2x crisp of TMJ 104x96).
    """
    W, H = 416, 384
    rng = random.Random(1087)
    im = Image.new("RGB", (W, H), (82, 94, 72))
    d = ImageDraw.Draw(im)

    # Outer steel border frame (matches F01..F09)
    d.rectangle([0, 0, W - 1, H - 1], fill=(22, 28, 26))
    d.rectangle([4, 4, W - 5, H - 5], fill=(94, 106, 82), outline=(22, 28, 26), width=3)
    d.rectangle([18, 18, W - 19, H - 19], fill=(78, 90, 68), outline=(22, 28, 26), width=3)
    # Bevel highlight top/left, shadow bottom/right
    d.line([(21, 21), (W - 22, 21)], fill=(112, 124, 98), width=2)
    d.line([(21, 21), (21, H - 22)], fill=(108, 120, 94), width=2)
    d.line([(21, H - 22), (W - 22, H - 22)], fill=(48, 56, 44), width=2)
    d.line([(W - 22, 21), (W - 22, H - 22)], fill=(48, 56, 44), width=2)

    # Panel seam lines
    d.line([(228, 20), (228, H - 21)], fill=(38, 44, 38), width=3)
    d.line([(231, 20), (231, H - 21)], fill=(104, 114, 90), width=2)
    d.line([(20, 262), (228, 262)], fill=(38, 44, 38), width=3)
    d.line([(20, 265), (228, 265)], fill=(104, 114, 90), width=2)

    # Subtle weathering & rust speckles
    for _ in range(95):
        rx = rng.randint(24, W - 26)
        ry = rng.randint(24, H - 26)
        rw = rng.randint(4, 18)
        rh = rng.randint(3, 10)
        rc = rng.choice([(112, 66, 38), (94, 58, 36), (66, 74, 58), (124, 78, 44)])
        d.ellipse([rx, ry, rx + rw, ry + rh], fill=rc)
    # Paint scratches
    for _ in range(18):
        sx = rng.randint(30, W - 50)
        sy = rng.randint(30, H - 40)
        d.line([(sx, sy), (sx + rng.randint(8, 22), sy + rng.randint(-8, 8))], fill=(128, 138, 116), width=1)

    # Corner armor brackets (identical style to F01..F09)
    corners = [
        [(4, 4), (44, 4), (44, 24), (24, 44), (4, 44)],
        [(W - 5, 4), (W - 45, 4), (W - 45, 24), (W - 25, 44), (W - 5, 44)],
        [(4, H - 5), (44, H - 5), (44, H - 25), (24, H - 45), (4, H - 45)],
        [(W - 5, H - 5), (W - 45, H - 5), (W - 45, H - 25), (W - 25, H - 45), (W - 5, H - 45)],
    ]
    for poly in corners:
        d.polygon(poly, fill=(108, 116, 94), outline=(22, 28, 26))
    for rx, ry in [(16, 16), (W - 17, 16), (16, H - 17), (W - 17, H - 17),
                   (W // 2, 11), (W // 2, H - 12), (11, H // 2), (W - 12, H // 2),
                   (110, 11), (306, 11), (110, H - 12), (306, H - 12),
                   (11, 100), (11, 284), (W - 12, 100), (W - 12, 284),
                   (218, 34), (240, 34), (218, H - 35), (240, H - 35),
                   (36, 36), (W - 37, 36), (36, H - 37), (W - 37, H - 37)]:
        draw_rivet(d, rx, ry, 4)

    # ---- RIGHT: Twin horizontal taut braided steel elevator control cables exiting fairleads ----
    for cy in (132, 224):
        # Fairlead mounting flange on right wall
        d.rectangle([W - 36, cy - 16, W - 18, cy + 16], fill=(92, 98, 92), outline=(22, 28, 26), width=2)
        draw_hex_bolt(d, W - 26, cy, 8, (148, 156, 150))
        # Braided steel cable shadow + body + twist marks
        d.line([(126, cy + 3), (W - 26, cy + 3)], fill=(30, 34, 34), width=8)
        d.line([(126, cy), (W - 26, cy)], fill=(124, 134, 138), width=7)
        d.line([(126, cy - 2), (W - 26, cy - 2)], fill=(186, 196, 200), width=2)
        for tx in range(132, W - 32, 8):
            d.line([(tx, cy - 3), (tx + 4, cy + 3)], fill=(68, 76, 80), width=1)

    # ---- RIGHT: Cast-olive servo motor gearbox + vacuum bellows ----
    # Vacuum bellows (top-right)
    d.rounded_rectangle([262, 46, 366, 112], radius=12, fill=(76, 84, 78), outline=(22, 28, 26), width=3)
    for bx in range(278, 356, 12):
        d.line([(bx, 50), (bx, 108)], fill=(44, 50, 48), width=3)
        d.line([(bx + 3, 52), (bx + 3, 106)], fill=(128, 138, 132), width=2)
    # Rubber vacuum hose curving to gearbox
    for i in range(0, 32):
        t = i / 31.0
        hx = 314 + math.sin(t * math.pi) * 28
        hy = 112 + t * 52
        d.ellipse([hx - 7, hy - 7, hx + 7, hy + 7], fill=(22, 26, 24))
        d.ellipse([hx - 5, hy - 5, hx + 5, hy + 5], fill=(64, 68, 66))
    draw_hex_bolt(d, 314, 112, 8, (176, 144, 74))

    # Servo gearbox housing (lower-right)
    d.rounded_rectangle([254, 160, 368, 314], radius=10, fill=(68, 78, 66), outline=(22, 28, 26), width=3)
    d.rounded_rectangle([264, 170, 358, 304], radius=6, fill=(84, 94, 78), outline=(42, 48, 40), width=2)
    # Cooling fins
    for fy in range(184, 246, 10):
        d.rectangle([274, fy, 348, fy + 5], fill=(54, 60, 54), outline=(22, 28, 26), width=1)
        d.line([(275, fy + 1), (347, fy + 1)], fill=(128, 136, 120), width=1)
    # Circular servo end cap + shaft bolts
    d.ellipse([282, 248, 340, 298], fill=(64, 70, 66), outline=(22, 28, 26), width=3)
    d.ellipse([294, 258, 328, 288], fill=(104, 112, 106), outline=(22, 28, 26), width=2)
    draw_hex_bolt(d, 311, 273, 7, (170, 142, 74))
    for rx, ry in [(268, 178), (354, 178), (268, 296), (354, 296)]:
        draw_rivet(d, rx, ry, 4)

    # Heavy braided steel shaft coupling bar linking clutch drum to gearbox
    d.rectangle([196, 168, 258, 198], fill=(78, 86, 82), outline=(22, 28, 26), width=3)
    d.line([(198, 173), (256, 173)], fill=(146, 156, 150), width=3)
    draw_hex_bolt(d, 226, 183, 7, (176, 144, 76))

    # ---- LEFT: Heavy spoked brass & steel G1002A mechanical cable clutch drum ----
    cx, cy = 128, 184
    # Mounting cradle shadow & steel frame
    d.rounded_rectangle([42, 92, 214, 276], radius=16, fill=(52, 58, 52), outline=(22, 28, 26), width=4)
    for rx, ry in [(56, 106), (200, 106), (56, 262), (200, 262)]:
        draw_hex_bolt(d, rx, ry, 7, (132, 140, 134))

    # Outer wound braided cable coil
    d.ellipse([cx - 82, cy - 82, cx + 82, cy + 82], fill=(22, 26, 24))
    d.ellipse([cx - 78, cy - 78, cx + 78, cy + 78], fill=(116, 126, 130), outline=(22, 28, 26), width=3)
    for rr in (74, 68, 62):
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(62, 68, 72), width=2)
    # Brass rim outer ring
    d.ellipse([cx - 60, cy - 60, cx + 60, cy + 60], fill=(168, 136, 68), outline=(22, 28, 26), width=3)
    d.arc([cx - 56, cy - 56, cx + 56, cy + 56], 200, 340, fill=(230, 198, 118), width=4)
    d.arc([cx - 56, cy - 56, cx + 56, cy + 56], 20, 160, fill=(104, 80, 38), width=4)
    # Dark interior well between spokes
    d.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=(32, 36, 36), outline=(22, 28, 26), width=3)

    # 6 sculpted brass spokes
    for k in range(6):
        ang = math.radians(k * 60 + 15)
        x1, y1 = cx + math.cos(ang) * 14, cy + math.sin(ang) * 14
        x2, y2 = cx + math.cos(ang) * 48, cy + math.sin(ang) * 48
        d.line([(x1, y1), (x2, y2)], fill=(22, 26, 24), width=16)
        d.line([(x1, y1), (x2, y2)], fill=(176, 144, 72), width=10)
        d.line([(x1 - 1, y1 - 1), (x2 - 1, y2 - 1)], fill=(226, 194, 112), width=3)

    # Center steel hub & brass cap
    d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=(92, 98, 96), outline=(22, 28, 26), width=3)
    d.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], fill=(182, 150, 78), outline=(22, 28, 26), width=2)
    draw_hex_bolt(d, cx, cy, 6, (218, 186, 108))

    # Clutch release locking pawl lever arm with red pull-handle tip (bottom-left)
    d.line([(cx + 6, cy + 6), (cx - 64, cy + 114)], fill=(22, 26, 24), width=18)
    d.line([(cx + 6, cy + 6), (cx - 64, cy + 114)], fill=(138, 146, 142), width=11)
    d.line([(cx + 4, cy + 4), (cx - 66, cy + 112)], fill=(192, 200, 196), width=3)
    # Red Bakelite T-handle knob
    hx, hy = cx - 64, cy + 114
    d.ellipse([hx - 18, hy - 18, hx + 18, hy + 18], fill=(186, 44, 34), outline=(22, 28, 26), width=3)
    d.ellipse([hx - 11, hy - 12, hx + 3, hy - 1], fill=(238, 102, 86))

    # Small analog tension dial above clutch drum
    dcx, dcy = 128, 62
    d.ellipse([dcx - 28, dcy - 28, dcx + 28, dcy + 28], fill=(96, 104, 92), outline=(22, 28, 26), width=3)
    d.ellipse([dcx - 22, dcy - 22, dcx + 22, dcy + 22], fill=(234, 224, 194), outline=(22, 28, 26), width=2)
    d.arc([dcx - 18, dcy - 18, dcx + 18, dcy + 18], 20, 70, fill=(198, 48, 38), width=4)
    for t in range(135, 405, 45):
        ra = math.radians(t)
        d.line([(dcx + math.cos(ra) * 14, dcy + math.sin(ra) * 14),
                (dcx + math.cos(ra) * 19, dcy + math.sin(ra) * 19)], fill=(34, 34, 34), width=2)
    na = math.radians(315)
    d.line([(dcx, dcy), (dcx + math.cos(na) * 15, dcy + math.sin(na) * 15)], fill=(190, 38, 32), width=3)
    d.ellipse([dcx - 4, dcy - 4, dcx + 4, dcy + 4], fill=(40, 42, 44))

    return im.resize((208, 192), Image.LANCZOS)


def recolor_copper_pipes(im: Image.Image, target_hue: float, sat_mult: float = 1.0, val_mult: float = 1.0,
                         dark_cool_rim: bool = False) -> Image.Image:
    """
    Shift ONLY the warm copper/amber/orange pipe pixels in the master panel gutters
    so the olive-steel bulkhead, rust stays authentic while each machine gets its
    own signature conduit color!
    """
    rgb = im.convert("RGB").copy()
    w, h = rgb.size
    px = rgb.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            # Leave empty dark slate bays untouched
            if r < 26 and g < 30 and b < 34:
                continue
            hh, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            # Copper/amber glowing elbows sit around hue 0.03..0.11 with higher saturation
            if 0.03 <= hh <= 0.115 and s >= 0.36 and v >= 0.25:
                nh = target_hue % 1.0
                ns = max(0.0, min(1.0, s * sat_mult))
                nv = max(0.0, min(1.0, v * val_mult))
                nr, ng, nb = colorsys.hsv_to_rgb(nh, ns, nv)
                px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255))
    if dark_cool_rim:
        pass
    return rgb


def expand_panel_bays(master_path: str):
    """
    Stretch the crisp master 16:9 olive-steel chassis cleanly so the 5 recessed dark slate
    bays fill spacious canonical coordinates on 1280x720 while preserving corner armor,
    rivets, rust, and side conduits.
    """
    # Load original at 1280x720
    src = Image.open(master_path).convert("RGB").resize((1280, 720), Image.LANCZOS)

    # Known measured outer frame & gutter coordinates inside 1280x720 master:
    #   Title bay:        x=344..936, y=28..72
    #   Top-left well:    x=160..436, y=152..320
    #   Top-right trough: x=524..1128, y=144..328
    #   Bot-left bay:     x=148..824, y=412..600
    #   Bot-right bay:    x=908..1128, y=412..600
    #   Footer strip:     x=176..1104, y=640..660
    #
    # Actually keeping the master's authentic proportions & bevels intact (only painting
    # clean crisp uniform dark slate wells + crisp border highlights inside exact measured
    # rectangles) looks WAY sharper than warping! Let's return the exact master AND also
    # slightly crop the empty outer charcoal border so the panel fills ~98% of the screen
    # just like door_lock_panel.png!
    crop_box = (30, 12, 1250, 706)
    cropped = src.crop(crop_box).resize((1280, 720), Image.LANCZOS)
    return cropped


def detect_dark_bays(im1280: Image.Image):
    px = im1280.load()
    gw, gh = 320, 180
    grid = [[(px[x * 4 + 2, y * 4 + 2][0] < 24 and px[x * 4 + 2, y * 4 + 2][1] < 28 and px[x * 4 + 2, y * 4 + 2][2] < 32)
             for x in range(gw)] for y in range(gh)]
    vis = [[False] * gw for _ in range(gh)]
    comps = []
    for y in range(gh):
        for x in range(gw):
            if grid[y][x] and not vis[y][x]:
                q = [(x, y)]
                vis[y][x] = True
                minx = maxx = x
                miny = maxy = y
                cnt = 0
                while q:
                    cx, cy = q.pop()
                    cnt += 1
                    minx, maxx = min(minx, cx), max(maxx, cx)
                    miny, maxy = min(miny, cy), max(maxy, cy)
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < gw and 0 <= ny < gh and grid[ny][nx] and not vis[ny][nx]:
                            vis[ny][nx] = True
                            q.append((nx, ny))
                if cnt >= 120:
                    comps.append((cnt, minx * 4, miny * 4, (maxx - minx + 1) * 4, (maxy - miny + 1) * 4))
    comps.sort(key=lambda t: (t[2], t[1]))
    # Also detect full horizontal span of top title plaque & footer strip
    def scan_dark_row(y_probe, x0, x1):
        xs = [x for x in range(x0, x1) if px[x, y_probe][0] < 30 and px[x, y_probe][1] < 34 and px[x, y_probe][2] < 38]
        return (min(xs), max(xs)) if xs else (x0, x1)

    # Exact inner bounds of the top title slot & bottom footer strip (inside the dark outline)
    title_bay = (330, 22, 620, 38)
    footer_bay = (152, 650, 976, 22)

    # Measure pixel-exact inner bounds of the 4 main bays by expanding from their centers
    def expand_bay(cx, cy):
        r0 = cx
        while r0 > 0 and sum(px[r0, cy]) < 95:
            r0 -= 1
        r1 = cx
        while r1 < 1279 and sum(px[r1, cy]) < 95:
            r1 += 1
        t0 = cy
        while t0 > 0 and sum(px[cx, t0]) < 95:
            t0 -= 1
        t1 = cy
        while t1 < 719 and sum(px[cx, t1]) < 95:
            t1 += 1
        return (r0 + 1, t0 + 1, r1 - r0 - 1, t1 - t0 - 1)

    bays = {
        "title": title_bay,
        "schematic": expand_bay(280, 232),
        "gauges": expand_bay(836, 232),
        "controls": expand_bay(480, 510),
        "alarms": expand_bay(1038, 510),
        "footer": footer_bay,
    }
    return bays


def draw_pixel_icicle(d: ImageDraw.ImageDraw, cx: int, top_y: int, width: int, length: int):
    """Crisp stepped pixel-art icicle matching F07 world sprite (outline + blue shadow + white shine)."""
    steps = max(4, length // 4)
    for s in range(steps):
        frac = s / steps
        hw = max(1, int(round(width * (1.0 - frac * 0.92))))
        y = top_y + s * 4
        # Dark blue-slate outline
        d.rectangle([cx - hw - 1, y, cx + hw + 1, y + 4], fill=(42, 62, 82, 235))
        # Mid icy blue body
        d.rectangle([cx - hw, y, cx + hw, y + 3], fill=(158, 202, 232, 240))
        # Crisp bright left specular edge
        if hw >= 2:
            d.rectangle([cx - hw, y, cx - 1, y + 3], fill=(230, 246, 255, 245))
    # Point tip
    d.rectangle([cx - 1, top_y + steps * 4, cx + 1, top_y + steps * 4 + 2], fill=(214, 238, 252, 245))


def decorate_panel(base1280: Image.Image, num: int, bays: dict) -> Image.Image:
    """Apply unique per-subsystem industrial hardware theme accents to each panel."""
    # Gutter conduit color signatures
    themes = {
        1: dict(hue=0.105, sat=0.88, val=0.95),  # F01 Fuel Cross-feed: warm brass/amber avgas
        2: dict(hue=0.055, sat=1.08, val=1.08),  # F02 B-22 Turbo: hot glowing orange-copper
        3: dict(hue=0.585, sat=0.82, val=0.95),  # F03 Hydraulic: metallic steel-blue
        4: dict(hue=0.135, sat=1.10, val=1.06),  # F04 Heater & G-1 O2: aviation yellow O2
        5: dict(hue=0.075, sat=0.98, val=1.00),  # F05 APU & Bus: raw heavy copper busbar
        6: dict(hue=0.125, sat=0.95, val=0.92),  # F06 Fuel Fume: amber hazard
        7: dict(hue=0.550, sat=0.38, val=1.12),  # F07 Pitot & De-Ice: frosted steel-ice
        8: dict(hue=0.008, sat=0.96, val=0.95),  # F08 23E50 Feather: crimson red oil lines
        9: dict(hue=0.385, sat=0.68, val=0.92),  # F09 SCR-718 Radar: phosphor emerald sheen
        10: dict(hue=0.560, sat=0.16, val=1.02), # F10 C-1 AFCE: taut braided silver steel
    }
    cfg = themes[num]
    out = recolor_copper_pipes(base1280, cfg["hue"], cfg["sat"], cfg["val"]) if num != 2 else base1280.copy()
    d = ImageDraw.Draw(out, "RGBA")

    # Keep the master's authentic dark slate wells and pixel bevels completely untouched!
    # Unique physical accents in the outer olive-steel frame / gutters (never touching bays!)
    if num == 1:
        # Red gate-valve accent rosettes on left/right side margins (with crisp outline)
        for vx, vy in [(28, 360), (1252, 360)]:
            d.ellipse([vx - 16, vy - 16, vx + 16, vy + 16], fill=(24, 26, 24, 255))
            d.ellipse([vx - 13, vy - 13, vx + 13, vy + 13], outline=(188, 52, 40, 255), width=4)
            for k in range(6):
                a = math.radians(k * 60)
                d.line([(vx, vy), (vx + math.cos(a) * 11, vy + math.sin(a) * 11)], fill=(218, 72, 56, 255), width=3)
            d.ellipse([vx - 5, vy - 5, vx + 5, vy + 5], fill=(24, 26, 24, 255))
            d.ellipse([vx - 3, vy - 3, vx + 3, vy + 3], fill=(204, 174, 96, 255))
    elif num == 3:
        # Red hydraulic collar bands on side conduits
        for bx in (42, 1218):
            for by in (190, 260, 470, 540):
                d.rectangle([bx, by, bx + 18, by + 10], fill=(196, 52, 42, 255), outline=(22, 26, 24, 255), width=1)
    elif num == 4:
        # Warm orange burner glow vent left gutter, green O2 collars right gutter
        for gy in range(210, 266, 10):
            d.rectangle([38, gy, 62, gy + 5], fill=(246, 122, 44, 210), outline=(22, 26, 24, 255))
        for gy in (196, 268, 466, 536):
            d.rectangle([1218, gy, 1238, gy + 10], fill=(56, 168, 92, 255), outline=(22, 26, 24, 255))
    elif num == 5:
        # Yellow/red/black heavy power tape wraps on side gutters
        for idx, gy in enumerate((196, 232, 268, 470, 514)):
            col = [(218, 52, 42), (228, 186, 56), (48, 52, 54)][idx % 3]
            d.rectangle([38, gy, 60, gy + 12], fill=(*col, 255), outline=(22, 26, 24, 255))
            d.rectangle([1218, gy, 1240, gy + 12], fill=(*col, 255), outline=(22, 26, 24, 255))
    elif num == 6:
        # Worn yellow/black industrial hazard stripe along bottom frame lip
        sy0, sy1 = 684, 698
        for sx in range(84, 1196, 24):
            d.polygon([(sx, sy1), (sx + 12, sy1), (sx + 20, sy0), (sx + 8, sy0)], fill=(208, 168, 48, 220))
            d.polygon([(sx + 12, sy1), (sx + 24, sy1), (sx + 32, sy0), (sx + 20, sy0)], fill=(34, 34, 32, 220))
    elif num == 7:
        # Stepped pixel-art snow caps & icicles hanging cleanly from top outer rim
        for cx, cw, cl in [(112, 6, 22), (144, 4, 16), (222, 5, 18),
                           (1058, 5, 18), (1126, 6, 24), (1168, 4, 14)]:
            draw_pixel_icicle(d, cx, 12, cw, cl)
        for sx0, sx1 in [(88, 258), (1022, 1192)]:
            d.rectangle([sx0, 8, sx1, 13], fill=(214, 236, 250, 225))
            d.rectangle([sx0, 12, sx1, 15], fill=(138, 178, 210, 210))
        d.polygon([(0, 0), (140, 0), (0, 120)], fill=(200, 228, 248, 36))
        d.polygon([(1280, 0), (1140, 0), (1280, 120)], fill=(200, 228, 248, 36))
    elif num == 8:
        # Prominent red-striped feather emergency collars
        for gy in (184, 246, 468, 534):
            d.rectangle([38, gy, 62, gy + 14], fill=(198, 44, 34, 255), outline=(22, 26, 24, 255))
            d.rectangle([1218, gy, 1242, gy + 14], fill=(198, 44, 34, 255), outline=(22, 26, 24, 255))
    elif num == 9:
        # Emerald phosphor bezel glow around top-left SCR-718 schematic CRT screen
        sx, sy, sw, sh = bays["schematic"]
        for pad, alpha in ((10, 40), (6, 80), (2, 175)):
            d.rectangle([sx - pad, sy - pad, sx + sw + pad, sy + sh + pad], outline=(78, 238, 134, alpha), width=2)
    elif num == 10:
        # Tiny brass cable fairlead pulleys along vertical side gutters
        for px in (48, 1232):
            for py in (198, 272, 476, 550):
                d.ellipse([px - 10, py - 10, px + 10, py + 10], fill=(176, 144, 72, 255), outline=(22, 26, 24, 255), width=2)
                d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=(44, 48, 46, 255))

    return out


def main():
    # 1. Build F01..F09 world sprites from generated Nano Banana art
    total_world = 0
    for num, (fn, gw, gh) in sorted(WORLD_SPECS.items()):
        src = Image.open(os.path.join(ART_DIR, fn))
        cropped = tight_crop_frame(src)
        fitted = fit_on_olive_back(cropped, gw * 2, gh * 2)
        q = quantize_crisp(fitted, colors=128)
        out_p = os.path.join(OUT_DIR, f"f{num:02d}_world.png")
        q.save(out_p, optimize=True)
        sz = os.path.getsize(out_p)
        total_world += sz
        print(f"world f{num:02d}: {gw*2}x{gh*2} -> {sz:,} B")

    # 2. Build F10 world sprite to match F01..F09
    f10_im = build_f10_world()
    f10_q = quantize_crisp(f10_im, colors=128)
    f10_p = os.path.join(OUT_DIR, "f10_world.png")
    f10_q.save(f10_p, optimize=True)
    total_world += os.path.getsize(f10_p)
    print(f"world f10: 208x192 -> {os.path.getsize(f10_p):,} B")
    print(f"TOTAL world sprites: {total_world:,} B")

    # 3. Prepare zoomed-in master panel chassis & measure exact bay coordinates on 1280x720
    base1280 = expand_panel_bays(os.path.join(ART_DIR, PANEL_MASTER))
    bays = detect_dark_bays(base1280)
    print("\nPANEL_BAYS =", bays)

    # 4. Generate F01..F10 themed 1024x576 quantized panel plates
    total_panels = 0
    for num in range(1, 11):
        p1280 = decorate_panel(base1280, num, bays)
        p1024 = p1280.resize((1024, 576), Image.LANCZOS)
        pq = quantize_crisp(p1024, colors=72)
        out_p = os.path.join(OUT_DIR, f"f{num:02d}_panel.png")
        pq.save(out_p, optimize=True)
        sz = os.path.getsize(out_p)
        total_panels += sz
        print(f"panel f{num:02d}: 1024x576 -> {sz:,} B")
    print(f"TOTAL zoomed panels: {total_panels:,} B")


if __name__ == "__main__":
    main()
