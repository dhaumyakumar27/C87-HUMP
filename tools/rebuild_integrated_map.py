#!/usr/bin/env python3
"""
1. Build 10 clean die-cut transparent RGBA equipment silhouettes (no boxy frames!):
     - web/assets/equip/f01_world.png .. f10_world.png  (2x crisp world map sprites)
     - web/assets/equip/f01_zoom.png  .. f10_zoom.png   (high-res direct zoom sprites)
   Removes obsolete generic rectangular f01_panel.png .. f10_panel.png.

2. Cleanly redesign web/assets/c87_interior.tmj so the fuselage and 10 equipments
   act as ONE integrated C-87 system:
     - Layer 8 wing moved strictly above ceiling (y <= 704) so nothing slices F07 or crew
     - Layer 5 old cartoon multi-tile machines (GID >= 161) cleared from behind F01..F10
     - Layer 6 foreground crates cleared from overlapping any machine or ladder
     - Layer 4 catwalk guardrails cleanly terminate at upper-deck equipment bays
     - Layer 3 builds recessed dark bulkhead alcoves + framing vertical ribs/conduits
     - Equipment_Inspect updated to exact aspect-locked diverse footprints & full-height towers

3. Render visual QA composites:
     - scratch/c87_integrated_after.png  (full cutaway fuselage)
     - scratch/c87_closeup_after.png     (same F02 / F07 / F05 crop as user screenshot)
"""

import collections
import json
import os
from PIL import Image, ImageDraw

ART_DIR = "/home/dhaumya/.gemini/antigravity/brain/70eb0aed-d687-4c21-9041-061921be33fd"
WEB_ROOT = "/home/dhaumya/120/web"
EQUIP_DIR = os.path.join(WEB_ROOT, "assets", "equip")
TMJ_PATH = os.path.join(WEB_ROOT, "assets", "c87_interior.tmj")
TILESET_PATH = os.path.join(WEB_ROOT, "assets", "c87_tileset.png")
SCRATCH = os.path.join(ART_DIR, "scratch")
os.makedirs(EQUIP_DIR, exist_ok=True)
os.makedirs(SCRATCH, exist_ok=True)

SRCS = {
    1: ("fuel_crossfeed_manifold_f01_1797739216278.jpg", True),
    2: ("turbo_intercooler_assembly_v2_1797739124484.jpg", True),
    3: ("c87_hydraulic_accumulator_tower_f03_1797739226370.jpg", True),
    4: ("cabin_heater_oxygen_rack_1797739218587.jpg", True),
    5: ("homelite_hru28_apu_cabinet_1797739239568.jpg", True),
    6: ("subfloor_fuel_sump_purge_vent_f06_1797739225075.jpg", True),
    7: ("c87_deice_oil_separator_rack_f07_1797739250126.jpg", True),
    8: ("propeller_feathering_governor_rack_1797739279838.jpg", True),
    9: ("scr718_loran_nav_rack_f09_1797739229357.jpg", True),
    10: ("c87_autopilot_servo_clutch_1797833731839.jpg", False),
}

# Exact diverse architectural bay placements on 2880x1216 map (0% aspect distortion!)
# (gfx_x, gfx_y, gfx_w, gfx_h, interact_x, interact_y, interact_w, interact_h)
LAYOUT = {
    1:  (864,  706, 128,  94,  854, 704, 148,  96),   # Upper-deck Fuel Manifold (Aft Mezzanine)
    2:  (1220, 706, 152, 218, 1212, 704, 168, 224),   # Full 2-Deck Turbo Tower (flush 1216..1376)
    3:  (608,  706,  96, 216,  598, 704, 114, 224),   # Full 2-Deck Hydraulic Spire (flush 608..704)
    4:  (2004, 834, 168,  94, 1996, 828, 184, 100),   # Moved UNDER cockpit (flush on Lower_Main_Deck y=928!)
    5:  (1460, 826, 156, 102, 1452, 820, 172, 108),   # Lower-deck Homelite APU + Breaker Cab
    6:  (946,  859, 110,  69,  936, 850, 130,  78),   # Shrunk ~16% squat front-facing Mareng Sump & Purge Louver
    7:  (1456, 708, 128,  92, 1448, 704, 144,  96),   # Upper-deck Frosted Sep & 10-Port Spider
    8:  (2058, 718, 114,  82, 2050, 708, 130,  92),   # Cockpit Red Feather Guard & Governor
    9:  (1686, 725, 102,  75, 1676, 716, 122,  84),   # Shrunk ~16% SCR-718 Radar CRT & LORAN Rack
    10: (452,  838, 146,  90,  444, 830, 156,  98),   # Lower-deck C-1 Brass Drum & Servo Gearbox
}


def strip_small_islands(rgba: Image.Image, min_area: int = 380) -> Image.Image:
    """Remove tiny leftover edge-rivet/seam specks floating outside the main hardware."""
    w, h = rgba.size
    px = rgba.load()
    vis = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0 and not vis[y][x]:
                comp = []
                q = collections.deque([(x, y)])
                vis[y][x] = True
                while q:
                    cx, cy = q.popleft()
                    comp.append((cx, cy))
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and not vis[ny][nx] and px[nx, ny][3] > 0:
                            vis[ny][nx] = True
                            q.append((nx, ny))
                if len(comp) < min_area:
                    for cx, cy in comp:
                        px[cx, cy] = (0, 0, 0, 0)
    return rgba


def diecut_frameless(im: Image.Image) -> Image.Image:
    """Remove flat #10161c background from F10 via edge BFS."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    vis = [[False] * w for _ in range(h)]
    q = collections.deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if r < 42 and g < 48 and b < 56:
                vis[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if not vis[y][x] and r < 42 and g < 48 and b < 56:
                vis[y][x] = True
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h and not vis[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if r < 42 and g < 48 and b < 56:
                    vis[ny][nx] = True
                    q.append((nx, ny))
    rgba = strip_small_islands(rgba, 400)
    bbox = rgba.getbbox()
    return rgba.crop(bbox) if bbox else rgba


def diecut_olive_plate(im: Image.Image, num: int) -> Image.Image:
    """Remove rectangular outer olive armor frame + flat backplate, stopping at crisp hardware outlines."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    minx, miny, maxx, maxy = w, h, 0, 0
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b = px[x, y]
            if r + g + b > 105:
                minx = min(minx, x)
                maxx = max(maxx, x)
                miny = min(miny, y)
                maxy = max(maxy, y)
    bw, bh = maxx - minx, maxy - miny
    # Slightly tighter crop on bottom of F06 to cleanly remove detached hazard stripe
    inset_x = int(bw * 0.062)
    inset_y_top = int(bh * (0.044 if bh > bw * 1.15 else 0.062))
    inset_y_bot = int(bh * (0.044 if bh > bw * 1.15 else (0.095 if num == 6 else 0.064)))
    crop = rgb.crop((minx + inset_x, miny + inset_y_top, maxx - inset_x, maxy - inset_y_bot)).convert("RGBA")
    cw, ch = crop.size
    cp = crop.load()

    samples = []
    for x in range(0, cw, 6):
        for y in (4, ch - 5):
            r, g, b, _ = cp[x, y]
            if g >= r and g >= b and 45 <= r <= 125 and 55 <= g <= 135:
                samples.append((r, g, b))
    for y in range(0, ch, 6):
        for x in (4, cw - 5):
            r, g, b, _ = cp[x, y]
            if g >= r and g >= b and 45 <= r <= 125 and 55 <= g <= 135:
                samples.append((r, g, b))
    if not samples:
        return crop
    samples.sort(key=lambda t: t[0] + t[1] + t[2])
    br, bg, bb = samples[len(samples) // 2]

    def is_bg_plate(r, g, b):
        dist = abs(r - br) + abs(g - bg) + abs(b - bb)
        # Tight flat olive-drab plate match ONLY (keeps steel snail scroll of F02 & APU metal intact!)
        if num == 2:
            return dist <= 34 and g >= r - 2 and g >= b + 6 and 64 <= g <= 116
        if dist <= 48 and g >= r - 6 and g >= b + 2 and r + g + b >= 120:
            return True
        if abs(r - g) <= 15 and g >= b + 5 and 52 <= g <= 118 and abs(r - br) < 28:
            return True
        return False

    vis = [[False] * cw for _ in range(ch)]
    q = collections.deque()
    for x in range(cw):
        for y in (0, 1, 2, ch - 3, ch - 2, ch - 1):
            r, g, b, _ = cp[x, y]
            if is_bg_plate(r, g, b) or r + g + b < 110:
                vis[y][x] = True
                q.append((x, y))
    for y in range(ch):
        for x in (0, 1, 2, cw - 3, cw - 2, cw - 1):
            r, g, b, _ = cp[x, y]
            if not vis[y][x] and (is_bg_plate(r, g, b) or r + g + b < 110):
                vis[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        cp[cx, cy] = (0, 0, 0, 0)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < cw and 0 <= ny < ch and not vis[ny][nx]:
                r, g, b, _ = cp[nx, ny]
                if is_bg_plate(r, g, b):
                    vis[ny][nx] = True
                    q.append((nx, ny))

    # For F06 (two separate hardware units: sump box + purge louver), allow smaller islands down to 3500px;
    # for all other units, strip any leftover edge plate seam/rust slivers!
    crop = strip_small_islands(crop, 2600 if num == 6 else 1800)
    # Trim any remaining faint 1px edge slivers from corners
    for x in range(cw):
        for y in range(ch):
            if cp[x, y][3] > 0:
                # wipe isolated tiny stray dots with <= 1 opaque neighbor
                nbrs = 0
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < cw and 0 <= ny < ch and cp[nx, ny][3] > 0:
                        nbrs += 1
                if nbrs <= 1:
                    cp[x, y] = (0, 0, 0, 0)
    bbox = crop.getbbox()
    return crop.crop(bbox) if bbox else crop


def save_quant_rgba(im: Image.Image, path: str, colors: int = 128):
    # Preserve crisp binary alpha cleanly using FASTOCTREE RGBA quantization
    q = im.quantize(colors=colors, method=Image.FASTOCTREE, dither=Image.NONE)
    q.save(path, optimize=True)


def set_tile(layer, w, tx, ty, gid):
    if 0 <= tx < w and 0 <= ty < layer["height"]:
        layer["data"][ty * w + tx] = gid


def get_tile(layer, w, tx, ty):
    if 0 <= tx < w and 0 <= ty < layer["height"]:
        return layer["data"][ty * w + tx] & 0x1FFFFFFF
    return 0


def rebuild_tmj():
    with open(TMJ_PATH, "r", encoding="utf-8") as f:
        tmj = json.load(f)
    w = tmj["width"]
    layers = tmj["layers"]
    l3 = layers[3]  # Interior_Structure
    l4 = layers[4]  # Rails_And_Ladders
    l5 = layers[5]  # Equipment_And_Cargo
    l6 = layers[6]  # Foreground_Props
    l8 = layers[8]  # Exterior_Wing_And_Engine

    # 1. Layer 8: Clear wing/engine tiles dipping into rows 22 & 23 (y >= 704)!
    for ty in (22, 23):
        for tx in range(w):
            set_tile(l8, w, tx, ty, 0)

    # 2. Layer 5: Clear ALL legacy giant cartoon multi-tile equipment (GID >= 161)
    #    and stray old consoles/props right behind our new die-cut hardware bays
    for i, raw in enumerate(l5["data"]):
        gid = raw & 0x1FFFFFFF
        if gid >= 161:
            l5["data"][i] = 0
    # Clear stray individual equipment tiles sitting inside our 10 bays
    for pn, (gx, gy, gw, gh, *_) in LAYOUT.items():
        for ty in range(gy // 32, (gy + gh + 31) // 32):
            for tx in range(gx // 32, (gx + gw + 31) // 32):
                set_tile(l5, w, tx, ty, 0)
    # Clear any old Layer 5 props peeking behind F01..F10 flanks (small buffer)
    for tx, ty in [(22, 24), (24, 24), (26, 24), (28, 24), (30, 24), (55, 23), (55, 24),
                   (46, 27), (46, 28), (47, 27), (48, 27), (48, 28), (49, 27), (49, 28),
                   (52, 27), (52, 28), (53, 28), (54, 28), (30, 27), (30, 28)]:
        set_tile(l5, w, tx, ty, 0)
    # Keep tidy weathered cargo crates/barrels in open non-equipment floor bays (incl. old F04 bay!)
    for tx, ty, gid in [
        (23, 28, 81), (24, 28, 85), (23, 27, 82),   # Aft hold crate cluster between F03 & Ladder 1
        (35, 28, 81), (36, 28, 84), (36, 27, 85),   # Mid hold crates left of F02
        (51, 28, 81), (52, 28, 85),                 # Between F05 & cargo bay
        (54, 28, 81), (55, 28, 82), (55, 27, 85),   # Former F04 bay turned into tidy supply stack
        (57, 28, 84),                               # Spare wheel beside Ladder 3
    ]:
        set_tile(l5, w, tx, ty, gid)
    # Clear old stray tiles inside new F04 under-cockpit alcove (x=2004..2172, y=834..928)
    for ty in (26, 27, 28):
        for tx in range(62, 69):
            set_tile(l5, w, tx, ty, 0)

    # 3. Layer 6 (Foreground_Props): Remove every prop overlapping F01..F10, Blackbox, or Ladders
    for i, raw in enumerate(l6["data"]):
        if not raw:
            continue
        tx, ty = i % w, i // w
        px, py = tx * 32, ty * 32
        hit = False
        for _, (gx, gy, gw, gh, *_) in LAYOUT.items():
            if px + 32 > gx - 8 and px < gx + gw + 8 and py + 32 > gy - 8 and py < gy + gh + 8:
                hit = True
                break
        if hit or (ty == 24 and tx in (25, 43, 60, 64, 67)) or (ty == 28 and tx in (25, 43, 60)):
            l6["data"][i] = 0

    # 4. Layer 4 (Rails_And_Ladders): Terminate upper-deck guardrails cleanly at bay edges!
    #    Clear guardrail tiles (70/71/72) inside upper-deck bays F01 (27..30), F07 (45..49), F09 (53..55), F08 (64..67)
    clear_rail_cols = set(range(27, 31)) | set(range(45, 50)) | set(range(53, 56)) | set(range(64, 68))
    for tx in clear_rail_cols:
        g = get_tile(l4, w, tx, 24)
        if g in (70, 71, 72):
            set_tile(l4, w, tx, 24, 0)
    # Place clean rail end-caps beside cleared bays
    for tx in range(22, 70):
        if get_tile(l4, w, tx, 24) == 71:
            if get_tile(l4, w, tx - 1, 24) == 0:
                set_tile(l4, w, tx, 24, 70)
            elif get_tile(l4, w, tx + 1, 24) == 0:
                set_tile(l4, w, tx, 24, 72)

    # 5. Layer 3 (Interior_Structure): Architecturally build dark recessed alcoves + steel framing ribs
    #    behind every equipment bay so NO striped pipes cut behind hardware!
    def carve_alcove(x0, y0, x1, y1, wall_gid=49):
        for ty in range(y0 // 32, (y1 + 31) // 32):
            for tx in range(x0 // 32, (x1 + 31) // 32):
                # Never erase upper deck beam row 25 except inside 2-deck towers F02/F03
                if ty == 25 and not ((19 <= tx <= 21) or (38 <= tx <= 42)):
                    continue
                # Never erase lower floor row 29 or cockpit angled glass row 22..23 right of 63
                if ty == 29:
                    continue
                if ty in (22, 23) and tx >= 63:
                    continue
                set_tile(l3, w, tx, ty, wall_gid)

    for pn, (gx, gy, gw, gh, *_) in LAYOUT.items():
        if pn == 8:
            continue  # Keep cockpit glass windows intact behind F08!
        carve_alcove(gx, gy, gx + gw, gy + gh, 49)

    # Frame the two full-height 2-deck towers (F03 cols 19..21, F02 cols 38..42) cleanly with structural ribs
    for ty in range(22, 29):
        set_tile(l3, w, 19, ty, 50)
        set_tile(l3, w, 20, ty, 49)
        set_tile(l3, w, 21, ty, 50)
        for tx in range(38, 43):
            set_tile(l3, w, tx, ty, 50 if tx in (38, 42) else 49)

    # Place subtle vertical striped conduits (61) framing OUTSIDE the major bays (never slicing through them!)
    for tx, rows in [(26, (22, 23, 24, 26, 27, 28)), (32, (22, 23, 24, 26, 27, 28)),
                     (37, (22, 23, 24, 26, 27, 28)), (44, (22, 23, 24, 26, 27, 28)),
                     (51, (22, 23, 24, 26, 27, 28)), (57, (22, 23, 24, 26, 27, 28))]:
        for ty in rows:
            set_tile(l3, w, tx, ty, 61)

    # Clear stray horizontal striped wires (60) that were sitting right behind F01..F10
    for pn, (gx, gy, gw, gh, *_) in LAYOUT.items():
        for ty in range(gy // 32, (gy + gh + 31) // 32):
            for tx in range(gx // 32, (gx + gw + 31) // 32):
                if get_tile(l3, w, tx, ty) in (60, 61, 58, 59):
                    set_tile(l3, w, tx, ty, 49)

    # 6. Update Equipment_Inspect object rectangles & gfx_* properties
    eq_group = next(l for l in layers if l.get("name") == "Equipment_Inspect")
    for o in eq_group["objects"]:
        props = {p["name"]: p for p in o.get("properties", [])}
        pn = int(props["problem_num"]["value"]) if "problem_num" in props else 0
        if pn in LAYOUT:
            gx, gy, gw, gh, ix, iy, iw, ih = LAYOUT[pn]
            o["x"] = float(ix)
            o["y"] = float(iy)
            o["width"] = float(iw)
            o["height"] = float(ih)
            props["gfx_x"]["value"] = gx
            props["gfx_y"]["value"] = gy
            props["gfx_w"]["value"] = gw
            props["gfx_h"]["value"] = gh

    with open(TMJ_PATH, "w", encoding="utf-8") as f:
        json.dump(tmj, f, separators=(",", ":"))
    return tmj


def render_preview(tmj):
    ts = Image.open(TILESET_PATH).convert("RGBA")
    tw, th = tmj["tilewidth"], tmj["tileheight"]
    cols = ts.width // tw
    mw, mh = tmj["width"] * tw, tmj["height"] * th
    canvas = Image.new("RGBA", (mw, mh), (18, 28, 42, 255))

    def draw_layer(idx):
        l = tmj["layers"][idx]
        w = l["width"]
        for i, raw in enumerate(l["data"]):
            if not raw:
                continue
            tid = (raw & 0x1FFFFFFF) - 1
            if tid < 0:
                continue
            tile = ts.crop(((tid % cols) * tw, (tid // cols) * th, (tid % cols + 1) * tw, (tid // cols + 1) * th))
            canvas.alpha_composite(tile, ((i % w) * tw, (i // w) * th))

    for li in range(0, 6):
        draw_layer(li)

    # Composite the 10 die-cut world sprites DIRECTLY onto fuselage wall (NO boxy card backdrop!)
    d = ImageDraw.Draw(canvas, "RGBA")
    for pn, (gx, gy, gw, gh, *_) in sorted(LAYOUT.items()):
        sp = Image.open(os.path.join(EQUIP_DIR, f"f{pn:02d}_world.png")).convert("RGBA").resize((gw, gh), Image.LANCZOS)
        canvas.alpha_composite(sp, (gx, gy))
        d.rectangle([gx + 2, gy - 15, gx + 38, gy - 2], fill=(18, 24, 22, 225), outline=(94, 114, 88, 255), width=1)
        d.text((gx + 7, gy - 14), f"F{pn:02d}", fill=(246, 224, 122, 255))

    draw_layer(6)  # Foreground props
    draw_layer(8)  # Exterior wing (strictly above ceiling now!)

    full_out = os.path.join(SCRATCH, "c87_integrated_after.png")
    canvas.crop((320, 600, 2260, 976)).convert("RGB").save(full_out)

    # Also save zoomed close-up matching user's exact screenshot crop (F02, F07, F05)
    close_out = os.path.join(SCRATCH, "c87_closeup_after.png")
    canvas.crop((1200, 680, 1710, 940)).convert("RGB").save(close_out)
    print("Saved previews:", full_out, close_out)


def make_front_facing_f06(raw_f06_cut: Image.Image) -> Image.Image:
    """
    Replace the angled 3/4 left sump box in F06 with a STRICTLY STRAIGHT-ON orthographic
    front-facing bolted gunmetal inspection hatch, reusing the real glowing amber LEL dome
    and brass AN-818 union aesthetic so BOTH halves of F06 face directly toward the camera!
    """
    w, h = raw_f06_cut.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    # Preserve right-hand louvered belly purge vent + linkage + dial completely untouched (x >= 49%)
    split_x = int(w * 0.49)
    out.alpha_composite(raw_f06_cut.crop((split_x, 0, w, h)), (split_x, 0))

    d = ImageDraw.Draw(out, "RGBA")
    # Straight-on flat square bolted gunmetal sump box (x=10%..44%, y=12%..86%)
    bx0, by0 = int(w * 0.11), int(h * 0.13)
    bx1, by1 = int(w * 0.43), int(h * 0.85)
    # Outer dark flanged steel backing rim
    d.rounded_rectangle([bx0 - 14, by0 - 12, bx1 + 14, by1 + 12], radius=12, fill=(58, 66, 68, 255), outline=(22, 26, 24, 255), width=6)
    d.rounded_rectangle([bx0 - 4, by0 - 2, bx1 + 4, by1 + 2], radius=8, fill=(76, 84, 86, 255), outline=(22, 26, 24, 255), width=4)
    # Recessed dark steel inspection hatch cover facing directly forward
    d.rounded_rectangle([bx0 + 10, by0 + 12, bx1 - 10, by1 - 12], radius=6, fill=(52, 58, 60, 255), outline=(22, 26, 24, 255), width=4)
    d.line([(bx0 + 14, by0 + 16), (bx1 - 14, by0 + 16)], fill=(116, 126, 124, 255), width=4)
    d.line([(bx0 + 14, by0 + 16), (bx0 + 14, by1 - 16)], fill=(104, 114, 112, 255), width=4)
    d.line([(bx0 + 14, by1 - 16), (bx1 - 14, by1 - 16)], fill=(32, 36, 38, 255), width=4)
    # Subtle rust chips on front steel face
    for rx, ry, rw, rh in [(bx0 + 28, by0 + 34, 34, 14), (bx1 - 68, by1 - 54, 42, 18), (bx0 + 46, by1 - 38, 26, 12)]:
        d.ellipse([rx, ry, rx + rw, ry + rh], fill=(106, 60, 36, 195))
    # Perimeter steel rivets around BOTH flange & cover
    for ry in range(by0 + 8, by1 - 4, 48):
        for rx in (bx0 - 6, bx1 + 6):
            d.ellipse([rx - 5, ry - 5, rx + 5, ry + 5], fill=(22, 26, 24, 255))
            d.ellipse([rx - 3, ry - 3, rx + 3, ry + 3], fill=(138, 146, 142, 255))
    for rx in range(bx0 + 22, bx1 - 16, 54):
        for ry in (by0 + 24, by1 - 24):
            d.ellipse([rx - 5, ry - 5, rx + 5, ry + 5], fill=(22, 26, 24, 255))
            d.ellipse([rx - 3, ry - 3, rx + 3, ry + 3], fill=(148, 156, 152, 255))

    # Straight-on protruding brass AN-818 flared pipe union on LEFT edge (horizontal orthographic!)
    py_mid = (by0 + by1) // 2
    d.rectangle([int(w * 0.015), py_mid - 20, bx0 - 10, py_mid + 20], fill=(166, 134, 70, 255), outline=(22, 26, 24, 255), width=5)
    d.rectangle([int(w * 0.042), py_mid - 30, int(w * 0.088), py_mid + 30], fill=(184, 150, 80, 255), outline=(22, 26, 24, 255), width=5)
    d.line([(int(w * 0.045), py_mid - 22), (int(w * 0.084), py_mid - 22)], fill=(228, 198, 124, 255), width=4)
    # Tiny amber fuel drip below union
    d.ellipse([int(w * 0.054), py_mid + 34, int(w * 0.068), py_mid + 58], fill=(214, 148, 42, 255), outline=(22, 26, 24, 255), width=2)

    # Central glowing amber LEL fuel vapor glass dome inside flat circular brass bezel
    dcx, dcy = (bx0 + bx1) // 2, (by0 + by1) // 2
    dr = int(min(bx1 - bx0, by1 - by0) * 0.30)
    d.ellipse([dcx - dr - 18, dcy - dr - 18, dcx + dr + 18, dcy + dr + 18], fill=(156, 124, 62, 255), outline=(22, 26, 24, 255), width=6)
    d.ellipse([dcx - dr - 10, dcy - dr - 10, dcx + dr + 10, dcy + dr + 10], outline=(218, 186, 108, 255), width=3)
    for k in range(8):
        import math
        a = k * math.pi / 4
        rx, ry = dcx + int(math.cos(a) * (dr + 10)), dcy + int(math.sin(a) * (dr + 10))
        d.ellipse([rx - 4, ry - 4, rx + 4, ry + 4], fill=(22, 26, 24, 255))
        d.ellipse([rx - 2, ry - 2, rx + 2, ry + 2], fill=(224, 194, 120, 255))
    d.ellipse([dcx - dr, dcy - dr, dcx + dr, dcy + dr], fill=(192, 104, 28, 255), outline=(22, 26, 24, 255), width=4)
    d.ellipse([dcx - int(dr * 0.8), dcy - int(dr * 0.8), dcx + int(dr * 0.72), dcy + int(dr * 0.72)], fill=(232, 152, 48, 255))
    d.ellipse([dcx - int(dr * 0.45), dcy - int(dr * 0.52), dcx + int(dr * 0.12), dcy - int(dr * 0.08)], fill=(252, 224, 146, 235))

    # Flat copper sniffer conduit piping neatly from dome right edge to louvered vent!
    sx0, sy0 = dcx + dr + 16, dcy
    sx1 = split_x + 28
    d.line([(sx0, sy0), (sx1, sy0)], fill=(22, 26, 24, 255), width=22)
    d.line([(sx0, sy0), (sx1, sy0)], fill=(176, 114, 62, 255), width=12)
    d.line([(sx0, sy0 - 3), (sx1, sy0 - 3)], fill=(224, 166, 102, 255), width=3)
    # Tight copper coil loop underneath
    for cy_off in (42, 74):
        d.rounded_rectangle([sx0 + 10, sy0 + cy_off - 16, sx1 - 12, sy0 + cy_off + 16], radius=14, outline=(22, 26, 24, 255), width=14)
        d.rounded_rectangle([sx0 + 10, sy0 + cy_off - 16, sx1 - 12, sy0 + cy_off + 16], radius=14, outline=(176, 114, 62, 255), width=7)

    bbox = out.getbbox()
    return out.crop(bbox) if bbox else out


def main():
    # Remove obsolete generic rectangular f01_panel..f10_panel.png
    for i in range(1, 11):
        old_p = os.path.join(EQUIP_DIR, f"f{i:02d}_panel.png")
        if os.path.isfile(old_p):
            os.remove(old_p)

    # Build die-cut world + zoom RGBA sprites
    total_w = total_z = 0
    for pn in range(1, 11):
        fn, has_plate = SRCS[pn]
        raw = Image.open(os.path.join(ART_DIR, fn))
        cut = diecut_olive_plate(raw, pn) if has_plate else diecut_frameless(raw)
        if pn == 6:
            cut = make_front_facing_f06(cut)
        gw, gh = LAYOUT[pn][2], LAYOUT[pn][3]

        # World sprite at crisp 2x of TMJ placement
        world = cut.resize((gw * 2, gh * 2), Image.LANCZOS)
        wp = os.path.join(EQUIP_DIR, f"f{pn:02d}_world.png")
        save_quant_rgba(world, wp, colors=128)
        total_w += os.path.getsize(wp)

        # Direct zoom sprite preserving EXACT silhouette (max 740x510 inside 1280x720 modal)
        zs = min(740 / cut.width, 500 / cut.height)
        zw, zh = max(1, int(round(cut.width * zs))), max(1, int(round(cut.height * zs)))
        zoom = cut.resize((zw, zh), Image.LANCZOS)
        zp = os.path.join(EQUIP_DIR, f"f{pn:02d}_zoom.png")
        save_quant_rgba(zoom, zp, colors=128)
        total_z += os.path.getsize(zp)
        print(f"F{pn:02d}: cut={cut.width}x{cut.height}  world={gw*2}x{gh*2} ({os.path.getsize(wp):,}B)  zoom={zw}x{zh} ({os.path.getsize(zp):,}B)")

    print(f"TOTAL world={total_w:,} B  zoom={total_z:,} B")

    tmj = rebuild_tmj()
    render_preview(tmj)


if __name__ == "__main__":
    main()
