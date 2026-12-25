#!/usr/bin/env python3
"""
HD-2D Pixel Art Sprite Atlas Compiler for 《星辉异象录》 (Starlight Anomaly Chronicles).
Generates 100% original, richly shaded Arcane Academy pixel sprites:
- 48x48 Hero, Town NPCs, Academy Monsters & Interactive Props (2.25x finer pixel detail!)
- 96x96 Sculpted Chapter Bosses with multi-tone brass/arcane shading
- 44x24 Ornate Held Weapons with gilded hilts & luminous edges
- 32x32 Expressive Pet Companions
- 48x48 Town Hall Architectural Set-Dressing (Bookshelves, Forge Hearth, Supply Stall, Banners)
- 24x24 & 32x32 Crisp Parchment & Brass UI Icons & Academy Crest
Packs everything into ONE single Vite content-hashed Sprite Atlas (src/assets/academy_atlas.png).
"""
import json
import math
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "src", "assets")
os.makedirs(OUT_DIR, exist_ok=True)


def rgba(hex_str: str, a: int = 255):
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def new_img(w: int, h: int) -> Image.Image:
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def px(img: Image.Image, x: int, y: int, col):
    ix, iy = int(round(x)), int(round(y))
    if 0 <= ix < img.width and 0 <= iy < img.height:
        img.putpixel((ix, iy), col)


def rect(img: Image.Image, x0: int, y0: int, x1: int, y1: int, col):
    ImageDraw.Draw(img).rectangle([x0, y0, x1, y1], fill=col)


def ellipse(img: Image.Image, x0: int, y0: int, x1: int, y1: int, col):
    ImageDraw.Draw(img).ellipse([x0, y0, x1, y1], fill=col)


def line(img: Image.Image, x0: int, y0: int, x1: int, y1: int, col, w: int = 1):
    ImageDraw.Draw(img).line([x0, y0, x1, y1], fill=col, width=w)


def poly(img: Image.Image, pts, col):
    ImageDraw.Draw(img).polygon(pts, fill=col)


def star4(img: Image.Image, cx: int, cy: int, r: int, col, core_col=None):
    poly(
        img,
        [
            (cx, cy - r),
            (cx + max(1, r // 3), cy - max(1, r // 3)),
            (cx + r, cy),
            (cx + max(1, r // 3), cy + max(1, r // 3)),
            (cx, cy + r),
            (cx - max(1, r // 3), cy + max(1, r // 3)),
            (cx - r, cy),
            (cx - max(1, r // 3), cy - max(1, r // 3)),
        ],
        col,
    )
    if core_col:
        px(img, cx, cy, core_col)


def outline_img(img: Image.Image, col=(24, 15, 10, 255)) -> Image.Image:
    """Warm dark-espresso pixel outline (harmonizes with parchment/wood/stone environments!)."""
    w, h = img.size
    out = img.copy()
    src = img.load()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] > 0:
                continue
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 180:
                    dst[x, y] = col
                    break
    return out


def add_top_rim(img: Image.Image, tint=(255, 241, 200, 62)) -> Image.Image:
    """Adds subtle 1px warm candlelight top rim-light on upper silhouette edges for HD-2D depth."""
    w, h = img.size
    out = img.copy()
    src = img.load()
    dst = out.load()
    ta = tint[3] / 255.0
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = src[x, y]
            if a < 220:
                continue
            # If pixel directly above is dark outline or transparent, warm-rim this top edge
            pr, pg, pb, pa = src[x, y - 1]
            if pa == 0 or (pr <= 34 and pg <= 24 and pb <= 20):
                nr = min(255, int(r * (1 - ta) + tint[0] * ta))
                ng = min(255, int(g * (1 - ta) + tint[1] * ta))
                nb = min(255, int(b * (1 - ta) + tint[2] * ta))
                dst[x, y] = (nr, ng, nb, a)
    return out


def finalize_sprite(img: Image.Image, rim=True) -> Image.Image:
    out = outline_img(img)
    return add_top_rim(out) if rim else out


# ==============================================================================
# 1. PROTAGONIST (48x48, 3 frames): Starlight Academy Mage-Knight Trainee
#    Refined 2.5-head RPG chibi proportions, expressive face, chestnut bangs,
#    jaunty tilted scholar beret with brass star, fluttering starlight scarf,
#    tailored navy coat with cream vest & crimson tie, smooth 3-frame stride!
# ==============================================================================
def make_student(frame: int) -> Image.Image:
    im = new_img(48, 48)
    f = frame % 3
    b = (0, -1, 0)[f]
    l_step = (0, -2, 2)[f]
    r_step = (0, 2, -2)[f]
    l_lift = (0, -1, 0)[f]
    r_lift = (0, 0, -1)[f]
    arm_swing = (0, 1, -1)[f]
    scarf_wave = (0, -2, 2)[f]

    # Articulated dark-walnut academy boots with brass cuffs
    lx = 17 + l_step
    rx = 25 + r_step
    rect(im, lx, 38 + l_lift, lx + 4, 44 + l_lift, rgba("#2e1a10"))
    rect(im, rx, 38 + r_lift, rx + 4, 44 + r_lift, rgba("#2e1a10"))
    rect(im, lx, 38 + l_lift, lx + 4, 40 + l_lift, rgba("#633b22"))
    rect(im, rx, 38 + r_lift, rx + 4, 40 + r_lift, rgba("#633b22"))
    px(im, lx + 2, 39 + l_lift, rgba("#f1cf7a"))
    px(im, rx + 2, 39 + r_lift, rgba("#f1cf7a"))

    # Tailored navy academy coat skirt with fluttering coattails & gold hem
    flare = 1 if f != 0 else 0
    poly(im, [(15, 25 + b), (32, 25 + b), (35 + flare, 39 + b), (12 - flare, 39 + b)], rgba("#1b264d"))
    poly(im, [(16, 25 + b), (31, 25 + b), (33 + flare, 37 + b), (14 - flare, 37 + b)], rgba("#2b3f7d"))
    line(im, 17, 27 + b, 15, 36 + b, rgba("#425eb0"), 1)
    line(im, 30, 27 + b, 32, 36 + b, rgba("#151e3d"), 1)
    rect(im, 13 - flare, 36 + b, 34 + flare, 38 + b, rgba("#c89131"))
    rect(im, 14 - flare, 36 + b, 33 + flare, 37 + b, rgba("#f6dc8d"))

    # Fitted cream scholar vest + crimson academy tie + leather belt
    rect(im, 19, 25 + b, 28, 36 + b, rgba("#f2e4c4"))
    rect(im, 20, 25 + b, 27, 34 + b, rgba("#fcf5e3"))
    rect(im, 23, 25 + b, 24, 31 + b, rgba("#a62126"))
    px(im, 23, 27 + b, rgba("#d94348"))
    rect(im, 16, 31 + b, 31, 33 + b, rgba("#472613"))
    rect(im, 22, 30 + b, 25, 33 + b, rgba("#d9a441"))
    px(im, 23, 31 + b, rgba("#fff3c4"))

    # Sculpted sleeves & leather gloves with smooth 3-frame arm swing
    rect(im, 12, 25 + b + arm_swing, 15, 32 + b + arm_swing, rgba("#243569"))
    rect(im, 13, 26 + b + arm_swing, 14, 30 + b + arm_swing, rgba("#3b559e"))
    rect(im, 12, 32 + b + arm_swing, 15, 34 + b + arm_swing, rgba("#6e4124"))

    rect(im, 32, 25 + b - arm_swing, 35, 32 + b - arm_swing, rgba("#243569"))
    rect(im, 33, 26 + b - arm_swing, 34, 30 + b - arm_swing, rgba("#19254d"))
    rect(im, 32, 32 + b - arm_swing, 35, 34 + b - arm_swing, rgba("#6e4124"))

    # Fluttering starlight-azure scarf (3-frame ripple!)
    poly(
        im,
        [
            (16, 23 + b),
            (9, 25 + b + scarf_wave),
            (6, 30 + b + scarf_wave),
            (11, 31 + b + scarf_wave),
            (17, 26 + b),
        ],
        rgba("#1d7b9e"),
    )
    poly(
        im,
        [
            (16, 23 + b),
            (10, 25 + b + scarf_wave),
            (8, 29 + b + scarf_wave),
            (11, 29 + b + scarf_wave),
            (17, 25 + b),
        ],
        rgba("#4bc4e6"),
    )
    rect(im, 16, 22 + b, 31, 25 + b, rgba("#2c9ec2"))
    rect(im, 17, 22 + b, 30, 23 + b, rgba("#8ee4fa"))
    rect(im, 22, 23 + b, 25, 25 + b, rgba("#d9a441"))
    px(im, 23, 23 + b, rgba("#fff7d6"))

    # Clean, well-proportioned head & warm shading
    ellipse(im, 16, 10 + b, 31, 23 + b, rgba("#f0b886"))
    ellipse(im, 17, 11 + b, 30, 21 + b, rgba("#fcd5b0"))
    rect(im, 19, 20 + b, 28, 22 + b, rgba("#e3a371"))
    # Soft blush
    px(im, 18, 18 + b, rgba("#eb8f82"))
    px(im, 29, 18 + b, rgba("#eb8f82"))
    # Expressive bright RPG sapphire eyes
    rect(im, 19, 14 + b, 21, 18 + b, rgba("#1a223b"))
    rect(im, 26, 14 + b, 28, 18 + b, rgba("#1a223b"))
    rect(im, 20, 15 + b, 21, 17 + b, rgba("#3b85cc"))
    rect(im, 27, 15 + b, 28, 17 + b, rgba("#3b85cc"))
    px(im, 19, 14 + b, rgba("#ffffff"))
    px(im, 26, 14 + b, rgba("#ffffff"))
    px(im, 21, 17 + b, rgba("#93e4ff"))
    px(im, 28, 17 + b, rgba("#93e4ff"))

    # Layered chestnut hair framing cheeks & sculpted bangs
    poly(im, [(14, 12 + b), (17, 10 + b), (17, 21 + b), (14, 19 + b)], rgba("#4f3324"))
    poly(im, [(33, 12 + b), (30, 10 + b), (30, 21 + b), (33, 19 + b)], rgba("#4f3324"))
    poly(
        im,
        [(15, 13 + b), (18, 9 + b), (29, 9 + b), (32, 13 + b), (29, 14 + b), (26, 11 + b), (23, 14 + b), (20, 11 + b), (17, 14 + b)],
        rgba("#5c3c2a"),
    )
    rect(im, 18, 10 + b, 28, 11 + b, rgba("#875c43"))

    # Jaunty tilted Academy Wizard Beret with burnished gold brim & glowing star crest
    poly(im, [(11, 11 + b), (36, 11 + b), (33, 7 + b), (24, 3 + b), (14, 7 + b)], rgba("#1b264d"))
    poly(im, [(15, 8 + b), (24, 4 + b), (31, 8 + b)], rgba("#354d96"))
    rect(im, 12, 10 + b, 35, 11 + b, rgba("#c89131"))
    rect(im, 14, 10 + b, 33, 10 + b, rgba("#f6dc8d"))
    star4(im, 24, 7 + b, 3, rgba("#f1cf7a"), rgba("#ffffff"))
    return finalize_sprite(im)


# ==============================================================================
# 2. TOWN NPCs (48x48, 3 frames): Expressive Handcrafted Academy Faculty
# ==============================================================================
def make_npc_mentor(frame: int) -> Image.Image:
    im = new_img(48, 48)
    f = frame % 3
    b = (0, -1, 0)[f]
    orb_y = (0, -1, 1)[f]

    # Flowing velvet headmaster robes with layered shadows & gold border
    poly(im, [(14, 23 + b), (31, 23 + b), (35, 44), (10, 44)], rgba("#211842"))
    poly(im, [(16, 23 + b), (29, 23 + b), (32, 43), (13, 43)], rgba("#352869"))
    line(im, 17, 26 + b, 15, 42, rgba("#4d3c94"), 2)
    # Crimson-and-gold academic stole
    rect(im, 20, 23 + b, 25, 43, rgba("#8c1e22"))
    rect(im, 21, 24 + b, 24, 42, rgba("#c89131"))
    rect(im, 22, 24 + b, 23, 42, rgba("#f6dc8d"))
    rect(im, 11, 41, 34, 43, rgba("#c89131"))
    # Robed sleeves
    rect(im, 10, 25 + b, 14, 34 + b, rgba("#2b2057"))
    rect(im, 31, 25 + b, 35, 33 + b, rgba("#2b2057"))

    # Kindly elder face, round brass spectacles & sculpted silver beard
    ellipse(im, 16, 11 + b, 29, 22 + b, rgba("#f5c293"))
    ellipse(im, 17, 12 + b, 28, 20 + b, rgba("#fcd8b6"))
    poly(im, [(16, 19 + b), (29, 19 + b), (26, 30 + b), (22, 32 + b), (18, 30 + b)], rgba("#cbc2b4"))
    poly(im, [(18, 20 + b), (27, 20 + b), (25, 28 + b), (20, 28 + b)], rgba("#f7f2e8"))
    # Mustache & gentle eyes behind brass spectacles
    rect(im, 18, 19 + b, 27, 20 + b, rgba("#ffffff"))
    rect(im, 18, 15 + b, 21, 17 + b, rgba("#d9a441"))
    rect(im, 24, 15 + b, 27, 17 + b, rgba("#d9a441"))
    px(im, 19, 16 + b, rgba("#1b130e"))
    px(im, 25, 16 + b, rgba("#1b130e"))

    # Sculpted curved pointed wizard hat with brass buckle band
    poly(im, [(9, 13 + b), (36, 13 + b), (31, 10 + b), (23, 2 + b), (19, 5 + b), (14, 10 + b)], rgba("#1b1438"))
    poly(im, [(15, 10 + b), (23, 3 + b), (29, 10 + b)], rgba("#352869"))
    rect(im, 11, 11 + b, 34, 13 + b, rgba("#c89131"))
    rect(im, 21, 10 + b, 24, 13 + b, rgba("#f6dc8d"))

    # Tall brass astrolabe staff with pulsing 3-frame star orb
    line(im, 38, 14, 38, 44, rgba("#5c3419"), 3)
    line(im, 37, 14, 37, 44, rgba("#9a5e30"), 1)
    ellipse(im, 33, 6 + orb_y, 43, 16 + orb_y, rgba("#c89131"))
    ellipse(im, 35, 8 + orb_y, 41, 14 + orb_y, rgba("#1f2e54"))
    orb_col = ("#79dcf2", "#f6dc8d", "#c4b5fd")[f]
    star4(im, 38, 11 + orb_y, 3 if f != 1 else 4, rgba(orb_col), rgba("#ffffff"))
    return finalize_sprite(im)


def make_npc_blacksmith(frame: int) -> Image.Image:
    im = new_img(48, 48)
    f = frame % 3
    b = (0, -1, 0)[f]
    hammer_lift = (0, -3, -1)[f]

    # Heavy forged work boots
    rect(im, 14, 38, 20, 44, rgba("#29180f"))
    rect(im, 25, 38, 31, 44, rgba("#29180f"))
    rect(im, 15, 38, 19, 41, rgba("#4f2f1c"))
    rect(im, 26, 38, 30, 41, rgba("#4f2f1c"))

    # Broad crimson rolled-sleeve tunic + heavy riveted leather apron
    rect(im, 10, 23 + b, 35, 32 + b, rgba("#8c1e22"))
    rect(im, 12, 24 + b, 33, 30 + b, rgba("#bd3236"))
    # Muscular forearms
    rect(im, 9, 29 + b, 13, 34 + b, rgba("#e6aa78"))
    rect(im, 32, 28 + b + hammer_lift // 2, 36, 33 + b + hammer_lift // 2, rgba("#e6aa78"))
    # Leather smithing apron
    rect(im, 14, 24 + b, 31, 40, rgba("#4f2914"))
    rect(im, 15, 25 + b, 30, 38, rgba("#784222"))
    rect(im, 16, 23 + b, 18, 28 + b, rgba("#c89131"))
    rect(im, 27, 23 + b, 29, 28 + b, rgba("#c89131"))
    rect(im, 14, 32 + b, 31, 34 + b, rgba("#331a0d"))
    rect(im, 21, 31 + b, 24, 34 + b, rgba("#f1cf7a"))

    # Expressive face, thick chestnut beard, and brass alchemy goggles
    ellipse(im, 15, 9 + b, 30, 22 + b, rgba("#e6aa78"))
    ellipse(im, 16, 10 + b, 29, 20 + b, rgba("#f5c293"))
    poly(im, [(15, 18 + b), (30, 18 + b), (28, 26 + b), (17, 26 + b)], rgba("#472412"))
    poly(im, [(17, 19 + b), (28, 19 + b), (26, 24 + b), (19, 24 + b)], rgba("#69371c"))
    rect(im, 15, 7 + b, 30, 11 + b, rgba("#3d2010"))
    # Gleaming brass goggles resting on brow
    rect(im, 16, 9 + b, 21, 13 + b, rgba("#c89131"))
    rect(im, 24, 9 + b, 29, 13 + b, rgba("#c89131"))
    rect(im, 17, 10 + b, 20, 12 + b, rgba("#79dcf2"))
    rect(im, 25, 10 + b, 28, 12 + b, rgba("#79dcf2"))
    px(im, 17, 10 + b, rgba("#ffffff"))
    px(im, 25, 10 + b, rgba("#ffffff"))
    rect(im, 18, 15 + b, 19, 17 + b, rgba("#1b130e"))
    rect(im, 26, 15 + b, 27, 17 + b, rgba("#1b130e"))

    # Glowing runic forging hammer animated across 3 frames
    hy = 13 + b + hammer_lift
    line(im, 39, hy + 5, 39, 36 + hammer_lift // 2, rgba("#5c3419"), 3)
    rect(im, 34, hy, 44, hy + 8, rgba("#47413c"))
    rect(im, 35, hy + 1, 43, hy + 5, rgba("#8c837a"))
    ember = ("#d97706", "#fbbf24", "#f97316")[f]
    rect(im, 37, hy + 2, 41, hy + 6, rgba(ember))
    if f == 1:
        px(im, 39, hy + 3, rgba("#fffbeb"))
    return finalize_sprite(im)


def make_npc_merchant(frame: int) -> Image.Image:
    im = new_img(48, 48)
    f = frame % 3
    b = (0, -1, 0)[f]
    feather_bob = (0, -1, 1)[f]

    # Neat leather boots
    rect(im, 16, 38, 21, 44, rgba("#472613"))
    rect(im, 25, 38, 30, 44, rgba("#472613"))

    # Forest-emerald quartermaster cloak + cream apron + brass hem
    poly(im, [(14, 23 + b), (32, 23 + b), (35, 40), (11, 40)], rgba("#184f33"))
    poly(im, [(16, 23 + b), (30, 23 + b), (32, 39), (14, 39)], rgba("#25754c"))
    rect(im, 19, 24 + b, 27, 39, rgba("#f5e8cb"))
    rect(im, 20, 25 + b, 26, 38, rgba("#fcf5e3"))
    rect(im, 13, 37, 33, 39, rgba("#c89131"))
    # Coin pouch on hip
    rect(im, 28, 30 + b, 34, 36 + b, rgba("#8c5228"))
    rect(im, 30, 32 + b, 32, 34 + b, rgba("#f6dc8d"))

    # Warm cheerful face + auburn side-braids + bright emerald eyes
    ellipse(im, 16, 11 + b, 30, 22 + b, rgba("#f5c293"))
    ellipse(im, 17, 12 + b, 29, 20 + b, rgba("#fde0c2"))
    px(im, 18, 18 + b, rgba("#eb8f82"))
    px(im, 28, 18 + b, rgba("#eb8f82"))
    poly(im, [(13, 13 + b), (17, 11 + b), (16, 24 + b), (12, 22 + b)], rgba("#803318"))
    poly(im, [(33, 13 + b), (29, 11 + b), (30, 24 + b), (34, 22 + b)], rgba("#803318"))
    rect(im, 19, 14 + b, 20, 17 + b, rgba("#1b3b29"))
    rect(im, 26, 14 + b, 27, 17 + b, rgba("#1b3b29"))
    px(im, 19, 14 + b, rgba("#ffffff"))
    px(im, 26, 14 + b, rgba("#ffffff"))

    # Crimson velvet guild beret + waving golden quill feather
    ellipse(im, 12, 5 + b, 34, 13 + b, rgba("#8c1e22"))
    ellipse(im, 15, 6 + b, 31, 10 + b, rgba("#bd2d33"))
    rect(im, 14, 11 + b, 32, 12 + b, rgba("#c89131"))
    poly(im, [(30, 8 + b), (38, 3 + b + feather_bob), (35, 10 + b + feather_bob)], rgba("#f6dc8d"))

    # Shimmering ruby/emerald potion flask held in right hand (3-frame glint!)
    fx = 36
    fy = 27 + b
    rect(im, fx - 1, fy - 3, fx + 2, fy, rgba("#d9a441"))
    ellipse(im, fx - 3, fy, fx + 4, fy + 7, rgba("#c9383c" if f != 2 else "#259c5e"))
    px(im, fx - 1, fy + 2, rgba("#ffffff"))
    if f == 1:
        star4(im, fx + 1, fy - 4, 2, rgba("#fff3b8"))
    return finalize_sprite(im)


def make_npc_armorer(frame: int) -> Image.Image:
    """Armorer Baron — Master of Blades & Guild Plate (48x48, 3 frames)."""
    im = new_img(48, 48)
    f = frame % 3
    b = (0, -1, 0)[f]
    cape_shift = (0, -2, 1)[f]

    # Flowing crimson merchant-knight cape behind shoulders
    poly(im, [(12, 23 + b), (33, 23 + b), (35 + cape_shift, 41), (9 + cape_shift, 41)], rgba("#6e1419"))
    poly(im, [(14, 24 + b), (31, 24 + b), (32 + cape_shift, 39), (12 + cape_shift, 39)], rgba("#941f25"))

    # Polished steel greaves
    rect(im, 15, 37, 20, 44, rgba("#33302e"))
    rect(im, 25, 37, 30, 44, rgba("#33302e"))
    rect(im, 16, 38, 19, 41, rgba("#87827d"))
    rect(im, 26, 38, 29, 41, rgba("#87827d"))

    # Royal plum-burgundy brigandine + polished steel cuirass + brass trim
    poly(im, [(13, 23 + b), (33, 23 + b), (31, 39), (15, 39)], rgba("#4c1d3d"))
    poly(im, [(15, 24 + b), (31, 24 + b), (29, 37), (17, 37)], rgba("#6e2b58"))
    rect(im, 17, 24 + b, 29, 31 + b, rgba("#69635e"))
    rect(im, 18, 25 + b, 28, 30 + b, rgba("#99918a"))
    rect(im, 22, 24 + b, 24, 31 + b, rgba("#d9a441"))
    rect(im, 15, 32 + b, 31, 34 + b, rgba("#3b2010"))
    rect(im, 21, 31 + b, 25, 34 + b, rgba("#f1cf7a"))

    # Burnished brass pauldrons
    ellipse(im, 10, 21 + b, 17, 28 + b, rgba("#b5812b"))
    ellipse(im, 29, 21 + b, 36, 28 + b, rgba("#b5812b"))
    ellipse(im, 11, 22 + b, 15, 25 + b, rgba("#f6dc8d"))
    ellipse(im, 30, 22 + b, 34, 25 + b, rgba("#f6dc8d"))

    # Dignified face, silver-streaked goatee & gleaming golden monocle
    ellipse(im, 16, 10 + b, 30, 22 + b, rgba("#eba978"))
    ellipse(im, 17, 11 + b, 29, 20 + b, rgba("#f5c293"))
    poly(im, [(17, 18 + b), (29, 18 + b), (27, 24 + b), (19, 24 + b)], rgba("#4f4540"))
    rect(im, 21, 20 + b, 25, 22 + b, rgba("#9c9590"))
    rect(im, 19, 14 + b, 20, 16 + b, rgba("#1b130e"))
    ellipse(im, 24, 12 + b, 29, 17 + b, rgba("#d9a441"))
    ellipse(im, 25, 13 + b, 28, 16 + b, rgba("#93e4ff"))
    if f == 1:
        px(im, 26, 13 + b, rgba("#ffffff"))

    # Plumed royal velvet merchant cap
    rect(im, 14, 7 + b, 32, 11 + b, rgba("#4c1d3d"))
    rect(im, 15, 10 + b, 31, 11 + b, rgba("#d9a441"))
    poly(im, [(10, 9 + b), (15, 3 + b), (18, 9 + b)], rgba("#f6dc8d"))

    # Gleaming greatsword held upright with 3-frame traveling blade shine!
    rect(im, 38, 9 + b, 41, 31 + b, rgba("#8c96a6"))
    rect(im, 39, 10 + b, 40, 30 + b, rgba("#eef2f6"))
    shine_y = (13, 19, 25)[f] + b
    rect(im, 38, shine_y, 41, shine_y + 2, rgba("#fff7d6"))
    rect(im, 35, 31 + b, 44, 34 + b, rgba("#d9a441"))
    rect(im, 38, 34 + b, 41, 41 + b, rgba("#5c3219"))
    return finalize_sprite(im)


# ==============================================================================
# 3. PET COMPANIONS (32x32, 2 frames)
# ==============================================================================
def make_pet_cat(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = (0, 1, -1)[frame % 3]
    # Plump ginger academy tabby cat
    ellipse(im, 6, 13 + b, 24, 26 + b, rgba("#d96b1f"))
    ellipse(im, 8, 15 + b, 22, 25 + b, rgba("#f08833"))
    ellipse(im, 10, 18 + b, 21, 26 + b, rgba("#fae6c8"))  # cream belly
    # Tabby back stripes
    rect(im, 11, 14 + b, 13, 17 + b, rgba("#9e4210"))
    rect(im, 16, 14 + b, 18, 17 + b, rgba("#9e4210"))
    # Expressive curled tail
    ty = 13 + b + (0, -3, 2)[frame % 3]
    line(im, 7, 20 + b, 3, ty + 2, rgba("#c25515"), 3)
    ellipse(im, 1, ty, 5, ty + 4, rgba("#fae6c8"))
    # Head & ears
    ellipse(im, 13, 5 + b, 27, 18 + b, rgba("#f08833"))
    ellipse(im, 15, 7 + b, 25, 16 + b, rgba("#fca453"))
    poly(im, [(14, 7 + b), (15, 2 + b), (19, 6 + b)], rgba("#c25515"))
    poly(im, [(22, 6 + b), (26, 2 + b), (27, 7 + b)], rgba("#c25515"))
    px(im, 16, 5 + b, rgba("#f5b8b8"))
    px(im, 25, 5 + b, rgba("#f5b8b8"))
    rect(im, 17, 10 + b, 19, 12 + b, rgba("#1b130e"))
    rect(im, 23, 10 + b, 25, 12 + b, rgba("#1b130e"))
    px(im, 17, 10 + b, rgba("#ffffff"))
    px(im, 23, 10 + b, rgba("#ffffff"))
    px(im, 21, 13 + b, rgba("#e87b86"))
    # Crimson & brass academy bow collar
    rect(im, 15, 16 + b, 24, 18 + b, rgba("#9b2226"))
    rect(im, 19, 17 + b, 21, 19 + b, rgba("#f1cf7a"))
    # Little white paws
    rect(im, 9 + frame, 24, 12 + frame, 28, rgba("#fae6c8"))
    rect(im, 19 - frame, 24, 22 - frame, 28, rgba("#fae6c8"))
    return finalize_sprite(im)


def make_pet_owl(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = (0, -1, 1)[frame % 3]
    wy = 12 + b + (0, 4, -2)[frame % 3]
    poly(im, [(2, wy), (9, 11 + b), (9, 21 + b)], rgba("#d6cbb8"))
    poly(im, [(29, wy), (22, 11 + b), (22, 21 + b)], rgba("#d6cbb8"))
    ellipse(im, 8, 7 + b, 23, 25 + b, rgba("#f5efe0"))
    ellipse(im, 10, 14 + b, 21, 24 + b, rgba("#e6dac3"))
    # Feather speckles
    for sx, sy in ((13, 17), (17, 17), (15, 20), (19, 20)):
        px(im, sx, sy + b, rgba("#a68e6d"))
    # Round brass spectacles
    ellipse(im, 10, 10 + b, 15, 15 + b, rgba("#c89131"))
    ellipse(im, 16, 10 + b, 21, 15 + b, rgba("#c89131"))
    ellipse(im, 11, 11 + b, 14, 14 + b, rgba("#fff9e6"))
    ellipse(im, 17, 11 + b, 20, 14 + b, rgba("#fff9e6"))
    rect(im, 12, 12 + b, 13, 13 + b, rgba("#1b130e"))
    rect(im, 18, 12 + b, 19, 13 + b, rgba("#1b130e"))
    poly(im, [(15, 14 + b), (17, 14 + b), (16, 17 + b)], rgba("#d98a2b"))
    # Scholar mortarboard cap
    poly(im, [(8, 6 + b), (16, 3 + b), (24, 6 + b), (16, 9 + b)], rgba("#253054"))
    line(im, 23, 6 + b, 25, 10 + b, rgba("#f1cf7a"), 1)
    return finalize_sprite(im)


def make_pet_plane(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = (0, 1, -1)[frame % 3]
    poly(im, [(4, 16 + b), (27, 7 + b), (20, 24 + b)], rgba("#f5e8cb"))
    poly(im, [(4, 16 + b), (27, 7 + b), (15, 17 + b)], rgba("#e3cd9e"))
    poly(im, [(15, 17 + b), (20, 24 + b), (14, 21 + b)], rgba("#c4a672"))
    # Illuminated arcane rune markings on wings
    line(im, 8, 15 + b, 24, 9 + b, rgba("#3b82c4"), 1)
    line(im, 12, 17 + b, 21, 13 + b, rgba("#c89131"), 1)
    # Trailing starlight shimmer
    star4(im, 4 if frame == 0 else 3, 19 + b, 2, rgba("#79dcf2"), rgba("#ffffff"))
    return finalize_sprite(im)


# ==============================================================================
# 4. ACADEMY MONSTERS (48x48, 2 frames) — Richly Shaded & Distinct Silhouettes
# ==============================================================================
def make_origami(frame: int) -> Image.Image:
    im = new_img(48, 48)
    b = (2, -2, 0)[frame % 3]
    wing_y = 18 + b + (-2, 4, 1)[frame % 3]
    # Razor parchment crane wings with red/gold seal runes
    poly(im, [(4, wing_y), (22, 13 + b), (19, 27 + b), (9, 25 + b)], rgba("#f5e6c4"))
    poly(im, [(43, wing_y), (25, 13 + b), (28, 27 + b), (38, 25 + b)], rgba("#e6d0a1"))
    line(im, 6, wing_y + 1, 20, 19 + b, rgba("#c4a36c"), 2)
    line(im, 41, wing_y + 1, 27, 19 + b, rgba("#c4a36c"), 2)
    # Folded diamond body
    poly(im, [(23, 6 + b), (32, 22 + b), (23, 38 + b), (15, 22 + b)], rgba("#faf0d7"))
    poly(im, [(23, 6 + b), (32, 22 + b), (23, 24 + b)], rgba("#dfd0b2"))
    poly(im, [(23, 24 + b), (32, 22 + b), (23, 38 + b)], rgba("#c7b28a"))
    # Crimson wax runes on wings
    rect(im, 10, wing_y + 2, 13, wing_y + 5, rgba("#9b2226"))
    rect(im, 34, wing_y + 2, 37, wing_y + 5, rgba("#9b2226"))
    # Glowing cobalt arcane eye
    ellipse(im, 19, 17 + b, 28, 25 + b, rgba("#1e3a6e"))
    ellipse(im, 21, 19 + b, 26, 23 + b, rgba("#3fb5d6"))
    rect(im, 23, 20 + b, 24, 22 + b, rgba("#ffffff"))
    return finalize_sprite(im)


def make_ink_slime(frame: int) -> Image.Image:
    im = new_img(48, 48)
    sq = (0, 3, -2)[frame % 3]
    # Glossy midnight calligraphy ink body with golden swirl glyphs
    ellipse(im, 7 - sq, 18 + sq, 40 + sq, 42, rgba("#191433"))
    ellipse(im, 10 - sq, 20 + sq, 37 + sq, 40, rgba("#2c2559"))
    ellipse(im, 13, 22 + sq, 29, 31 + sq, rgba("#433887"))
    # Specular sheen crescent
    ellipse(im, 14, 23 + sq, 21, 26 + sq, rgba("#9ba4f0"))
    # Glowing amber-gold calligraphy eyes
    ellipse(im, 15, 28 + sq, 20, 33 + sq, rgba("#d99126"))
    ellipse(im, 27, 28 + sq, 32, 33 + sq, rgba("#d99126"))
    rect(im, 17, 29 + sq, 19, 31 + sq, rgba("#fff3b8"))
    rect(im, 29, 29 + sq, 31, 31 + sq, rgba("#fff3b8"))
    # Floating gold-ink rune droplets rising above
    star4(im, 12, 12 - frame * 2, 2, rgba("#f1cf7a"), rgba("#ffffff"))
    ellipse(im, 34, 13 + frame * 2, 37, 16 + frame * 2, rgba("#4ea3e0"))
    return finalize_sprite(im)


def make_type_golem(frame: int) -> Image.Image:
    im = new_img(48, 48)
    b = (0, 2, -1)[frame % 3]
    # Riveted bronze mechanical legs
    rect(im, 13, 35, 19, 43, rgba("#5c3518"))
    rect(im, 28, 35, 34, 43, rgba("#5c3518"))
    rect(im, 14, 36, 18, 41, rgba("#8c5528"))
    rect(im, 29, 36, 33, 41, rgba("#8c5528"))
    # Walnut & brass antique printing press torso
    rect(im, 9, 13 + b, 38, 36 + b, rgba("#63371a"))
    rect(im, 11, 15 + b, 36, 34 + b, rgba("#8c5025"))
    # Brass corner plates & rivets
    rect(im, 9, 13 + b, 38, 16 + b, rgba("#c89131"))
    rect(im, 9, 33 + b, 38, 36 + b, rgba("#c89131"))
    for rx in (11, 23, 35):
        px(im, rx, 14 + b, rgba("#fff0b5"))
        px(im, rx, 34 + b, rgba("#fff0b5"))
    # Dark engraved letterpress screen with glowing rune glyph
    rect(im, 14, 19 + b, 33, 30 + b, rgba("#1b130e"))
    rect(im, 16, 21 + b, 20, 28 + b, rgba("#4ea3e0"))
    rect(im, 27, 21 + b, 31, 28 + b, rgba("#4ea3e0"))
    if frame == 1:
        rect(im, 20, 23 + b, 27, 26 + b, rgba("#f1cf7a"))
    # Top parchment paper roll + brass crank handle
    rect(im, 14, 7 + b, 33, 13 + b, rgba("#f5e8cb"))
    rect(im, 15, 8 + b, 32, 10 + b, rgba("#fff8e8"))
    rect(im, 38, 20 + b, 43, 23 + b, rgba("#c89131"))
    rect(im, 41, 17 + b, 43, 27 + b, rgba("#e6bb60"))
    return finalize_sprite(im)


def make_flask_imp(frame: int) -> Image.Image:
    im = new_img(48, 48)
    b = (0, 2, -1)[frame % 3]
    # Thick blown-glass Erlenmeyer flask with brass collar
    poly(
        im,
        [
            (19, 8 + b),
            (28, 8 + b),
            (29, 17 + b),
            (39, 36 + b),
            (36, 42 + b),
            (11, 42 + b),
            (8, 36 + b),
            (18, 17 + b),
        ],
        rgba("#c9e5ec"),
    )
    # Bubbling emerald alchemy brew
    poly(im, [(14, 25 + b), (33, 25 + b), (37, 36 + b), (34, 40 + b), (13, 40 + b), (10, 36 + b)], rgba("#1b7a4b"))
    poly(im, [(15, 26 + b), (32, 26 + b), (34, 34 + b), (13, 34 + b)], rgba("#35b874"))
    # Glass specular highlight streak
    line(im, 19, 18 + b, 13, 34 + b, rgba("#ffffff"), 2)
    # Fierce golden eyes glowing through potion
    rect(im, 17, 30 + b, 21, 34 + b, rgba("#f6dc8d"))
    rect(im, 26, 30 + b, 30, 34 + b, rgba("#f6dc8d"))
    px(im, 19, 32 + b, rgba("#9b2226"))
    px(im, 28, 32 + b, rgba("#9b2226"))
    # Brass rim & cork stopper + fizzing bubbles
    rect(im, 17, 13 + b, 30, 16 + b, rgba("#c89131"))
    rect(im, 18, 4 + b, 29, 9 + b, rgba("#8c5228"))
    rect(im, 19, 5 + b, 28, 7 + b, rgba("#b56f36"))
    ellipse(im, 21 + frame * 2, 18 + b, 25 + frame * 2, 22 + b, rgba("#a7f3d0"))
    ellipse(im, 25 - frame * 2, 12 + b, 27 - frame * 2, 14 + b, rgba("#6ee7b7"))
    return finalize_sprite(im)


def make_coil_sentinel(frame: int) -> Image.Image:
    im = new_img(48, 48)
    b = (0, 1, -1)[frame % 3]
    # Stepped brass & slate pedestal
    rect(im, 12, 36, 35, 43, rgba("#3b3532"))
    rect(im, 15, 32, 32, 37, rgba("#5c524a"))
    rect(im, 14, 36, 33, 38, rgba("#c89131"))
    # Central copper core + 4 wound brass tesla rings
    rect(im, 19, 15 + b, 28, 33, rgba("#7a371a"))
    for ry in (17, 21, 25, 29):
        rect(im, 14, ry + b, 33, ry + 2 + b, rgba("#c89131"))
        rect(im, 16, ry + b, 31, ry + 1 + b, rgba("#f1cf7a"))
    # Top glowing amethyst-sapphire plasma sphere
    ellipse(im, 15, 5 + b, 32, 18 + b, rgba("#5b2c86"))
    ellipse(im, 18, 7 + b, 29, 16 + b, rgba("#9f6be0" if frame == 0 else "#4ea3e0"))
    ellipse(im, 21, 9 + b, 25, 12 + b, rgba("#ffffff"))
    # Crackling arcane arcs
    if frame == 0:
        line(im, 7, 10, 15, 11, rgba("#79dcf2"), 2)
        line(im, 32, 11, 41, 8, rgba("#d4a3ff"), 2)
    else:
        line(im, 6, 16, 15, 13, rgba("#d4a3ff"), 2)
        line(im, 32, 13, 41, 17, rgba("#79dcf2"), 2)
    return finalize_sprite(im)


def make_condenser(frame: int) -> Image.Image:
    im = new_img(48, 48)
    b = (0, 1, -1)[frame % 3]
    # Heavy riveted bronze & cast-iron cauldron tank
    rect(im, 10, 12 + b, 37, 40, rgba("#3d3530"))
    rect(im, 12, 14 + b, 35, 38, rgba("#574d46"))
    rect(im, 10, 12 + b, 37, 15 + b, rgba("#c89131"))
    rect(im, 10, 37, 37, 40, rgba("#c89131"))
    # Brass side exhaust pipes
    rect(im, 5, 19 + b, 10, 31 + b, rgba("#8c5e28"))
    rect(im, 37, 19 + b, 42, 31 + b, rgba("#8c5e28"))
    # Glowing emerald pressure dial window
    ellipse(im, 16, 18 + b, 31, 33 + b, rgba("#13422b"))
    ellipse(im, 18, 20 + b, 29, 31 + b, rgba("#259c5e" if frame == 0 else "#4ade80"))
    ellipse(im, 20, 22 + b, 24, 25 + b, rgba("#d1fae5"))
    # Rising alchemical vapor puffs
    ellipse(im, 18 + frame * 2, 4, 25 + frame * 2, 10, rgba("#86efac"))
    ellipse(im, 25 - frame * 2, 6, 30 - frame * 2, 11, rgba("#bbf7d0"))
    return finalize_sprite(im)


def make_ball_turret(frame: int) -> Image.Image:
    im = new_img(48, 48)
    b = (0, 1, -1)[frame % 3]
    # Spoked wooden-and-iron wheels
    ellipse(im, 10, 33, 20, 43, rgba("#2e1c12"))
    ellipse(im, 27, 33, 37, 43, rgba("#2e1c12"))
    ellipse(im, 13, 36, 17, 40, rgba("#c89131"))
    ellipse(im, 30, 36, 34, 40, rgba("#c89131"))
    # Crimson lacquer & brass pitching automaton chassis
    rect(im, 11, 16 + b, 35, 35 + b, rgba("#7a1519"))
    rect(im, 13, 18 + b, 33, 33 + b, rgba("#a82328"))
    rect(im, 11, 16 + b, 35, 19 + b, rgba("#c89131"))
    # Flared brass cannon barrel pointing right
    rect(im, 29, 21 + b, 42, 29 + b, rgba("#5a534c"))
    rect(im, 39, 19 + b, 44, 31 + b, rgba("#d9a441"))
    # Top golden arcane ball hopper
    ellipse(im, 16, 7 + b, 31, 18 + b, rgba("#d9a441"))
    ellipse(im, 19, 9 + b, 27, 15 + b, rgba("#fff0b5"))
    # Glowing brass rangefinder lens
    ellipse(im, 16, 22 + b, 23, 29 + b, rgba("#1b130e"))
    ellipse(im, 18, 24 + b, 21, 27 + b, rgba("#79dcf2" if frame == 0 else "#f6dc8d"))
    return finalize_sprite(im)


def make_dumbbell_golem(frame: int) -> Image.Image:
    im = new_img(48, 48)
    b = (0, 2, -1)[frame % 3]
    # Heavy armored legs
    rect(im, 13, 35, 21, 44, rgba("#332c29"))
    rect(im, 26, 35, 34, 44, rgba("#332c29"))
    rect(im, 14, 39, 20, 42, rgba("#c89131"))
    rect(im, 27, 39, 33, 42, rgba("#c89131"))
    # Broad iron-and-brass torso
    poly(im, [(10, 12 + b), (37, 12 + b), (34, 35 + b), (13, 35 + b)], rgba("#3f3936"))
    poly(im, [(13, 14 + b), (34, 14 + b), (31, 33 + b), (16, 33 + b)], rgba("#5e5650"))
    # Blazing amber rune core on chest
    poly(im, [(23, 18 + b), (29, 24 + b), (23, 30 + b), (18, 24 + b)], rgba("#c89131"))
    poly(im, [(23, 20 + b), (27, 24 + b), (23, 28 + b), (20, 24 + b)], rgba("#ff9f2e"))
    # Glowing visor slit
    rect(im, 16, 14 + b, 31, 17 + b, rgba("#1b130e"))
    rect(im, 18, 15 + b, 29, 16 + b, rgba("#f6dc8d"))
    # Enormous cast-iron barbell fists with brass bands
    rect(im, 3, 16 + b, 12, 32 + b, rgba("#292320"))
    rect(im, 35, 16 + b, 44, 32 + b, rgba("#292320"))
    rect(im, 5, 18 + b, 10, 30 + b, rgba("#524a45"))
    rect(im, 37, 18 + b, 42, 30 + b, rgba("#524a45"))
    rect(im, 6, 22 + b, 9, 26 + b, rgba("#d9a441"))
    rect(im, 38, 22 + b, 41, 26 + b, rgba("#d9a441"))
    return finalize_sprite(im)


def make_hourglass_wraith(frame: int) -> Image.Image:
    im = new_img(48, 48)
    b = (2, -2, 0)[frame % 3]
    # Ethereal violet-indigo time wisps
    poly(im, [(5, 22 + b), (13, 14 + b), (12, 35 + b), (7, 32 + b)], rgba("#4b3c8c"))
    poly(im, [(42, 22 + b), (34, 14 + b), (35, 35 + b), (40, 32 + b)], rgba("#4b3c8c"))
    # Ornate burnished brass hourglass frame
    rect(im, 12, 7 + b, 35, 11 + b, rgba("#b5812b"))
    rect(im, 13, 8 + b, 34, 10 + b, rgba("#f1cf7a"))
    rect(im, 12, 37 + b, 35, 41 + b, rgba("#b5812b"))
    rect(im, 13, 38 + b, 34, 40 + b, rgba("#f1cf7a"))
    line(im, 14, 11 + b, 14, 37 + b, rgba("#c89131"), 2)
    line(im, 33, 11 + b, 33, 37 + b, rgba("#c89131"), 2)
    # Upper & lower celestial glass bulbs
    poly(im, [(15, 11 + b), (32, 11 + b), (24, 24 + b)], rgba("#306fa8"))
    poly(im, [(24, 24 + b), (32, 37 + b), (15, 37 + b)], rgba("#58459e"))
    # Falling golden sand stream & luminous eyes
    line(im, 24, 17 + b, 24, 35 + b, rgba("#f6dc8d"), 2)
    poly(im, [(18, 37 + b), (29, 37 + b), (24, 30 + b)], rgba("#e6bb60"))
    rect(im, 19, 14 + b, 21, 17 + b, rgba("#fff3b8"))
    rect(im, 26, 14 + b, 28, 17 + b, rgba("#fff3b8"))
    return finalize_sprite(im)


# ==============================================================================
# 5. SCULPTED CHAPTER BOSSES (96x96, 2 frames!) — Showstopper Focal Points
# ==============================================================================
def make_boss_grimoire(frame: int) -> Image.Image:
    """Ch.1 Boss: 未完结古籍魔导书 — Giant levitating leather-and-brass chained grimoire with blazing starlight eye."""
    im = new_img(96, 96)
    b = (3, -3, 0)[frame % 3]
    wy = 22 + b + (-2, 5, 1)[frame % 3]

    # Grand fluttering wings of illuminated parchment pages
    poly(im, [(4, wy), (33, 26 + b), (30, 68 + b), (10, 60 + b)], rgba("#f5e6c4"))
    poly(im, [(91, wy), (62, 26 + b), (65, 68 + b), (85, 60 + b)], rgba("#f5e6c4"))
    poly(im, [(11, wy + 8), (33, 32 + b), (30, 62 + b), (15, 55 + b)], rgba("#e6cf9d"))
    poly(im, [(84, wy + 8), (62, 32 + b), (65, 62 + b), (80, 55 + b)], rgba("#e6cf9d"))
    # Calligraphic ink lines on fluttering pages
    for ly in range(wy + 12, wy + 34, 6):
        line(im, 14, ly, 28, ly + 4, rgba("#8c6b43"), 1)
        line(im, 67, ly + 4, 81, ly, rgba("#8c6b43"), 1)

    # Heavy ornate indigo-walnut leather binding
    rect(im, 24, 18 + b, 71, 74 + b, rgba("#251a3d"))
    rect(im, 27, 21 + b, 68, 71 + b, rgba("#38285c"))
    # Intricate brass corner clasps & rivets
    for cx, cy in ((24, 18), (61, 18), (24, 64), (61, 64)):
        rect(im, cx, cy + b, cx + 10, cy + 10 + b, rgba("#b5812b"))
        rect(im, cx + 2, cy + 2 + b, cx + 8, cy + 8 + b, rgba("#f1cf7a"))
    # Open central illuminated pages
    rect(im, 31, 25 + b, 64, 67 + b, rgba("#f7ebd0"))
    rect(im, 46, 25 + b, 49, 67 + b, rgba("#c7ab7c"))
    # Blazing celestial eye at center of grimoire
    ellipse(im, 34, 32 + b, 61, 58 + b, rgba("#1e4f86"))
    ellipse(im, 38, 36 + b, 57, 54 + b, rgba("#3fb5d6"))
    ellipse(im, 43, 39 + b, 52, 51 + b, rgba("#14192e"))
    ellipse(im, 45, 41 + b, 49, 45 + b, rgba("#fff3b8"))
    # Crimson silk bookmark ribbons flowing beneath
    poly(im, [(38, 72 + b), (45, 72 + b), (42 - frame * 3, 90), (35 - frame * 3, 86)], rgba("#9b2226"))
    poly(im, [(51, 72 + b), (58, 72 + b), (61 + frame * 3, 89), (54 + frame * 3, 85)], rgba("#bd2d32"))
    # Orbiting gold & sapphire runes
    star4(im, 15, 16 + frame * 3, 5, rgba("#4ea3e0"), rgba("#ffffff"))
    star4(im, 80, 18 - frame * 3, 5, rgba("#f1cf7a"), rgba("#ffffff"))
    return finalize_sprite(im)


def make_boss_reactor(frame: int) -> Image.Image:
    """Ch.2 Boss: 过载反应釜巨像 — Massive riveted brass & emerald plasma alchemical furnace colossus."""
    im = new_img(96, 96)
    b = (0, 2, -2)[frame % 3]
    # Heavy pistons & brass legs
    rect(im, 24, 72, 39, 90, rgba("#3b3530"))
    rect(im, 56, 72, 71, 90, rgba("#3b3530"))
    rect(im, 27, 75, 36, 87, rgba("#c89131"))
    rect(im, 59, 75, 68, 87, rgba("#c89131"))
    # Twin copper exhaust chimneys with emerald vapor
    rect(im, 21, 10 + b, 31, 28 + b, rgba("#574d46"))
    rect(im, 64, 10 + b, 74, 28 + b, rgba("#574d46"))
    rect(im, 20, 10 + b, 32, 13 + b, rgba("#c89131"))
    rect(im, 63, 10 + b, 75, 13 + b, rgba("#c89131"))
    ellipse(im, 18 + frame * 2, 2, 34 + frame * 2, 12, rgba("#4ade80"))
    ellipse(im, 61 - frame * 2, 2, 77 - frame * 2, 12, rgba("#4ade80"))
    # Massive riveted bronze reactor vessel
    ellipse(im, 18, 20 + b, 77, 77 + b, rgba("#6b3c17"))
    ellipse(im, 22, 24 + b, 73, 73 + b, rgba("#9e5d24"))
    rect(im, 19, 44 + b, 76, 52 + b, rgba("#d9a441"))
    for rx in range(24, 74, 10):
        rect(im, rx, 46 + b, rx + 2, 49 + b, rgba("#fff0b5"))
    # Huge bubbling emerald plasma core window
    ellipse(im, 31, 31 + b, 64, 64 + b, rgba("#0c422c"))
    ellipse(im, 35, 35 + b, 60, 60 + b, rgba("#1fa665"))
    ellipse(im, 40, 40 + b, 55, 55 + b, rgba("#6ee7b7" if frame == 0 else "#fef08a"))
    # Blazing furnace gauge eyes
    rect(im, 35, 25 + b, 43, 30 + b, rgba("#c9383c"))
    rect(im, 52, 25 + b, 60, 30 + b, rgba("#c9383c"))
    px(im, 39, 27 + b, rgba("#fff0b5"))
    px(im, 56, 27 + b, rgba("#fff0b5"))
    # Massive articulated iron & brass claw gauntlets
    rect(im, 5, 34 + b, 20, 66 + b, rgba("#47413c"))
    rect(im, 75, 34 + b, 90, 66 + b, rgba("#47413c"))
    rect(im, 7, 56 + b, 18, 70 + b, rgba("#d9a441"))
    rect(im, 77, 56 + b, 88, 70 + b, rgba("#d9a441"))
    return finalize_sprite(im)


def make_boss_coach(frame: int) -> Image.Image:
    """Ch.3 Boss: 铁血体测构装体 — Crimson-lacquer & burnished-brass gymnasium colossus."""
    im = new_img(96, 96)
    b = (0, 3, -1)[frame % 3]
    # Heavy armored greaves
    rect(im, 25, 69, 40, 90, rgba("#2e2623"))
    rect(im, 55, 69, 70, 90, rgba("#2e2623"))
    rect(im, 27, 74, 38, 80, rgba("#c89131"))
    rect(im, 57, 74, 68, 80, rgba("#c89131"))
    # Broad crimson-lacquer & gold breastplate
    poly(im, [(18, 24 + b), (77, 24 + b), (70, 71 + b), (25, 71 + b)], rgba("#7a1519"))
    poly(im, [(23, 28 + b), (72, 28 + b), (65, 66 + b), (30, 66 + b)], rgba("#a82328"))
    # Golden Academy chevron crest
    poly(im, [(34, 36 + b), (61, 36 + b), (47, 57 + b)], rgba("#d9a441"))
    poly(im, [(39, 39 + b), (56, 39 + b), (47, 52 + b)], rgba("#f6dc8d"))
    # Armored helm with glowing visor & brass plume
    rect(im, 33, 9 + b, 62, 27 + b, rgba("#47413c"))
    rect(im, 36, 15 + b, 59, 21 + b, rgba("#3fb5d6" if frame == 0 else "#f6dc8d"))
    poly(im, [(43, 9 + b), (47, 2 + b), (52, 9 + b)], rgba("#d9a441"))
    # Enormous brass-trimmed weighted gauntlets
    rect(im, 4, 30 + b, 21, 64 + b, rgba("#332c29"))
    rect(im, 74, 30 + b, 91, 64 + b, rgba("#332c29"))
    rect(im, 7, 48 + b, 19, 62 + b, rgba("#d9a441"))
    rect(im, 76, 48 + b, 88, 62 + b, rgba("#d9a441"))
    return finalize_sprite(im)


def make_boss_clock(frame: int) -> Image.Image:
    """Ch.4 Boss: 终审时之钟魔 — Majestic celestial brass astrolabe & clockwork seraphim."""
    im = new_img(96, 96)
    b = (3, -3, 0)[frame % 3]
    # Radiant starlight-feathered wings
    poly(im, [(4, 26 + b), (27, 32 + b), (24, 67 + b), (7, 73 + b)], rgba("#5e64b8"))
    poly(im, [(91, 26 + b), (68, 32 + b), (71, 67 + b), (88, 73 + b)], rgba("#5e64b8"))
    poly(im, [(10, 33 + b), (26, 38 + b), (24, 60 + b), (13, 64 + b)], rgba("#a8b2f0"))
    poly(im, [(85, 33 + b), (69, 38 + b), (71, 60 + b), (82, 64 + b)], rgba("#a8b2f0"))
    # Outer celestial burnished-brass astrolabe bezel
    ellipse(im, 19, 15 + b, 76, 72 + b, rgba("#9a6d23"))
    ellipse(im, 23, 19 + b, 72, 68 + b, rgba("#d9a441"))
    ellipse(im, 28, 24 + b, 67, 63 + b, rgba("#1c1a3d"))
    # 12 Golden clock numerals
    for ang in range(0, 360, 30):
        rad = math.radians(ang)
        nx = int(47.5 + math.cos(rad) * 16)
        ny = int(43.5 + b + math.sin(rad) * 16)
        rect(im, nx - 1, ny - 1, nx + 1, ny + 1, rgba("#f6dc8d"))
    # Sweeping sapphire & crimson clock hands
    line(im, 47, 43 + b, 47, 28 + b, rgba("#66c7e8"), 3)
    hx = (60, 56, 52)[frame % 3]
    hy = (43, 53, 56)[frame % 3] + b
    line(im, 47, 43 + b, hx, hy, rgba("#d93b3f"), 3)
    ellipse(im, 43, 39 + b, 52, 48 + b, rgba("#fff0b5"))
    # Royal golden crown & swinging pendulum tail
    poly(im, [(37, 15 + b), (47, 3 + b), (58, 15 + b)], rgba("#f1cf7a"))
    px_off = (-5, 5, 0)[frame % 3]
    line(im, 47, 71 + b, 47 + px_off, 88, rgba("#c89131"), 3)
    ellipse(im, 42 + px_off, 83, 52 + px_off, 93, rgba("#66c7e8"))
    ellipse(im, 45 + px_off, 86, 49 + px_off, 90, rgba("#ffffff"))
    return finalize_sprite(im)


# ==============================================================================
# 6. FOUR ORNATE HELD ACADEMY WEAPONS (44x24, 3 animated frames each!)
# ==============================================================================
def make_wpn_pen_blade(frame: int = 0) -> Image.Image:
    im = new_img(44, 24)
    f = frame % 3
    # Sculpted walnut grip + brass pommel jewel
    ellipse(im, 2, 10, 6, 14, rgba("#c89131"))
    px(im, 4, 12, rgba("#fff3b8"))
    rect(im, 6, 10, 13, 14, rgba("#3b2213"))
    rect(im, 7, 11, 12, 13, rgba("#7c4b2b"))
    # Winged brass fountain-nib crossguard
    poly(im, [(13, 5), (18, 10), (18, 14), (13, 19), (15, 12)], rgba("#d9a441"))
    poly(im, [(14, 7), (17, 11), (17, 13), (14, 17)], rgba("#fff0b5"))
    # Razor-tapered crystalline starlight blade + 3-frame traveling gleam!
    poly(im, [(17, 8), (35, 9), (42, 12), (35, 15), (17, 16)], rgba("#1b6fa8"))
    poly(im, [(18, 9), (34, 10), (40, 12), (34, 14), (18, 15)], rgba("#5cd6f5"))
    line(im, 19, 12, 38, 12, rgba("#e0f7ff"), 2)
    gx = (21, 28, 35)[f]
    poly(im, [(gx, 9), (gx + 3, 12), (gx, 15), (gx - 2, 12)], rgba("#ffffff"))
    return finalize_sprite(im, rim=False)


def make_wpn_cube_gun(frame: int = 0) -> Image.Image:
    im = new_img(44, 24)
    f = frame % 3
    # Ergonomic walnut pistol grip & brass frame
    poly(im, [(6, 14), (12, 14), (10, 22), (5, 21)], rgba("#4a2915"))
    rect(im, 7, 15, 10, 20, rgba("#7c4b2b"))
    rect(im, 7, 9, 28, 15, rgba("#332015"))
    rect(im, 8, 10, 27, 14, rgba("#b5812b"))
    rect(im, 9, 10, 26, 11, rgba("#f1cf7a"))
    # Levitating rotating arcane cube core (3-frame bob & glow)
    cy = (6, 5, 7)[f]
    core_col = ("#38bdf8", "#818cf8", "#67e8f9")[f]
    rect(im, 15, cy, 22, cy + 7, rgba("#1e40af"))
    rect(im, 16, cy + 1, 21, cy + 6, rgba(core_col))
    rect(im, 18, cy + 2, 20, cy + 4, rgba("#ffffff"))
    # Twin magnetic rail barrels + muzzle spark
    rect(im, 28, 7, 40, 10, rgba("#57534e"))
    rect(im, 28, 14, 40, 17, rgba("#57534e"))
    rect(im, 29, 8, 39, 9, rgba("#cbd5e1"))
    rect(im, 29, 15, 39, 16, rgba("#cbd5e1"))
    beam_col = ("#79dcf2", "#f6dc8d", "#bae6fd")[f]
    rect(im, 29, 11, 41 + (1 if f == 1 else 0), 13, rgba(beam_col))
    return finalize_sprite(im, rim=False)


def make_wpn_alch_cannon(frame: int = 0) -> Image.Image:
    im = new_img(44, 24)
    f = frame % 3
    # Heavy bronze cannon stock & brass reinforcement bands
    rect(im, 3, 10, 9, 16, rgba("#4a2915"))
    rect(im, 7, 7, 34, 17, rgba("#5c2610"))
    rect(im, 8, 8, 33, 16, rgba("#9a3d18"))
    rect(im, 9, 8, 32, 10, rgba("#c95a28"))
    # Brass barrel bands & flared muzzle bell
    rect(im, 11, 7, 13, 17, rgba("#d9a441"))
    rect(im, 26, 7, 28, 17, rgba("#d9a441"))
    poly(im, [(33, 5), (41, 4), (41, 20), (33, 19)], rgba("#b5812b"))
    rect(im, 35, 6, 39, 18, rgba("#f1cf7a"))
    # Glowing molten alchemy pressure window (3-frame heat pulse)
    glow = ("#e63946", "#f59e0b", "#fb7185")[f]
    rect(im, 15, 9, 24, 15, rgba("#4a0e12"))
    rect(im, 16, 10, 23, 14, rgba(glow))
    rect(im, 18 + (f - 1), 11, 20 + (f - 1), 13, rgba("#fff3c4"))
    return finalize_sprite(im, rim=False)


def make_wpn_star_staff(frame: int = 0) -> Image.Image:
    im = new_img(44, 24)
    f = frame % 3
    # Fluted walnut shaft + gilded spiral grip
    rect(im, 3, 10, 28, 14, rgba("#3b2213"))
    rect(im, 4, 11, 27, 13, rgba("#7c4b2b"))
    for gx in (9, 15, 21):
        line(im, gx, 10, gx + 2, 14, rgba("#d9a441"), 1)
    # Crescent brass astrolabe head cradle
    ellipse(im, 26, 6, 36, 18, rgba("#c89131"))
    ellipse(im, 29, 8, 36, 16, rgba("#000000", 0))
    # Floating 3-frame rotating starlight crystal + orbiting dust motes
    col = ("#5cd6f5", "#c084fc", "#f6dc8d")[f]
    star4(im, 36, 12, 7 if f != 1 else 6, rgba(col), rgba("#ffffff"))
    mote_ang = f * (math.pi * 2 / 3)
    mx = int(36 + math.cos(mote_ang) * 7)
    my = int(12 + math.sin(mote_ang) * 7)
    px(im, mx, my, rgba("#fff7d6"))
    return finalize_sprite(im, rim=False)


# ==============================================================================
# 7. WORLD INTERACTIVE PROPS & TOWN HALL ARCHITECTURAL DECOR (48x48)
# ==============================================================================
def make_crate() -> Image.Image:
    im = new_img(48, 48)
    rect(im, 8, 11, 39, 41, rgba("#5c3219"))
    rect(im, 10, 13, 37, 39, rgba("#8c5228"))
    for py in (20, 29):
        line(im, 10, py, 37, py, rgba("#4a2915"), 2)
    line(im, 10, 13, 37, 39, rgba("#6e3e1e"), 3)
    for cx, cy in ((8, 11), (34, 11), (8, 36), (34, 36)):
        rect(im, cx, cy, cx + 5, cy + 5, rgba("#c89131"))
        rect(im, cx + 1, cy + 1, cx + 4, cy + 4, rgba("#f1cf7a"))
    ellipse(im, 20, 22, 27, 29, rgba("#9b2226"))
    px(im, 23, 25, rgba("#f1cf7a"))
    return finalize_sprite(im)


def make_chest(opened: bool) -> Image.Image:
    im = new_img(48, 48)
    rect(im, 6, 20, 41, 41, rgba("#5c2e16"))
    rect(im, 8, 22, 39, 39, rgba("#8c4923"))
    rect(im, 6, 20, 41, 23, rgba("#d9a441"))
    rect(im, 14, 20, 17, 41, rgba("#c89131"))
    rect(im, 30, 20, 33, 41, rgba("#c89131"))
    rect(im, 21, 23, 26, 29, rgba("#f1cf7a"))
    if not opened:
        rect(im, 7, 12, 40, 21, rgba("#70381b"))
        rect(im, 9, 14, 38, 19, rgba("#9e552b"))
        rect(im, 21, 12, 26, 21, rgba("#d9a441"))
    else:
        rect(im, 7, 6, 40, 15, rgba("#472310"))
        rect(im, 10, 17, 37, 21, rgba("#f6dc8d"))
    return finalize_sprite(im)


def make_shrine(used: bool) -> Image.Image:
    im = new_img(48, 48)
    # Carved cream-marble academy starlight basin
    rect(im, 10, 34, 37, 43, rgba("#9c8a72"))
    rect(im, 12, 35, 35, 39, rgba("#c4b299"))
    rect(im, 16, 23, 31, 35, rgba("#b5a389"))
    ellipse(im, 7, 13, 40, 27, rgba("#dfd0b8"))
    ellipse(im, 10, 15, 37, 25, rgba("#4a423a" if used else "#2b8bc4"))
    if not used:
        ellipse(im, 14, 17, 33, 23, rgba("#8ee4fa"))
        star4(im, 23, 9, 4, rgba("#f6dc8d"), rgba("#ffffff"))
        star4(im, 16, 12, 2, rgba("#79dcf2"))
        star4(im, 31, 11, 2, rgba("#79dcf2"))
    return finalize_sprite(im)


def make_lamp(frame: int) -> Image.Image:
    """Ornate cast-iron & brass academy courtyard street lantern (48x48)."""
    im = new_img(48, 48)
    # Carved stone & brass base + fluted post
    rect(im, 18, 40, 29, 45, rgba("#4a413a"))
    rect(im, 20, 37, 27, 41, rgba("#6e6258"))
    rect(im, 22, 19, 25, 38, rgba("#362f2a"))
    rect(im, 21, 20, 26, 22, rgba("#c89131"))
    # Brass lantern housing
    rect(im, 16, 8, 31, 20, rgba("#2e2620"))
    rect(im, 17, 9, 30, 19, rgba("#b5812b"))
    glow = ("#f6dc8d", "#fff2bd", "#f5a94c")[frame]
    rect(im, 19, 10, 28, 18, rgba(glow))
    rect(im, 22, 11, 25, 16, rgba("#ffffff"))
    # Pointed brass roof cap
    poly(im, [(14, 8), (23, 3), (33, 8)], rgba("#4a3d33"))
    px(im, 23, 2, rgba("#f1cf7a"))
    return finalize_sprite(im)


def make_portal_dungeon(frame: int) -> Image.Image:
    """Grand Gothic Limestone & Brass Trial Portal Archway (48x48)."""
    im = new_img(48, 48)
    # Carved limestone archway with brass keystone & rune columns
    ellipse(im, 5, 4, 42, 43, rgba("#8f7e68"))
    ellipse(im, 8, 7, 39, 42, rgba("#c7b59b"))
    ellipse(im, 11, 10, 36, 41, rgba("#1e2347"))
    # Swirling celestial sapphire & gold vortex
    ellipse(im, 13, 12, 34, 39, rgba(("#2b7bb8", "#4f5fd4", "#3b8ec9")[frame % 3]))
    ellipse(im, 17, 16, 30, 35, rgba(("#8ee4fa", "#c7d2fe", "#a5f3fc")[frame % 3]))
    star4(im, 23, 25, (6, 5, 7)[frame % 3], rgba("#fff3b8"), rgba("#ffffff"))
    # Brass keystone & stepped base
    rect(im, 21, 5, 26, 10, rgba("#d9a441"))
    rect(im, 6, 39, 41, 44, rgba("#a6947c"))
    rect(im, 8, 40, 39, 42, rgba("#dfd0b8"))
    return finalize_sprite(im)


def make_portal_blackhole(frame: int) -> Image.Image:
    """Event-Horizon Black Hole Spire Portal (64x64, 3 frames) — Swirling Singularity & Accretion Disk!"""
    im = new_img(64, 64)
    f = frame % 3
    cx, cy = 32, 32
    phase = f * (math.pi * 2 / 3)

    # 1. Outer gravitational lensing aura (deep violet-indigo halo)
    ellipse(im, 5, 10, 59, 54, rgba("#1e1038", 125))
    ellipse(im, 9, 13, 55, 51, rgba("#3b1c6e", 175))

    # 2. Back tilted accretion disk arcs (upper-left / lower-right swirling plasma)
    for k in range(36):
        ang = phase + (k / 36.0) * math.pi * 2
        # Elliptical tilted disk rotated -20 deg
        dx = math.cos(ang) * 26
        dy = math.sin(ang) * 11
        rx = cx + dx * 0.94 - dy * 0.34
        ry = cy + dx * 0.34 + dy * 0.94
        if math.sin(ang) < 0:
            col = "#7e3af2" if k % 3 != 0 else "#f1cf7a"
            ellipse(im, int(rx - 2), int(ry - 2), int(rx + 2), int(ry + 2), rgba(col, 220))

    # 3. Spherical Gravitational Warp Halo (vertical photon ring)
    ellipse(im, 14, 14, 50, 50, rgba("#6d28d9", 230))
    ellipse(im, 16, 16, 48, 48, rgba("#c084fc", 240))
    ellipse(im, 18, 18, 46, 46, rgba("#fde68a", 250))

    # 4. Pitch-black Event Horizon Singularity Core
    ellipse(im, 20, 20, 44, 44, rgba("#07040e"))
    ellipse(im, 22, 22, 42, 42, rgba("#020105"))

    # 5. Front incandescent accretion disk crossing OVER the black-hole equator!
    for k in range(42):
        ang = phase + (k / 42.0) * math.pi * 2
        if math.sin(ang) >= -0.15:
            dx = math.cos(ang) * 27
            dy = math.sin(ang) * 10
            rx = cx + dx * 0.94 - dy * 0.34
            ry = cy + dx * 0.34 + dy * 0.94
            hot = math.sin(ang) > 0.35
            col = "#fff7d6" if (hot and k % 2 == 0) else "#f59e0b" if hot else "#a855f7"
            r_dot = 2 if hot else 1
            ellipse(im, int(rx - r_dot), int(ry - r_dot), int(rx + r_dot), int(ry + r_dot), rgba(col, 255))

    # 6. Orbiting starlight lensing glints (3 distinct positions across frames 0, 1, 2!)
    for m in range(4):
        ma = phase + m * (math.pi / 2)
        sx = int(cx + math.cos(ma) * 23)
        sy = int(cy + math.sin(ma) * 21)
        star4(im, sx, sy, 3 if m % 2 == 0 else 2, rgba("#f6dc8d" if m % 2 == 0 else "#c4b5fd"), rgba("#ffffff"))

    return im


def make_portal_tower() -> Image.Image:
    """Sealed Act II Brass Elevator Facade to Building #99 (48x48)."""
    im = new_img(48, 48)
    rect(im, 6, 5, 41, 44, rgba("#574d46"))
    rect(im, 9, 8, 38, 42, rgba("#2e2621"))
    # Brushed steel-bronze elevator doors
    rect(im, 11, 11, 23, 41, rgba("#80756c"))
    rect(im, 25, 11, 36, 41, rgba("#695f58"))
    rect(im, 11, 11, 36, 13, rgba("#c89131"))
    # Golden arcane seal chains crossed over doors
    line(im, 9, 15, 38, 34, rgba("#c89131"), 3)
    line(im, 38, 15, 9, 34, rgba("#c89131"), 3)
    line(im, 9, 15, 38, 34, rgba("#f6dc8d"), 1)
    line(im, 38, 15, 9, 34, rgba("#f6dc8d"), 1)
    # Central crimson-gold wax lock emblem
    ellipse(im, 18, 20, 29, 31, rgba("#9b2226"))
    star4(im, 23, 25, 4, rgba("#f6dc8d"))
    # Floor dial indicator at top
    rect(im, 19, 6, 28, 9, rgba("#1b130e"))
    rect(im, 21, 7, 26, 8, rgba("#d93b3f"))
    return finalize_sprite(im)


# --- NEW Town Hall Architectural Set-Dressing Sprites (48x48) ---
def make_prop_bookshelf() -> Image.Image:
    im = new_img(48, 48)
    rect(im, 5, 6, 42, 44, rgba("#3b2213"))
    rect(im, 7, 8, 40, 42, rgba("#5c361f"))
    rect(im, 4, 5, 43, 8, rgba("#7c4b2b"))
    rect(im, 6, 6, 41, 7, rgba("#c89131"))
    book_cols = ("#9b2226", "#275b8e", "#236842", "#b5812b", "#6a2b8c", "#8c4a24")
    for sy in (11, 21, 31):
        rect(im, 8, sy + 7, 39, sy + 9, rgba("#422514"))
        bx = 9
        idx = sy
        while bx < 37:
            bw = 3 if (idx % 3 != 0) else 4
            bh = 6 if (idx % 2 == 0) else 7
            rect(im, bx, sy + (7 - bh), min(38, bx + bw - 1), sy + 6, rgba(book_cols[idx % len(book_cols)]))
            px(im, bx + 1, sy + (8 - bh), rgba("#f1cf7a"))
            bx += bw + 1
            idx += 1
    return finalize_sprite(im)


def make_prop_forge_hearth(frame: int) -> Image.Image:
    im = new_img(48, 48)
    # Stone hearth chimney & blazing ember pit
    rect(im, 6, 10, 41, 42, rgba("#4f463f"))
    rect(im, 8, 12, 39, 40, rgba("#6e635a"))
    rect(im, 6, 10, 41, 13, rgba("#8f8378"))
    # Recessed firebox arch
    ellipse(im, 12, 19, 35, 39, rgba("#1f120d"))
    rect(im, 12, 28, 35, 39, rgba("#1f120d"))
    # Glowing coal bed & animated flames
    ellipse(im, 14, 30, 33, 38, rgba("#b82b1d"))
    flame_h = (23, 20, 22)[frame % 3]
    poly(im, [(17, 34), (23, flame_h), (30, 34)], rgba("#f59e0b"))
    poly(im, [(20, 34), (24, flame_h + 4), (28, 34)], rgba("#fff0b5"))
    # Brass tongs / grate bars
    for gx in (17, 23, 29):
        line(im, gx, 33, gx, 38, rgba("#2e2621"), 2)
    return finalize_sprite(im)


def make_prop_stall() -> Image.Image:
    im = new_img(48, 48)
    # Wooden counter & crates
    rect(im, 6, 26, 41, 43, rgba("#5c3219"))
    rect(im, 8, 28, 39, 41, rgba("#8c5228"))
    rect(im, 6, 25, 41, 28, rgba("#b5763e"))
    # Wooden awning poles
    rect(im, 7, 14, 9, 26, rgba("#4a2915"))
    rect(im, 38, 14, 40, 26, rgba("#4a2915"))
    # Crimson & parchment striped fabric awning
    for i, sx in enumerate(range(5, 42, 6)):
        col = "#9b2226" if i % 2 == 0 else "#f3e6c8"
        rect(im, sx, 7, min(42, sx + 5), 16, rgba(col))
    # Potion bottles & coins displayed on counter
    rect(im, 13, 21, 17, 25, rgba("#c9383c"))
    rect(im, 20, 21, 24, 25, rgba("#35b874"))
    ellipse(im, 29, 21, 35, 25, rgba("#f1cf7a"))
    return finalize_sprite(im)


def make_prop_weapon_rack() -> Image.Image:
    """Walnut Armory Weapon Rack displaying gleaming blades & brass heater shield (48x48)."""
    im = new_img(48, 48)
    # Walnut stand frame
    rect(im, 6, 37, 41, 43, rgba("#3b2213"))
    rect(im, 8, 38, 39, 41, rgba("#6b3e1f"))
    rect(im, 9, 10, 12, 39, rgba("#4a2915"))
    rect(im, 35, 10, 38, 39, rgba("#4a2915"))
    rect(im, 7, 11, 40, 14, rgba("#7c4b2b"))
    rect(im, 7, 25, 40, 28, rgba("#7c4b2b"))
    rect(im, 9, 12, 38, 13, rgba("#c89131"))
    # Left: gleaming blue starlight pen-blade
    rect(im, 15, 7, 18, 32, rgba("#3fb5d6"))
    rect(im, 16, 8, 17, 30, rgba("#e0f2fe"))
    rect(im, 13, 30, 20, 33, rgba("#d9a441"))
    rect(im, 16, 33, 17, 38, rgba("#5c3219"))
    # Center: crimson-and-brass heater shield
    poly(im, [(21, 16), (31, 16), (31, 26), (26, 32), (21, 26)], rgba("#9b2226"))
    poly(im, [(22, 17), (30, 17), (30, 25), (26, 30), (22, 25)], rgba("#c9383c"))
    line(im, 26, 17, 26, 30, rgba("#f1cf7a"), 2)
    line(im, 22, 22, 30, 22, rgba("#f1cf7a"), 2)
    # Right: gilded arcane staff
    rect(im, 32, 12, 34, 38, rgba("#8c5228"))
    ellipse(im, 30, 6, 36, 13, rgba("#d9a441"))
    ellipse(im, 31, 7, 35, 11, rgba("#b67ae8"))
    px(im, 33, 8, rgba("#ffffff"))
    return finalize_sprite(im)


def make_prop_banner(frame: int) -> Image.Image:
    """Hanging Crimson & Gold Academy Crest Wall Banner (24x40)."""
    im = new_img(24, 40)
    sway = (0, 1, -1)[frame % 3]
    # Brass hanging rod
    rect(im, 2, 3, 21, 5, rgba("#d9a441"))
    rect(im, 2, 3, 4, 6, rgba("#f6dc8d"))
    rect(im, 19, 3, 21, 6, rgba("#f6dc8d"))
    # Deep crimson swallowtail tapestry
    poly(im, [(4, 6), (19, 6), (19 + sway, 35), (12 + sway, 29), (4 + sway, 35)], rgba("#8c1e22"))
    poly(im, [(6, 7), (17, 7), (17 + sway, 32), (12 + sway, 27), (6 + sway, 32)], rgba("#b0272c"))
    # Gold border & academy star crest
    line(im, 5, 7, 5 + sway, 33, rgba("#d9a441"), 1)
    line(im, 18, 7, 18 + sway, 33, rgba("#d9a441"), 1)
    star4(im, 11 + sway, 17, 4, rgba("#f1cf7a"), rgba("#fff7d6"))
    return finalize_sprite(im, rim=False)


# ==============================================================================
# 8. CRISP 24x24 & 32x32 RPG UI ICONS (All Parchment & Brass Style)
# ==============================================================================
def make_icon_box(draw_fn) -> Image.Image:
    im = new_img(24, 24)
    draw_fn(im)
    return outline_img(im)


def icon_wpn_pen(im):
    line(im, 4, 20, 11, 13, rgba("#d9a441"), 3)
    poly(im, [(10, 14), (19, 4), (20, 5), (14, 14)], rgba("#3fb5d6"))
    line(im, 12, 12, 19, 5, rgba("#e0f2fe"), 1)


def icon_wpn_cube(im):
    rect(im, 5, 7, 19, 13, rgba("#b5762b"))
    rect(im, 9, 6, 14, 11, rgba("#3fb5d6"))
    rect(im, 7, 13, 10, 19, rgba("#5c3823"))
    rect(im, 17, 8, 21, 10, rgba("#bae6fd"))


def icon_wpn_cannon(im):
    rect(im, 4, 7, 18, 15, rgba("#a8481d"))
    rect(im, 17, 6, 21, 16, rgba("#d9a441"))
    rect(im, 8, 9, 14, 13, rgba("#c9383c"))


def icon_ui_armory(im):
    # Crossed sword + brass heater shield
    line(im, 4, 19, 19, 4, rgba("#e2e8f0"), 2)
    line(im, 4, 16, 8, 20, rgba("#d9a441"), 2)
    poly(im, [(8, 7), (19, 7), (19, 14), (13, 20), (8, 14)], rgba("#9b2226"))
    poly(im, [(10, 9), (17, 9), (17, 14), (13, 18), (10, 14)], rgba("#d9a441"))
    px(im, 13, 12, rgba("#fff7d6"))


def icon_wpn_staff(im):
    line(im, 5, 19, 15, 9, rgba("#7c4b2b"), 2)
    poly(im, [(17, 3), (21, 7), (17, 11), (13, 7)], rgba("#3fb5d6"))
    px(im, 17, 7, rgba("#fff3b8"))


def icon_head(im):
    poly(im, [(4, 14), (19, 14), (16, 10), (12, 4), (7, 10)], rgba("#2c3f7c"))
    rect(im, 5, 13, 18, 15, rgba("#d9a441"))
    px(im, 12, 8, rgba("#f1cf7a"))


def icon_body(im):
    poly(im, [(6, 5), (17, 5), (20, 10), (17, 12), (18, 20), (5, 20), (6, 12), (3, 10)], rgba("#2c3f7c"))
    rect(im, 10, 6, 13, 19, rgba("#f3e6c8"))
    rect(im, 9, 13, 14, 15, rgba("#d9a441"))


def icon_hands(im):
    rect(im, 6, 6, 17, 14, rgba("#7c4625"))
    rect(im, 8, 14, 15, 19, rgba("#c89131"))
    rect(im, 8, 8, 15, 12, rgba("#4ea3e0"))


def icon_feet(im):
    poly(im, [(7, 5), (14, 5), (14, 14), (20, 15), (20, 19), (6, 19)], rgba("#5c3518"))
    rect(im, 7, 16, 19, 18, rgba("#d9a441"))


def icon_accessory(im):
    ellipse(im, 5, 5, 18, 18, rgba("#c89131"))
    ellipse(im, 8, 8, 15, 15, rgba("#251d4a"))
    poly(im, [(11, 3), (14, 6), (11, 9), (8, 6)], rgba("#c9383c"))


def icon_potion(im):
    rect(im, 9, 3, 14, 6, rgba("#8c5228"))
    ellipse(im, 5, 8, 18, 20, rgba("#9b2226"))
    ellipse(im, 7, 10, 16, 18, rgba("#d94145"))
    rect(im, 8, 10, 10, 12, rgba("#fff1f2"))


def icon_credits(im):
    ellipse(im, 4, 4, 19, 19, rgba("#b5812b"))
    ellipse(im, 6, 6, 17, 17, rgba("#e6bb60"))
    poly(im, [(11, 7), (15, 11), (11, 16), (8, 11)], rgba("#fff5cc"))


def icon_enhance_stone(im):
    poly(im, [(11, 3), (19, 9), (16, 20), (7, 20), (4, 9)], rgba("#2775b8"))
    poly(im, [(11, 5), (16, 10), (14, 17), (9, 17), (7, 10)], rgba("#8ee4fa"))


def make_mat_icon(main_hex: str, hi_hex: str):
    def fn(im):
        poly(im, [(11, 4), (19, 10), (15, 19), (7, 19), (4, 10)], rgba(main_hex))
        poly(im, [(11, 6), (16, 11), (13, 16), (9, 16), (7, 11)], rgba(hi_hex))
    return fn


def make_core_icon(ring_hex: str, core_hex: str):
    def fn(im):
        ellipse(im, 4, 4, 19, 19, rgba(ring_hex))
        ellipse(im, 7, 7, 16, 16, rgba(core_hex))
        rect(im, 10, 8, 12, 10, rgba("#ffffff"))
    return fn


def make_gem_icon(main_hex: str, hi_hex: str):
    def fn(im):
        poly(im, [(11, 3), (19, 11), (11, 20), (4, 11)], rgba(main_hex))
        poly(im, [(11, 6), (15, 11), (11, 16), (8, 11)], rgba(hi_hex))
        px(im, 10, 8, rgba("#ffffff"))
    return fn


def icon_rune(im):
    rect(im, 5, 4, 18, 20, rgba("#38285c"))
    rect(im, 7, 6, 16, 18, rgba("#5c4499"))
    line(im, 11, 7, 11, 17, rgba("#79dcf2"), 2)
    line(im, 8, 10, 15, 14, rgba("#f6dc8d"), 2)


def icon_ui_bag(im):
    rect(im, 8, 4, 15, 7, rgba("#6b3e1f"))
    rect(im, 5, 7, 18, 19, rgba("#8c5228"))
    rect(im, 6, 8, 17, 13, rgba("#b06c35"))
    rect(im, 5, 13, 18, 14, rgba("#4a2914"))
    rect(im, 10, 11, 13, 15, rgba("#d9a441"))
    rect(im, 11, 12, 12, 14, rgba("#f8dc8c"))


def icon_ui_anvil(im):
    rect(im, 4, 7, 19, 11, rgba("#5a534c"))
    rect(im, 6, 7, 18, 9, rgba("#8f867c"))
    poly(im, [(2, 8), (5, 7), (5, 11)], rgba("#736b62"))
    rect(im, 8, 11, 15, 16, rgba("#433d38"))
    rect(im, 5, 16, 18, 19, rgba("#5a534c"))
    line(im, 13, 3, 19, 7, rgba("#9a5b25"), 2)
    rect(im, 11, 2, 15, 5, rgba("#d9a441"))


def icon_ui_scroll(im):
    rect(im, 6, 5, 17, 18, rgba("#f1e0b8"))
    rect(im, 5, 4, 18, 7, rgba("#d8ba82"))
    rect(im, 5, 17, 18, 20, rgba("#d8ba82"))
    line(im, 8, 10, 15, 10, rgba("#6b4a2b"))
    line(im, 8, 13, 14, 13, rgba("#6b4a2b"))
    ellipse(im, 13, 13, 18, 18, rgba("#9b2226"))
    px(im, 15, 15, rgba("#f1cf7a"))


def icon_ui_shop(im):
    rect(im, 4, 5, 19, 9, rgba("#9b2226"))
    for sx in (6, 10, 14, 18):
        rect(im, sx, 5, sx + 1, 9, rgba("#f3e4c2"))
    rect(im, 5, 9, 18, 19, rgba("#6a3f22"))
    rect(im, 7, 11, 16, 17, rgba("#2c190e"))
    ellipse(im, 9, 12, 14, 17, rgba("#d9a441"))
    px(im, 11, 14, rgba("#fef0b2"))


def icon_ui_portal(im):
    ellipse(im, 3, 3, 20, 20, rgba("#b5812b"))
    ellipse(im, 5, 5, 18, 18, rgba("#253759"))
    ellipse(im, 7, 7, 16, 16, rgba("#3b73b5"))
    poly(im, [(11, 5), (13, 11), (11, 18), (10, 11)], rgba("#f3d179"))
    poly(im, [(5, 11), (11, 10), (18, 11), (11, 13)], rgba("#f3d179"))
    rect(im, 11, 11, 12, 12, rgba("#fff5d1"))


def icon_ui_paw(im):
    ellipse(im, 7, 11, 16, 19, rgba("#d99a38"))
    ellipse(im, 9, 13, 14, 17, rgba("#f6cf77"))
    for tx, ty in ((6, 7), (10, 5), (14, 5), (17, 7)):
        ellipse(im, tx - 1, ty - 1, tx + 2, ty + 2, rgba("#d99a38"))
        px(im, tx, ty, rgba("#f6cf77"))


def icon_ui_trophy(im):
    rect(im, 7, 4, 16, 12, rgba("#c89131"))
    rect(im, 9, 5, 14, 10, rgba("#f1cf7a"))
    rect(im, 4, 6, 7, 10, rgba("#a67321"))
    rect(im, 16, 6, 19, 10, rgba("#a67321"))
    rect(im, 10, 12, 13, 16, rgba("#a67321"))
    rect(im, 7, 16, 16, 19, rgba("#7a4d17"))
    rect(im, 8, 17, 15, 18, rgba("#d9a441"))


def icon_ui_gear(im):
    ellipse(im, 6, 6, 17, 17, rgba("#b8842d"))
    for gx, gy in ((11, 3), (11, 18), (3, 11), (18, 11), (5, 5), (16, 5), (5, 16), (16, 16)):
        rect(im, gx, gy, gx + 2, gy + 2, rgba("#d9a441"))
    ellipse(im, 9, 9, 14, 14, rgba("#332014"))
    px(im, 11, 11, rgba("#f3d179"))


def icon_ui_save(im):
    rect(im, 5, 4, 17, 19, rgba("#5a321b"))
    rect(im, 7, 5, 16, 18, rgba("#844c28"))
    rect(im, 9, 7, 14, 11, rgba("#f1e0b8"))
    rect(im, 5, 4, 7, 19, rgba("#c89131"))
    line(im, 13, 17, 20, 6, rgba("#f5e8cb"), 2)
    px(im, 13, 17, rgba("#c89131"))


def icon_ui_music(im):
    rect(im, 9, 5, 18, 8, rgba("#d9a441"))
    rect(im, 9, 5, 11, 16, rgba("#c89131"))
    rect(im, 16, 5, 18, 15, rgba("#c89131"))
    ellipse(im, 5, 14, 11, 19, rgba("#f1cf7a"))
    ellipse(im, 12, 13, 18, 18, rgba("#f1cf7a"))


def icon_ui_mute(im):
    icon_ui_music(im)
    line(im, 4, 4, 19, 19, rgba("#b52328"), 2)


def icon_ui_sword(im):
    line(im, 5, 18, 18, 5, rgba("#cbd5e1"), 2)
    line(im, 18, 18, 5, 5, rgba("#e2e8f0"), 2)
    line(im, 5, 15, 8, 18, rgba("#d9a441"), 2)
    line(im, 18, 15, 15, 18, rgba("#d9a441"), 2)
    px(im, 11, 11, rgba("#f8dc8c"))


def icon_ui_dash(im):
    poly(im, [(8, 6), (14, 6), (14, 14), (20, 15), (20, 19), (7, 19)], rgba("#7c4724"))
    rect(im, 8, 16, 19, 18, rgba("#d9a441"))
    poly(im, [(3, 7), (9, 9), (7, 13), (3, 11)], rgba("#f3e6c8"))
    line(im, 4, 9, 8, 10, rgba("#c89131"))


def icon_ui_door(im):
    ellipse(im, 5, 4, 18, 12, rgba("#7a4a27"))
    rect(im, 5, 8, 18, 20, rgba("#7a4a27"))
    rect(im, 7, 8, 16, 19, rgba("#4d2c16"))
    line(im, 11, 8, 11, 19, rgba("#2c180c"))
    rect(im, 13, 13, 15, 15, rgba("#f1cf7a"))


def icon_ui_lock(im):
    rect(im, 8, 4, 15, 10, rgba("#b8842d"))
    rect(im, 10, 6, 13, 10, rgba("#000000", 0))
    rect(im, 6, 10, 17, 19, rgba("#c89131"))
    rect(im, 7, 11, 16, 18, rgba("#e6bb60"))
    rect(im, 11, 13, 12, 16, rgba("#3a2212"))


def icon_ui_unlock(im):
    rect(im, 10, 3, 17, 9, rgba("#b8842d"))
    rect(im, 12, 5, 15, 9, rgba("#000000", 0))
    rect(im, 6, 10, 17, 19, rgba("#c89131"))
    rect(im, 7, 11, 16, 18, rgba("#e6bb60"))
    rect(im, 11, 13, 12, 16, rgba("#3a2212"))


def icon_ui_star(im):
    poly(im, [(11, 2), (14, 9), (21, 11), (14, 14), (11, 21), (9, 14), (2, 11), (9, 9)], rgba("#c89131"))
    poly(im, [(11, 5), (13, 10), (18, 11), (13, 13), (11, 18), (10, 13), (5, 11), (10, 10)], rgba("#f6dc8d"))


def icon_ui_crown(im):
    poly(im, [(4, 16), (4, 8), (8, 11), (11, 5), (15, 11), (19, 8), (19, 16)], rgba("#d9a441"))
    rect(im, 4, 15, 19, 18, rgba("#9b2226"))
    px(im, 11, 9, rgba("#f8dc8c"))
    px(im, 7, 16, rgba("#f1cf7a"))
    px(im, 11, 16, rgba("#f1cf7a"))
    px(im, 15, 16, rgba("#f1cf7a"))


def icon_ui_tower(im):
    rect(im, 7, 5, 16, 20, rgba("#5a534c"))
    rect(im, 9, 7, 14, 19, rgba("#8c8379"))
    poly(im, [(6, 5), (11, 2), (17, 5)], rgba("#c89131"))
    for wy in (9, 13, 17):
        rect(im, 10, wy, 13, wy + 1, rgba("#f1cf7a"))


def icon_ui_fullscreen(im):
    c = rgba("#e6bb60")
    rect(im, 4, 4, 9, 6, c); rect(im, 4, 4, 6, 9, c)
    rect(im, 14, 4, 19, 6, c); rect(im, 17, 4, 19, 9, c)
    rect(im, 4, 17, 9, 19, c); rect(im, 4, 14, 6, 19, c)
    rect(im, 14, 17, 19, 19, c); rect(im, 17, 14, 19, 19, c)


def icon_ui_check(im):
    line(im, 5, 12, 10, 17, rgba("#257a49"), 3)
    line(im, 10, 17, 19, 6, rgba("#36a664"), 3)


def icon_ui_warn(im):
    poly(im, [(11, 3), (20, 19), (3, 19)], rgba("#c89131"))
    poly(im, [(11, 6), (17, 17), (6, 17)], rgba("#9b2226"))
    rect(im, 11, 9, 12, 13, rgba("#f8dc8c"))
    rect(im, 11, 15, 12, 16, rgba("#f8dc8c"))


def icon_ui_wax_seal(im):
    ellipse(im, 3, 3, 20, 20, rgba("#7a1519"))
    ellipse(im, 5, 5, 18, 18, rgba("#a82328"))
    ellipse(im, 7, 7, 16, 16, rgba("#8c1b20"))
    poly(im, [(11, 7), (13, 10), (16, 11), (13, 13), (11, 16), (10, 13), (7, 11), (10, 10)], rgba("#f3d179"))


def make_icon_ui_crest() -> Image.Image:
    im = new_img(32, 32)
    poly(im, [(5, 4), (26, 4), (26, 18), (15, 28), (5, 18)], rgba("#b5812b"))
    poly(im, [(7, 6), (24, 6), (24, 17), (15, 25), (7, 17)], rgba("#e8be63"))
    poly(im, [(8, 7), (23, 7), (23, 16), (15, 23), (8, 16)], rgba("#6e1920"))
    rect(im, 8, 7, 15, 15, rgba("#1e2d52"))
    rect(im, 16, 16, 22, 20, rgba("#1e2d52"))
    rect(im, 10, 12, 15, 18, rgba("#f5e8cb"))
    rect(im, 16, 12, 21, 18, rgba("#ebd6ad"))
    line(im, 15, 12, 15, 18, rgba("#80571d"))
    poly(im, [(15, 7), (17, 10), (20, 11), (17, 12), (15, 15), (14, 12), (11, 11), (14, 10)], rgba("#f8dc8c"))
    for rx in (8, 15, 23):
        rect(im, rx, 3, rx + 1, 5, rgba("#f8dc8c"))
    return outline_img(im)


# ==============================================================================
# MULTI-ATLAS PACKER + EXTERNAL PNG DROP-IN SUPPORT (art_src/<atlas_name>/)
# ==============================================================================
ART_SRC_DIR = os.path.join(ROOT, "art_src")


def load_external_overrides(atlas_name: str, sprites: dict):
    """
    Merges optional external PNG sprites from art_src/<atlas_name>/:
    - Single frame: <name>.png -> registers/overrides `sprites[name]`
    - Horizontal strip: <prefix>_strip<N>.png -> slices into N equal frames `<prefix>_0 .. <prefix>_(N-1)`
    """
    folder = os.path.join(ART_SRC_DIR, atlas_name)
    if not os.path.isdir(folder):
        return 0
    loaded = 0
    for fname in sorted(os.listdir(folder)):
        if not fname.lower().endswith(".png"):
            continue
        full = os.path.join(folder, fname)
        stem = os.path.splitext(fname)[0]
        img = Image.open(full).convert("RGBA")
        # Detect _strip<N> horizontal animation strips (e.g. student_walk_strip4.png)
        if "_strip" in stem:
            prefix, tail = stem.rsplit("_strip", 1)
            if tail.isdigit() and int(tail) > 0:
                n = int(tail)
                fw = img.width // n
                for i in range(n):
                    sprites[f"{prefix}_{i}"] = img.crop((i * fw, 0, (i + 1) * fw, img.height))
                loaded += n
                continue
        sprites[stem] = img
        loaded += 1
    return loaded


def pack_atlas(atlas_name: str, sprites: dict, atlas_w: int):
    ext_count = load_external_overrides(atlas_name, sprites)

    pad = 2
    items = sorted(sprites.items(), key=lambda kv: (-kv[1].height, kv[0]))
    x, y, row_h = pad, pad, 0
    frames = {}
    for name, img in items:
        w, h = img.size
        if x + w + pad > atlas_w:
            x = pad
            y += row_h + pad
            row_h = 0
        frames[name] = {"x": x, "y": y, "w": w, "h": h}
        x += w + pad
        row_h = max(row_h, h)
    atlas_h = ((y + row_h + pad + 15) // 16) * 16

    atlas = new_img(atlas_w, atlas_h)
    for name, img in sprites.items():
        f = frames[name]
        atlas.paste(img, (f["x"], f["y"]))

    png_path = os.path.join(OUT_DIR, f"{atlas_name}_atlas.png")
    json_path = os.path.join(OUT_DIR, f"{atlas_name}_atlas.json")
    atlas.save(png_path)
    with open(json_path, "w", encoding="utf-8") as fp:
        json.dump({"atlas": atlas_name, "width": atlas_w, "height": atlas_h, "frames": frames}, fp, indent=2)

    print(
        f"[{atlas_name}] Packed {len(sprites)} sprites ({ext_count} external overrides) -> "
        f"{png_path} ({atlas_w}x{atlas_h}, {os.path.getsize(png_path)} bytes)"
    )


def build_atlas():
    ui_sprites = {
        "icon_wpn_pen": make_icon_box(icon_wpn_pen),
        "icon_wpn_cube": make_icon_box(icon_wpn_cube),
        "icon_wpn_cannon": make_icon_box(icon_wpn_cannon),
        "icon_wpn_staff": make_icon_box(icon_wpn_staff),
        "icon_head": make_icon_box(icon_head),
        "icon_body": make_icon_box(icon_body),
        "icon_hands": make_icon_box(icon_hands),
        "icon_feet": make_icon_box(icon_feet),
        "icon_accessory": make_icon_box(icon_accessory),
        "icon_potion": make_icon_box(icon_potion),
        "icon_credits": make_icon_box(icon_credits),
        "icon_enhance_stone": make_icon_box(icon_enhance_stone),
        "icon_mat_paper": make_icon_box(make_mat_icon("#d97706", "#fef3c7")),
        "icon_mat_crystal": make_icon_box(make_mat_icon("#059669", "#a7f3d0")),
        "icon_mat_iron": make_icon_box(make_mat_icon("#b91c1c", "#fca5a5")),
        "icon_mat_stardust": make_icon_box(make_mat_icon("#6366f1", "#c7d2fe")),
        "icon_core_ch1": make_icon_box(make_core_icon("#2775b8", "#8ee4fa")),
        "icon_core_ch2": make_icon_box(make_core_icon("#1f7a4b", "#6ee7b7")),
        "icon_core_ch3": make_icon_box(make_core_icon("#9b2226", "#f6dc8d")),
        "icon_core_ch4": make_icon_box(make_core_icon("#5b2c86", "#f6dc8d")),
        "icon_gem_red": make_icon_box(make_gem_icon("#c9383c", "#fca5a5")),
        "icon_gem_yellow": make_icon_box(make_gem_icon("#d99a2b", "#fff0b5")),
        "icon_gem_green": make_icon_box(make_gem_icon("#238c54", "#86efac")),
        "icon_gem_purple": make_icon_box(make_gem_icon("#7b3ea8", "#d8b4fe")),
        "icon_rune": make_icon_box(icon_rune),
        "icon_ui_bag": make_icon_box(icon_ui_bag),
        "icon_ui_anvil": make_icon_box(icon_ui_anvil),
        "icon_ui_scroll": make_icon_box(icon_ui_scroll),
        "icon_ui_shop": make_icon_box(icon_ui_shop),
        "icon_ui_armory": make_icon_box(icon_ui_armory),
        "icon_ui_portal": make_icon_box(icon_ui_portal),
        "icon_ui_paw": make_icon_box(icon_ui_paw),
        "icon_ui_trophy": make_icon_box(icon_ui_trophy),
        "icon_ui_gear": make_icon_box(icon_ui_gear),
        "icon_ui_save": make_icon_box(icon_ui_save),
        "icon_ui_music": make_icon_box(icon_ui_music),
        "icon_ui_mute": make_icon_box(icon_ui_mute),
        "icon_ui_sword": make_icon_box(icon_ui_sword),
        "icon_ui_dash": make_icon_box(icon_ui_dash),
        "icon_ui_door": make_icon_box(icon_ui_door),
        "icon_ui_lock": make_icon_box(icon_ui_lock),
        "icon_ui_unlock": make_icon_box(icon_ui_unlock),
        "icon_ui_star": make_icon_box(icon_ui_star),
        "icon_ui_crown": make_icon_box(icon_ui_crown),
        "icon_ui_tower": make_icon_box(icon_ui_tower),
        "icon_ui_fullscreen": make_icon_box(icon_ui_fullscreen),
        "icon_ui_check": make_icon_box(icon_ui_check),
        "icon_ui_warn": make_icon_box(icon_ui_warn),
        "icon_ui_wax_seal": make_icon_box(icon_ui_wax_seal),
        "icon_ui_crest": make_icon_ui_crest(),
    }

    act1_sprites = {
        # Hero (48x48, 3 frames)
        "student_0": make_student(0),
        "student_1": make_student(1),
        "student_2": make_student(2),
        # NPCs (48x48, 3 frames)
        "npc_mentor_0": make_npc_mentor(0),
        "npc_mentor_1": make_npc_mentor(1),
        "npc_mentor_2": make_npc_mentor(2),
        "npc_blacksmith_0": make_npc_blacksmith(0),
        "npc_blacksmith_1": make_npc_blacksmith(1),
        "npc_blacksmith_2": make_npc_blacksmith(2),
        "npc_merchant_0": make_npc_merchant(0),
        "npc_merchant_1": make_npc_merchant(1),
        "npc_merchant_2": make_npc_merchant(2),
        "npc_armorer_0": make_npc_armorer(0),
        "npc_armorer_1": make_npc_armorer(1),
        "npc_armorer_2": make_npc_armorer(2),
        # Pets (32x32, 3 frames)
        "pet_cat_0": make_pet_cat(0),
        "pet_cat_1": make_pet_cat(1),
        "pet_cat_2": make_pet_cat(2),
        "pet_owl_0": make_pet_owl(0),
        "pet_owl_1": make_pet_owl(1),
        "pet_owl_2": make_pet_owl(2),
        "pet_plane_0": make_pet_plane(0),
        "pet_plane_1": make_pet_plane(1),
        "pet_plane_2": make_pet_plane(2),
        # Monsters (48x48, 3 frames)
        "origami_0": make_origami(0),
        "origami_1": make_origami(1),
        "origami_2": make_origami(2),
        "ink_slime_0": make_ink_slime(0),
        "ink_slime_1": make_ink_slime(1),
        "ink_slime_2": make_ink_slime(2),
        "type_golem_0": make_type_golem(0),
        "type_golem_1": make_type_golem(1),
        "type_golem_2": make_type_golem(2),
        "flask_imp_0": make_flask_imp(0),
        "flask_imp_1": make_flask_imp(1),
        "flask_imp_2": make_flask_imp(2),
        "coil_sentinel_0": make_coil_sentinel(0),
        "coil_sentinel_1": make_coil_sentinel(1),
        "coil_sentinel_2": make_coil_sentinel(2),
        "condenser_0": make_condenser(0),
        "condenser_1": make_condenser(1),
        "condenser_2": make_condenser(2),
        "ball_turret_0": make_ball_turret(0),
        "ball_turret_1": make_ball_turret(1),
        "ball_turret_2": make_ball_turret(2),
        "dumbbell_golem_0": make_dumbbell_golem(0),
        "dumbbell_golem_1": make_dumbbell_golem(1),
        "dumbbell_golem_2": make_dumbbell_golem(2),
        "hourglass_wraith_0": make_hourglass_wraith(0),
        "hourglass_wraith_1": make_hourglass_wraith(1),
        "hourglass_wraith_2": make_hourglass_wraith(2),
        # Bosses (96x96, 3 frames)
        "boss_grimoire_0": make_boss_grimoire(0),
        "boss_grimoire_1": make_boss_grimoire(1),
        "boss_grimoire_2": make_boss_grimoire(2),
        "boss_reactor_0": make_boss_reactor(0),
        "boss_reactor_1": make_boss_reactor(1),
        "boss_reactor_2": make_boss_reactor(2),
        "boss_coach_0": make_boss_coach(0),
        "boss_coach_1": make_boss_coach(1),
        "boss_coach_2": make_boss_coach(2),
        "boss_clock_0": make_boss_clock(0),
        "boss_clock_1": make_boss_clock(1),
        "boss_clock_2": make_boss_clock(2),
        # Weapons (44x24, 3 frames each!)
        "wpn_pen_blade_0": make_wpn_pen_blade(0),
        "wpn_pen_blade_1": make_wpn_pen_blade(1),
        "wpn_pen_blade_2": make_wpn_pen_blade(2),
        "wpn_cube_gun_0": make_wpn_cube_gun(0),
        "wpn_cube_gun_1": make_wpn_cube_gun(1),
        "wpn_cube_gun_2": make_wpn_cube_gun(2),
        "wpn_alch_cannon_0": make_wpn_alch_cannon(0),
        "wpn_alch_cannon_1": make_wpn_alch_cannon(1),
        "wpn_alch_cannon_2": make_wpn_alch_cannon(2),
        "wpn_star_staff_0": make_wpn_star_staff(0),
        "wpn_star_staff_1": make_wpn_star_staff(1),
        "wpn_star_staff_2": make_wpn_star_staff(2),
        # Interactive & Town Hall Props (48x48 / 64x64 / 24x40)
        "crate_0": make_crate(),
        "chest_0": make_chest(False),
        "chest_1": make_chest(True),
        "shrine_0": make_shrine(False),
        "shrine_1": make_shrine(True),
        "lamp_0": make_lamp(0),
        "lamp_1": make_lamp(1),
        "lamp_2": make_lamp(2),
        "portal_dungeon_0": make_portal_dungeon(0),
        "portal_dungeon_1": make_portal_dungeon(1),
        "portal_dungeon_2": make_portal_dungeon(2),
        "portal_blackhole_0": make_portal_blackhole(0),
        "portal_blackhole_1": make_portal_blackhole(1),
        "portal_blackhole_2": make_portal_blackhole(2),
        "portal_tower_0": make_portal_tower(),
        "prop_bookshelf_0": make_prop_bookshelf(),
        "prop_forge_hearth_0": make_prop_forge_hearth(0),
        "prop_forge_hearth_1": make_prop_forge_hearth(1),
        "prop_forge_hearth_2": make_prop_forge_hearth(2),
        "prop_stall_0": make_prop_stall(),
        "prop_weapon_rack_0": make_prop_weapon_rack(),
        "prop_banner_0": make_prop_banner(0),
        "prop_banner_1": make_prop_banner(1),
        "prop_banner_2": make_prop_banner(2),
    }

    pack_atlas("ui", ui_sprites, 512)
    pack_atlas("act1", act1_sprites, 1024)


if __name__ == "__main__":
    build_atlas()
