#!/usr/bin/env python3
"""
HD Pixel Art Sprite Atlas Compiler for 《星辉异象录》 (Starlight Anomaly Chronicles).
Generates 100% original Starlight Academy pixel sprites (32x32 characters/NPCs/monsters/props,
24x24 pets & RPG UI icons, 64x64 sculpted chapter bosses, 32x18 weapons) and packs them into
a single versioned Sprite Atlas (src/assets/academy_atlas.png + src/assets/academy_atlas.json)
so Vite content-hashes the image and GitHub Pages loads all art in ONE single HTTP request.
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
    if 0 <= x < img.width and 0 <= y < img.height:
        img.putpixel((x, y), col)


def rect(img: Image.Image, x0: int, y0: int, x1: int, y1: int, col):
    d = ImageDraw.Draw(img)
    d.rectangle([x0, y0, x1, y1], fill=col)


def ellipse(img: Image.Image, x0: int, y0: int, x1: int, y1: int, col):
    d = ImageDraw.Draw(img)
    d.ellipse([x0, y0, x1, y1], fill=col)


def line(img: Image.Image, x0: int, y0: int, x1: int, y1: int, col, w: int = 1):
    d = ImageDraw.Draw(img)
    d.line([x0, y0, x1, y1], fill=col, width=w)


def poly(img: Image.Image, pts, col):
    d = ImageDraw.Draw(img)
    d.polygon(pts, fill=col)


def outline_img(img: Image.Image, col=(18, 20, 34, 255)) -> Image.Image:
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


# ==============================================================================
# 1. PROTAGONIST: Starlight Academy Trainee (Indigo Cloak, Gold Clasp, Cyan Scarf)
# ==============================================================================
def make_student(frame: int) -> Image.Image:
    im = new_img(32, 32)
    bob = 1 if frame == 1 else 0
    # Shadow feet / academy boots
    lx = 11 if frame == 0 else 10
    rx = 18 if frame == 0 else 19
    rect(im, lx, 26, lx + 3, 29, rgba("#252338"))
    rect(im, rx, 26, rx + 3, 29, rgba("#252338"))
    rect(im, lx, 26, lx + 2, 27, rgba("#3e3a5c"))
    rect(im, rx, 26, rx + 2, 27, rgba("#3e3a5c"))

    # Flowing Starlight Academy Cloak (slender adventurer silhouette)
    poly(im, [(10, 15 + bob), (21, 15 + bob), (24, 26 + bob), (7, 26 + bob)], rgba("#27356e"))
    poly(im, [(11, 15 + bob), (20, 15 + bob), (21, 25 + bob), (10, 25 + bob)], rgba("#374d9c"))
    # Inner tunic + gold trim
    rect(im, 13, 16 + bob, 18, 25 + bob, rgba("#eef2ff"))
    rect(im, 15, 16 + bob, 16, 25 + bob, rgba("#d0d9f5"))
    rect(im, 10, 24 + bob, 21, 25 + bob, rgba("#eab308"))
    rect(im, 12, 21 + bob, 19, 22 + bob, rgba("#473026"))  # belt
    rect(im, 15, 21 + bob, 16, 22 + bob, rgba("#facc15"))  # belt buckle

    # Flowing cyan scarf fluttering left
    rect(im, 10, 14 + bob, 21, 16 + bob, rgba("#22d3ee"))
    rect(im, 11, 14 + bob, 20, 15 + bob, rgba("#67e8f9"))
    tail_y = 16 + bob + (1 if frame == 1 else 0)
    poly(im, [(10, 15 + bob), (6, tail_y + 2), (5, tail_y + 5), (9, tail_y + 4), (11, 17 + bob)], rgba("#06b6d4"))
    line(im, 9, 15 + bob, 6, tail_y + 3, rgba("#a5f3fc"))
    # Golden star clasp
    rect(im, 15, 15 + bob, 16, 16 + bob, rgba("#fde047"))

    # Head + warm skin + expressive eyes
    ellipse(im, 10, 5 + bob, 21, 14 + bob, rgba("#fed7aa"))
    rect(im, 11, 11 + bob, 20, 13 + bob, rgba("#fdba74"))
    # Eyes (facing slightly forward/right)
    rect(im, 13, 9 + bob, 14, 11 + bob, rgba("#1e293b"))
    rect(im, 18, 9 + bob, 19, 11 + bob, rgba("#1e293b"))
    px(im, 13, 9 + bob, rgba("#38bdf8"))
    px(im, 18, 9 + bob, rgba("#38bdf8"))

    # Stylish Academy Hood & Hair bangs (NOT a knight helmet!)
    poly(im, [(8, 9 + bob), (11, 3 + bob), (20, 3 + bob), (23, 9 + bob), (21, 12 + bob), (20, 7 + bob), (11, 7 + bob), (10, 12 + bob)], rgba("#1e2b5c"))
    poly(im, [(10, 4 + bob), (20, 4 + bob), (21, 7 + bob), (10, 7 + bob)], rgba("#3b52a8"))
    # Hair fringe
    rect(im, 11, 6 + bob, 20, 8 + bob, rgba("#475569"))
    rect(im, 12, 6 + bob, 18, 7 + bob, rgba("#94a3b8"))
    # Gold hood crest star
    rect(im, 15, 3 + bob, 16, 5 + bob, rgba("#facc15"))
    px(im, 15, 2 + bob, rgba("#fef08a"))
    return outline_img(im)


# ==============================================================================
# 2. TOWN NPCs (Mentor, Alchemy Blacksmith, Supply Merchant)
# ==============================================================================
def make_npc_mentor(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    # Starry sage robe
    poly(im, [(9, 14 + b), (22, 14 + b), (25, 29), (6, 29)], rgba("#312e81"))
    poly(im, [(11, 14 + b), (20, 14 + b), (22, 28), (9, 28)], rgba("#4338ca"))
    rect(im, 14, 15 + b, 17, 28, rgba("#f59e0b"))
    rect(im, 15, 16 + b, 16, 28, rgba("#fde68a"))
    # Face & silver beard
    ellipse(im, 11, 6 + b, 20, 14 + b, rgba("#fed7aa"))
    poly(im, [(11, 12 + b), (20, 12 + b), (18, 19 + b), (13, 19 + b)], rgba("#e2e8f0"))
    rect(im, 13, 13 + b, 18, 17 + b, rgba("#f8fafc"))
    px(im, 13, 9 + b, rgba("#0f172a"))
    px(im, 18, 9 + b, rgba("#0f172a"))
    # Pointed scholar hat with star
    poly(im, [(7, 7 + b), (24, 7 + b), (21, 5 + b), (16, 1 + b), (10, 5 + b)], rgba("#1e1b4b"))
    rect(im, 8, 6 + b, 23, 7 + b, rgba("#eab308"))
    px(im, 16, 3 + b, rgba("#38bdf8"))
    # Astrolabe staff on right
    line(im, 25, 8 + b, 25, 29, rgba("#92400e"), 2)
    ellipse(im, 22, 4 + b, 28, 10 + b, rgba("#facc15"))
    ellipse(im, 24, 6 + b, 26, 8 + b, rgba("#38bdf8" if frame == 0 else "#fef08a"))
    return outline_img(im)


def make_npc_blacksmith(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    # Boots & stocky torso
    rect(im, 10, 25, 14, 29, rgba("#292524"))
    rect(im, 17, 25, 21, 29, rgba("#292524"))
    rect(im, 8, 14 + b, 23, 26, rgba("#78350f"))  # leather apron
    rect(im, 10, 15 + b, 21, 25, rgba("#92400e"))
    rect(im, 11, 14 + b, 20, 17 + b, rgba("#dc2626"))  # forge shirt
    # Head & brass goggles
    ellipse(im, 10, 5 + b, 21, 14 + b, rgba("#fdba74"))
    rect(im, 10, 4 + b, 21, 7 + b, rgba("#451a03"))
    rect(im, 11, 5 + b, 15, 8 + b, rgba("#f59e0b"))
    rect(im, 16, 5 + b, 20, 8 + b, rgba("#f59e0b"))
    rect(im, 12, 6 + b, 14, 7 + b, rgba("#38bdf8"))
    rect(im, 17, 6 + b, 19, 7 + b, rgba("#38bdf8"))
    px(im, 13, 10 + b, rgba("#1c1917"))
    px(im, 18, 10 + b, rgba("#1c1917"))
    # Glowing alchemy hammer
    line(im, 24, 10 + b, 24, 24 + b, rgba("#78350f"), 2)
    rect(im, 21, 7 + b, 28, 12 + b, rgba("#64748b"))
    rect(im, 22, 8 + b, 27, 10 + b, rgba("#fb923c" if frame == 1 else "#f97316"))
    return outline_img(im)


def make_npc_merchant(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    rect(im, 11, 25, 14, 29, rgba("#451a03"))
    rect(im, 17, 25, 20, 29, rgba("#451a03"))
    # Emerald & cream merchant tunic
    poly(im, [(9, 14 + b), (22, 14 + b), (24, 26), (7, 26)], rgba("#065f46"))
    rect(im, 12, 15 + b, 19, 25, rgba("#10b981"))
    rect(im, 14, 15 + b, 17, 24, rgba("#fef3c7"))
    # Golden satchel
    rect(im, 20, 18 + b, 25, 24 + b, rgba("#d97706"))
    rect(im, 21, 19 + b, 24, 21 + b, rgba("#facc15"))
    # Head & beret
    ellipse(im, 11, 6 + b, 20, 14 + b, rgba("#fed7aa"))
    px(im, 13, 10 + b, rgba("#1e293b"))
    px(im, 18, 10 + b, rgba("#1e293b"))
    ellipse(im, 9, 3 + b, 22, 8 + b, rgba("#b91c1c"))
    rect(im, 11, 4 + b, 20, 6 + b, rgba("#ef4444"))
    px(im, 15, 3 + b, rgba("#fde047"))
    return outline_img(im)


# ==============================================================================
# 3. PET COMPANIONS (24x24)
# ==============================================================================
def make_pet_cat(frame: int) -> Image.Image:
    im = new_img(24, 24)
    b = 1 if frame == 1 else 0
    # Cute chubby orange tabby cat
    ellipse(im, 5, 10 + b, 18, 19 + b, rgba("#f97316"))
    ellipse(im, 7, 13 + b, 16, 19 + b, rgba("#ffedd5"))  # cream belly
    # Tabby stripes
    rect(im, 9, 10 + b, 10, 12 + b, rgba("#c2410c"))
    rect(im, 13, 10 + b, 14, 12 + b, rgba("#c2410c"))
    # Curled tail
    ty = 11 + b - (2 if frame == 1 else 0)
    line(im, 5, 15 + b, 2, ty, rgba("#ea580c"), 2)
    px(im, 2, ty, rgba("#ffedd5"))
    # Head & triangular ears
    ellipse(im, 10, 4 + b, 20, 13 + b, rgba("#fb923c"))
    poly(im, [(11, 5 + b), (12, 1 + b), (14, 5 + b)], rgba("#ea580c"))
    poly(im, [(17, 5 + b), (19, 1 + b), (20, 5 + b)], rgba("#ea580c"))
    px(im, 14, 8 + b, rgba("#0f172a"))
    px(im, 18, 8 + b, rgba("#0f172a"))
    px(im, 16, 9 + b, rgba("#fb7185"))  # pink nose
    # Tiny blue academy ribbon
    rect(im, 12, 12 + b, 17, 13 + b, rgba("#38bdf8"))
    px(im, 15, 13 + b, rgba("#fde047"))
    # Little paws
    rect(im, 7 + frame, 18, 9 + frame, 21, rgba("#ffedd5"))
    rect(im, 14 - frame, 18, 16 - frame, 21, rgba("#ffedd5"))
    return outline_img(im)


def make_pet_owl(frame: int) -> Image.Image:
    im = new_img(24, 24)
    b = -1 if frame == 1 else 0
    # Wings
    wy = 9 + b + (3 if frame == 1 else 0)
    poly(im, [(2, wy), (7, 9 + b), (7, 15 + b)], rgba("#cbd5e1"))
    poly(im, [(21, wy), (16, 9 + b), (16, 15 + b)], rgba("#cbd5e1"))
    # Plump white owl body
    ellipse(im, 6, 5 + b, 17, 18 + b, rgba("#f8fafc"))
    ellipse(im, 8, 11 + b, 15, 17 + b, rgba("#e2e8f0"))
    # Golden spectacles & eyes
    rect(im, 8, 8 + b, 11, 11 + b, rgba("#facc15"))
    rect(im, 12, 8 + b, 15, 11 + b, rgba("#facc15"))
    px(im, 9, 9 + b, rgba("#0f172a"))
    px(im, 14, 9 + b, rgba("#0f172a"))
    px(im, 11, 11 + b, rgba("#f59e0b"))  # beak
    # Mini graduation cap
    rect(im, 7, 3 + b, 16, 5 + b, rgba("#1e293b"))
    px(im, 16, 5 + b, rgba("#facc15"))
    return outline_img(im)


def make_pet_plane(frame: int) -> Image.Image:
    im = new_img(24, 24)
    b = 1 if frame == 1 else 0
    poly(im, [(3, 12 + b), (20, 6 + b), (15, 18 + b)], rgba("#fef3c7"))
    poly(im, [(3, 12 + b), (20, 6 + b), (11, 13 + b)], rgba("#fde68a"))
    line(im, 6, 12 + b, 18, 7 + b, rgba("#38bdf8"), 1)
    # Glowing arcane trail
    if frame == 0:
        rect(im, 2, 14 + b, 4, 15 + b, rgba("#38bdf8"))
    else:
        rect(im, 1, 13 + b, 3, 16 + b, rgba("#67e8f9"))
    return outline_img(im)


# ==============================================================================
# 4. ACADEMY MONSTERS (32x32, 2 frames each — 100% original!)
# ==============================================================================
def make_origami(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = -2 if frame == 1 else 1
    # Sharp origami crane/shuriken wings
    poly(im, [(3, 14 + b), (15, 9 + b), (13, 18 + b)], rgba("#fef3c7"))
    poly(im, [(28, 14 + b), (16, 9 + b), (18, 18 + b)], rgba("#fde68a"))
    # Central folded body
    poly(im, [(15, 5 + b), (21, 15 + b), (15, 25 + b), (10, 15 + b)], rgba("#fffbeb"))
    poly(im, [(15, 5 + b), (21, 15 + b), (15, 16 + b)], rgba("#e2e8f0"))
    # Glowing cyan rune eye & paper sigils
    rect(im, 14, 12 + b, 17, 15 + b, rgba("#0ea5e9"))
    px(im, 15, 13 + b, rgba("#e0f2fe"))
    px(im, 8, 13 + b, rgba("#f43f5e"))
    px(im, 23, 13 + b, rgba("#f43f5e"))
    return outline_img(im)


def make_ink_slime(frame: int) -> Image.Image:
    im = new_img(32, 32)
    sq = 2 if frame == 1 else 0
    ellipse(im, 5 - sq, 12 + sq, 26 + sq, 28, rgba("#1e1b4b"))
    ellipse(im, 7 - sq, 14 + sq, 24 + sq, 26, rgba("#312e81"))
    ellipse(im, 10, 15 + sq, 18, 20 + sq, rgba("#4f46e5"))
    # Glossy ink highlights & floating golden glyphs
    rect(im, 10, 16 + sq, 12, 17 + sq, rgba("#a5b4fc"))
    rect(im, 11, 20 + sq, 13, 22 + sq, rgba("#facc15"))  # eye L
    rect(im, 18, 20 + sq, 20, 22 + sq, rgba("#facc15"))  # eye R
    px(im, 12, 20 + sq, rgba("#fef9c3"))
    px(im, 19, 20 + sq, rgba("#fef9c3"))
    # Floating ink droplets
    px(im, 8, 8 - frame, rgba("#38bdf8"))
    px(im, 23, 10 + frame, rgba("#facc15"))
    return outline_img(im)


def make_type_golem(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    # Brass mechanical legs
    rect(im, 9, 24, 13, 29, rgba("#78350f"))
    rect(im, 18, 24, 22, 29, rgba("#78350f"))
    # Wooden & brass printing press body
    rect(im, 6, 9 + b, 25, 25 + b, rgba("#92400e"))
    rect(im, 8, 11 + b, 23, 23 + b, rgba("#b45309"))
    # Metal frame
    rect(im, 6, 9 + b, 25, 11 + b, rgba("#f59e0b"))
    rect(im, 6, 23 + b, 25, 25 + b, rgba("#f59e0b"))
    # Glowing cyan letter block screen
    rect(im, 10, 13 + b, 21, 20 + b, rgba("#0f172a"))
    # Pixel glyph 'A' / '#' glowing
    rect(im, 12, 15 + b, 14, 18 + b, rgba("#38bdf8"))
    rect(im, 17, 15 + b, 19, 18 + b, rgba("#38bdf8"))
    if frame == 1:
        rect(im, 14, 16 + b, 17, 17 + b, rgba("#fde047"))
    # Top paper roll
    rect(im, 10, 5 + b, 21, 9 + b, rgba("#fef3c7"))
    return outline_img(im)


def make_flask_imp(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    # Glass Erlenmeyer flask body
    poly(im, [(13, 5 + b), (18, 5 + b), (19, 12 + b), (25, 24 + b), (23, 27 + b), (8, 27 + b), (6, 24 + b), (12, 12 + b)], rgba("#bae6fd"))
    # Bubbling emerald alchemy liquid inside
    poly(im, [(10, 17 + b), (21, 17 + b), (24, 24 + b), (22, 26 + b), (9, 26 + b), (7, 24 + b)], rgba("#10b981"))
    rect(im, 10, 18 + b, 21, 22 + b, rgba("#34d399"))
    # Glowing angry eyes inside liquid
    rect(im, 12, 20 + b, 14, 22 + b, rgba("#fef08a"))
    rect(im, 17, 20 + b, 19, 22 + b, rgba("#fef08a"))
    # Cork & rising bubbles
    rect(im, 12, 3 + b, 19, 6 + b, rgba("#b45309"))
    ellipse(im, 14 + frame, 13 + b, 16 + frame, 15 + b, rgba("#a7f3d0"))
    px(im, 16 - frame, 10 + b, rgba("#6ee7b7"))
    return outline_img(im)


def make_coil_sentinel(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    # Base pedestal
    rect(im, 9, 23, 22, 28, rgba("#334155"))
    rect(im, 11, 21, 20, 24, rgba("#475569"))
    # Copper coil rings
    rect(im, 13, 10 + b, 18, 21, rgba("#9a3412"))
    for ry in (12, 15, 18):
        rect(im, 10, ry + b, 21, ry + 1 + b, rgba("#f59e0b"))
    # Top plasma orb
    ellipse(im, 11, 4 + b, 20, 12 + b, rgba("#7c3aed"))
    ellipse(im, 13, 6 + b, 18, 10 + b, rgba("#c4b5fd" if frame == 0 else "#38bdf8"))
    # Electric arcs
    if frame == 0:
        line(im, 6, 7, 11, 8, rgba("#38bdf8"))
        line(im, 20, 8, 26, 6, rgba("#c084fc"))
    else:
        line(im, 5, 11, 11, 9, rgba("#c084fc"))
        line(im, 20, 9, 26, 12, rgba("#38bdf8"))
    return outline_img(im)


def make_condenser(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    # Heavy iron tank
    rect(im, 7, 8 + b, 24, 26, rgba("#334155"))
    rect(im, 9, 10 + b, 22, 24, rgba("#475569"))
    # Glowing green gauge window
    ellipse(im, 11, 12 + b, 20, 21 + b, rgba("#064e3b"))
    ellipse(im, 13, 14 + b, 18, 19 + b, rgba("#22c55e" if frame == 0 else "#4ade80"))
    # Side pipes
    rect(im, 4, 13 + b, 7, 20 + b, rgba("#64748b"))
    rect(im, 24, 13 + b, 27, 20 + b, rgba("#64748b"))
    # Toxic steam puffs
    ellipse(im, 12 + frame, 3, 16 + frame, 7, rgba("#86efac"))
    return outline_img(im)


def make_ball_turret(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    # Wheels
    ellipse(im, 7, 22, 13, 28, rgba("#1e293b"))
    ellipse(im, 18, 22, 24, 28, rgba("#1e293b"))
    # Crimson & brass pitching hopper
    rect(im, 8, 11 + b, 23, 23 + b, rgba("#b91c1c"))
    rect(im, 10, 12 + b, 21, 21 + b, rgba("#ef4444"))
    # Launcher barrel pointing forward
    rect(im, 19, 14 + b, 28, 19 + b, rgba("#475569"))
    rect(im, 26, 14 + b, 28, 19 + b, rgba("#facc15"))
    # Top ball basket
    ellipse(im, 11, 6 + b, 20, 12 + b, rgba("#facc15"))
    ellipse(im, 13, 8 + b, 16, 11 + b, rgba("#fef08a"))
    # Glowing target eye
    rect(im, 12, 15 + b, 15, 18 + b, rgba("#38bdf8" if frame == 0 else "#f43f5e"))
    return outline_img(im)


def make_dumbbell_golem(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = 1 if frame == 1 else 0
    # Hulking torso
    rect(im, 8, 8 + b, 23, 23 + b, rgba("#334155"))
    rect(im, 10, 10 + b, 21, 21 + b, rgba("#475569"))
    # Glowing arcane chest emblem
    poly(im, [(15, 12 + b), (19, 16 + b), (15, 20 + b), (12, 16 + b)], rgba("#f97316"))
    # Visor eyes
    rect(im, 11, 10 + b, 20, 12 + b, rgba("#fbbf24"))
    # Heavy weighted barbell arms
    rect(im, 2, 11 + b, 8, 21 + b, rgba("#1e293b"))
    rect(im, 23, 11 + b, 29, 21 + b, rgba("#1e293b"))
    rect(im, 4, 13 + b, 6, 19 + b, rgba("#f59e0b"))
    rect(im, 25, 13 + b, 27, 19 + b, rgba("#f59e0b"))
    # Legs
    rect(im, 9, 23, 14, 29, rgba("#1e293b"))
    rect(im, 17, 23, 22, 29, rgba("#1e293b"))
    return outline_img(im)


def make_hourglass_wraith(frame: int) -> Image.Image:
    im = new_img(32, 32)
    b = -1 if frame == 1 else 1
    # Golden hourglass frame
    rect(im, 8, 5 + b, 23, 8 + b, rgba("#eab308"))
    rect(im, 8, 24 + b, 23, 27 + b, rgba("#eab308"))
    line(im, 9, 8 + b, 9, 24 + b, rgba("#ca8a04"), 2)
    line(im, 22, 8 + b, 22, 24 + b, rgba("#ca8a04"), 2)
    # Glass bulbs
    poly(im, [(10, 8 + b), (21, 8 + b), (16, 16 + b)], rgba("#38bdf8"))
    poly(im, [(16, 16 + b), (21, 24 + b), (10, 24 + b)], rgba("#818cf8"))
    # Falling golden sand & glowing eyes
    line(im, 16, 12 + b, 16, 22 + b, rgba("#fde047"))
    rect(im, 13, 10 + b, 14, 11 + b, rgba("#fef08a"))
    rect(im, 18, 10 + b, 19, 11 + b, rgba("#fef08a"))
    # Floating cloak wisps
    poly(im, [(5, 14 + b), (9, 10 + b), (8, 22 + b)], rgba("#6366f1"))
    poly(im, [(26, 14 + b), (22, 10 + b), (23, 22 + b)], rgba("#6366f1"))
    return outline_img(im)


# ==============================================================================
# 5. SCULPTED CHAPTER BOSSES (64x64, 2 frames each)
# ==============================================================================
def make_boss_grimoire(frame: int) -> Image.Image:
    """Ch.1 Boss: 未完结古籍魔导书 — Giant levitating chained arcane tome with blazing eye & fluttering pages."""
    im = new_img(64, 64)
    b = -2 if frame == 1 else 2
    # Fluttering outer wings of glowing pages
    wy = 16 + b + (3 if frame == 1 else -1)
    poly(im, [(4, wy), (22, 18 + b), (20, 44 + b), (7, 40 + b)], rgba("#fef3c7"))
    poly(im, [(59, wy), (41, 18 + b), (43, 44 + b), (56, 40 + b)], rgba("#fef3c7"))
    poly(im, [(8, wy + 5), (22, 22 + b), (20, 40 + b), (10, 36 + b)], rgba("#fde68a"))
    poly(im, [(55, wy + 5), (41, 22 + b), (43, 40 + b), (53, 36 + b)], rgba("#fde68a"))
    # Heavy ornate indigo-leather & gold covers
    rect(im, 16, 12 + b, 47, 50 + b, rgba("#1e1b4b"))
    rect(im, 18, 14 + b, 45, 48 + b, rgba("#312e81"))
    # Gold corner plates & spine
    for cx, cy in ((16, 12), (41, 12), (16, 44), (41, 44)):
        rect(im, cx, cy + b, cx + 6, cy + 6 + b, rgba("#eab308"))
        rect(im, cx + 1, cy + 1 + b, cx + 5, cy + 5 + b, rgba("#fde047"))
    rect(im, 20, 17 + b, 43, 45 + b, rgba("#fef9c3"))  # open inner pages
    line(im, 31, 17 + b, 31, 45 + b, rgba("#cbd5e1"), 2)
    # Blazing arcane eye in center
    ellipse(im, 22, 22 + b, 41, 39 + b, rgba("#0284c7"))
    ellipse(im, 25, 25 + b, 38, 36 + b, rgba("#38bdf8"))
    ellipse(im, 29, 27 + b, 34, 34 + b, rgba("#0f172a"))
    rect(im, 30, 28 + b, 32, 30 + b, rgba("#fef08a"))
    # Crimson bookmark ribbons floating below
    poly(im, [(26, 49 + b), (30, 49 + b), (28 - frame * 2, 60), (24 - frame * 2, 58)], rgba("#e11d48"))
    poly(im, [(35, 49 + b), (39, 49 + b), (41 + frame * 2, 59), (37 + frame * 2, 57)], rgba("#f43f5e"))
    # Orbiting runes
    rect(im, 10, 10 + frame * 2, 13, 13 + frame * 2, rgba("#38bdf8"))
    rect(im, 50, 12 - frame * 2, 53, 15 - frame * 2, rgba("#facc15"))
    return outline_img(im)


def make_boss_reactor(frame: int) -> Image.Image:
    """Ch.2 Boss: 过载反应釜巨像 — Massive brass & emerald plasma alchemical furnace colossus."""
    im = new_img(64, 64)
    b = 1 if frame == 1 else 0
    # Heavy legs
    rect(im, 16, 48, 26, 60, rgba("#334155"))
    rect(im, 37, 48, 47, 60, rgba("#334155"))
    rect(im, 18, 50, 24, 58, rgba("#f59e0b"))
    rect(im, 39, 50, 45, 58, rgba("#f59e0b"))
    # Twin chimney vents on shoulders
    rect(im, 14, 6 + b, 21, 18 + b, rgba("#475569"))
    rect(im, 42, 6 + b, 49, 18 + b, rgba("#475569"))
    ellipse(im, 13 + frame, 2, 22 + frame, 9, rgba("#4ade80"))
    ellipse(im, 41 - frame, 2, 50 - frame, 9, rgba("#4ade80"))
    # Massive riveted brass reactor drum
    ellipse(im, 12, 14 + b, 51, 51 + b, rgba("#78350f"))
    ellipse(im, 15, 17 + b, 48, 48 + b, rgba("#b45309"))
    rect(im, 13, 29 + b, 50, 34 + b, rgba("#f59e0b"))
    # Huge emerald plasma core window
    ellipse(im, 21, 21 + b, 42, 42 + b, rgba("#064e3b"))
    ellipse(im, 24, 24 + b, 39, 39 + b, rgba("#10b981"))
    ellipse(im, 27, 27 + b, 36, 36 + b, rgba("#6ee7b7" if frame == 0 else "#fef08a"))
    # Angry gauge eyes above core
    rect(im, 24, 17 + b, 29, 20 + b, rgba("#ef4444"))
    rect(im, 34, 17 + b, 39, 20 + b, rgba("#ef4444"))
    # Massive mechanical claw arms
    rect(im, 4, 22 + b, 13, 44 + b, rgba("#475569"))
    rect(im, 50, 22 + b, 59, 44 + b, rgba("#475569"))
    rect(im, 6, 38 + b, 12, 46 + b, rgba("#f59e0b"))
    rect(im, 51, 38 + b, 57, 46 + b, rgba("#f59e0b"))
    return outline_img(im)


def make_boss_coach(frame: int) -> Image.Image:
    """Ch.3 Boss: 铁血体测构装体 — Crimson-gold armored gymnasium colossus with giant gauntlets."""
    im = new_img(64, 64)
    b = 2 if frame == 1 else 0
    # Armored legs
    rect(im, 17, 46, 27, 60, rgba("#1e293b"))
    rect(im, 36, 46, 46, 60, rgba("#1e293b"))
    # Broad armored torso
    poly(im, [(12, 16 + b), (51, 16 + b), (46, 47 + b), (17, 47 + b)], rgba("#991b1b"))
    poly(im, [(16, 19 + b), (47, 19 + b), (43, 44 + b), (20, 44 + b)], rgba("#dc2626"))
    # Gold chevron crest
    poly(im, [(23, 24 + b), (40, 24 + b), (31, 37 + b)], rgba("#facc15"))
    # Armored head & glowing red visor
    rect(im, 22, 6 + b, 41, 18 + b, rgba("#334155"))
    rect(im, 24, 10 + b, 39, 14 + b, rgba("#38bdf8" if frame == 0 else "#fef08a"))
    rect(im, 29, 3 + b, 34, 7 + b, rgba("#facc15"))  # crest
    # Giant weighted gauntlets
    rect(im, 3, 20 + b, 14, 42 + b, rgba("#1e293b"))
    rect(im, 49, 20 + b, 60, 42 + b, rgba("#1e293b"))
    rect(im, 5, 32 + b, 13, 41 + b, rgba("#f59e0b"))
    rect(im, 50, 32 + b, 58, 41 + b, rgba("#f59e0b"))
    return outline_img(im)


def make_boss_clock(frame: int) -> Image.Image:
    """Ch.4 Boss: 终审时之钟魔 — Majestic celestial astrolabe & clockwork seraphim."""
    im = new_img(64, 64)
    b = -2 if frame == 1 else 2
    # Radiant starlight wings
    poly(im, [(3, 18 + b), (18, 22 + b), (16, 44 + b), (5, 48 + b)], rgba("#818cf8"))
    poly(im, [(60, 18 + b), (45, 22 + b), (47, 44 + b), (58, 48 + b)], rgba("#818cf8"))
    poly(im, [(7, 23 + b), (17, 26 + b), (16, 40 + b), (9, 43 + b)], rgba("#c7d2fe"))
    poly(im, [(56, 23 + b), (46, 26 + b), (47, 40 + b), (54, 43 + b)], rgba("#c7d2fe"))
    # Outer celestial astrolabe ring
    ellipse(im, 13, 10 + b, 50, 47 + b, rgba("#ca8a04"))
    ellipse(im, 16, 13 + b, 47, 44 + b, rgba("#eab308"))
    ellipse(im, 19, 16 + b, 44, 41 + b, rgba("#1e1b4b"))
    # Clock numerals & glowing hands
    for ang in range(0, 360, 30):
        rad = math.radians(ang)
        nx = int(31.5 + math.cos(rad) * 10)
        ny = int(28.5 + b + math.sin(rad) * 10)
        px(im, nx, ny, rgba("#fde047"))
    # Moving clock hands
    line(im, 31, 28 + b, 31, 19 + b, rgba("#38bdf8"), 2)
    hx = 39 if frame == 0 else 37
    hy = 28 + b if frame == 0 else 35 + b
    line(im, 31, 28 + b, hx, hy, rgba("#f43f5e"), 2)
    ellipse(im, 28, 25 + b, 35, 32 + b, rgba("#fef08a"))
    # Crown & pendulum tail
    poly(im, [(25, 10 + b), (31, 2 + b), (38, 10 + b)], rgba("#facc15"))
    line(im, 31, 47 + b, 31 + (3 if frame == 1 else -3), 58, rgba("#eab308"), 2)
    ellipse(im, 28 + (3 if frame == 1 else -3), 55, 34 + (3 if frame == 1 else -3), 61, rgba("#38bdf8"))
    return outline_img(im)


# ==============================================================================
# 6. FOUR DISTINCT ACADEMY WEAPONS (32x18 held sprites)
# ==============================================================================
def make_wpn_pen_blade() -> Image.Image:
    im = new_img(32, 18)
    # Ornate dark-gold fountain pen hilt
    rect(im, 2, 7, 11, 11, rgba("#1e293b"))
    rect(im, 4, 8, 10, 10, rgba("#eab308"))
    # Gold nib guard
    poly(im, [(11, 5), (15, 9), (11, 13)], rgba("#facc15"))
    # Luminous cyan starlight blade projecting forward
    poly(im, [(13, 6), (27, 7), (31, 9), (27, 11), (13, 12)], rgba("#06b6d4"))
    poly(im, [(14, 7), (26, 8), (29, 9), (26, 10), (14, 11)], rgba("#a5f3fc"))
    line(im, 15, 9, 28, 9, rgba("#ffffff"))
    return outline_img(im)


def make_wpn_cube_gun(frame: int) -> Image.Image:
    im = new_img(32, 18)
    # Grip & brass receiver
    rect(im, 5, 10, 9, 16, rgba("#475569"))
    rect(im, 6, 6, 20, 11, rgba("#1e293b"))
    rect(im, 7, 7, 19, 10, rgba("#b45309"))
    # Floating geometric glowing cube core
    cy = 6 if frame == 0 else 5
    rect(im, 12, cy, 17, cy + 5, rgba("#0ea5e9"))
    rect(im, 13, cy + 1, 16, cy + 4, rgba("#bae6fd"))
    # Dual arcane rail barrels
    rect(im, 20, 5, 29, 7, rgba("#94a3b8"))
    rect(im, 20, 10, 29, 12, rgba("#94a3b8"))
    rect(im, 22, 8, 30, 9, rgba("#38bdf8" if frame == 0 else "#fef08a"))
    return outline_img(im)


def make_wpn_alch_cannon() -> Image.Image:
    im = new_img(32, 18)
    # Heavy copper mortar tube
    rect(im, 4, 5, 26, 13, rgba("#7c2d12"))
    rect(im, 5, 6, 25, 12, rgba("#c2410c"))
    rect(im, 24, 4, 29, 14, rgba("#f59e0b"))  # flared muzzle
    # Glowing crimson alchemical core tube
    rect(im, 10, 7, 20, 11, rgba("#dc2626"))
    rect(im, 12, 8, 18, 10, rgba("#fb7185"))
    # Brass bands
    rect(im, 8, 5, 10, 13, rgba("#facc15"))
    rect(im, 20, 5, 22, 13, rgba("#facc15"))
    return outline_img(im)


def make_wpn_star_staff() -> Image.Image:
    im = new_img(32, 18)
    # Sleek ebony & gold celestial rod
    rect(im, 2, 8, 22, 10, rgba("#312e81"))
    rect(im, 3, 8, 21, 9, rgba("#818cf8"))
    rect(im, 18, 7, 22, 11, rgba("#eab308"))
    # Spinning star crystal head
    poly(im, [(26, 3), (30, 9), (26, 15), (22, 9)], rgba("#38bdf8"))
    poly(im, [(26, 5), (28, 9), (26, 13), (24, 9)], rgba("#e0f2fe"))
    px(im, 26, 9, rgba("#fef08a"))
    return outline_img(im)


# ==============================================================================
# 7. WORLD PROPS (32x32)
# ==============================================================================
def make_crate() -> Image.Image:
    im = new_img(32, 32)
    rect(im, 5, 7, 26, 27, rgba("#78350f"))
    rect(im, 7, 9, 24, 25, rgba("#b45309"))
    line(im, 7, 14, 24, 14, rgba("#78350f"))
    line(im, 7, 20, 24, 20, rgba("#78350f"))
    line(im, 7, 9, 24, 25, rgba("#92400e"), 2)
    # Brass corners & academy wax seal
    for cx, cy in ((5, 7), (23, 7), (5, 24), (23, 24)):
        rect(im, cx, cy, cx + 3, cy + 3, rgba("#eab308"))
    ellipse(im, 13, 14, 18, 19, rgba("#38bdf8"))
    return outline_img(im)


def make_chest(opened: bool) -> Image.Image:
    im = new_img(32, 32)
    rect(im, 4, 13, 27, 27, rgba("#1e3a8a"))
    rect(im, 6, 15, 25, 25, rgba("#2563eb"))
    rect(im, 4, 13, 27, 15, rgba("#facc15"))
    rect(im, 14, 15, 17, 19, rgba("#fde047"))
    if not opened:
        rect(im, 5, 8, 26, 14, rgba("#1d4ed8"))
        rect(im, 7, 9, 24, 12, rgba("#3b82f6"))
        rect(im, 14, 8, 17, 14, rgba("#facc15"))
    else:
        rect(im, 5, 4, 26, 10, rgba("#1e3a8a"))
        rect(im, 7, 11, 24, 14, rgba("#fef08a"))
    return outline_img(im)


def make_shrine(used: bool) -> Image.Image:
    im = new_img(32, 32)
    # White carved academy starlight basin
    rect(im, 7, 22, 24, 28, rgba("#64748b"))
    rect(im, 11, 15, 20, 23, rgba("#94a3b8"))
    ellipse(im, 5, 9, 26, 18, rgba("#cbd5e1"))
    ellipse(im, 8, 11, 23, 16, rgba("#334155" if used else "#38bdf8"))
    if not used:
        ellipse(im, 11, 12, 20, 15, rgba("#bae6fd"))
        px(im, 15, 6, rgba("#fef08a"))
        px(im, 12, 8, rgba("#38bdf8"))
        px(im, 19, 7, rgba("#38bdf8"))
    return outline_img(im)


def make_lamp(frame: int) -> Image.Image:
    im = new_img(32, 32)
    rect(im, 14, 13, 17, 29, rgba("#334155"))
    rect(im, 12, 26, 19, 29, rgba("#475569"))
    rect(im, 11, 5, 20, 14, rgba("#1e293b"))
    glow = ("#fde047", "#fef08a", "#fb923c")[frame]
    rect(im, 13, 7, 18, 12, rgba(glow))
    poly(im, [(10, 5), (15, 2), (21, 5)], rgba("#475569"))
    return outline_img(im)


def make_portal_dungeon(frame: int) -> Image.Image:
    im = new_img(32, 32)
    # Stone archway
    ellipse(im, 4, 3, 27, 29, rgba("#475569"))
    ellipse(im, 7, 6, 24, 28, rgba("#1e1b4b"))
    # Swirling celestial portal core
    ellipse(im, 9, 8, 22, 26, rgba("#38bdf8" if frame == 0 else "#818cf8"))
    ellipse(im, 12, 11, 19, 23, rgba("#e0f2fe" if frame == 0 else "#c7d2fe"))
    rect(im, 5, 26, 26, 29, rgba("#94a3b8"))
    return outline_img(im)


def make_portal_tower() -> Image.Image:
    """Sealed Act II Elevator Gateway to Building #99."""
    im = new_img(32, 32)
    rect(im, 4, 3, 27, 29, rgba("#334155"))
    rect(im, 6, 5, 25, 27, rgba("#0f172a"))
    # Metallic elevator doors
    rect(im, 8, 7, 15, 26, rgba("#64748b"))
    rect(im, 16, 7, 23, 26, rgba("#475569"))
    # Golden arcane lock seal chains across it
    line(im, 6, 10, 25, 22, rgba("#eab308"), 2)
    line(im, 25, 10, 6, 22, rgba("#eab308"), 2)
    rect(im, 13, 13, 18, 18, rgba("#facc15"))
    rect(im, 14, 4, 17, 6, rgba("#ef4444"))  # floor indicator
    return outline_img(im)


# ==============================================================================
# 8. CRISP 24x24 RPG UI ICONS (Weapons, Armor, Materials, Gems, Runes)
# ==============================================================================
def make_icon_box(draw_fn) -> Image.Image:
    im = new_img(24, 24)
    draw_fn(im)
    return outline_img(im)


def icon_wpn_pen(im):
    line(im, 4, 20, 11, 13, rgba("#eab308"), 3)
    poly(im, [(10, 14), (19, 4), (20, 5), (14, 14)], rgba("#38bdf8"))
    line(im, 12, 12, 19, 5, rgba("#e0f2fe"), 1)


def icon_wpn_cube(im):
    rect(im, 5, 7, 19, 13, rgba("#b45309"))
    rect(im, 9, 6, 14, 11, rgba("#38bdf8"))
    rect(im, 7, 13, 10, 19, rgba("#475569"))
    rect(im, 17, 8, 21, 10, rgba("#bae6fd"))


def icon_wpn_cannon(im):
    rect(im, 4, 7, 18, 15, rgba("#c2410c"))
    rect(im, 17, 6, 21, 16, rgba("#facc15"))
    rect(im, 8, 9, 14, 13, rgba("#ef4444"))


def icon_wpn_staff(im):
    line(im, 5, 19, 15, 9, rgba("#6366f1"), 2)
    poly(im, [(17, 3), (21, 7), (17, 11), (13, 7)], rgba("#38bdf8"))
    px(im, 17, 7, rgba("#fef08a"))


def icon_head(im):
    poly(im, [(4, 14), (19, 14), (16, 10), (12, 4), (7, 10)], rgba("#312e81"))
    rect(im, 5, 13, 18, 15, rgba("#eab308"))
    px(im, 12, 8, rgba("#38bdf8"))


def icon_body(im):
    poly(im, [(6, 5), (17, 5), (20, 10), (17, 12), (18, 20), (5, 20), (6, 12), (3, 10)], rgba("#374d9c"))
    rect(im, 10, 6, 13, 19, rgba("#e0e7ff"))
    rect(im, 9, 13, 14, 15, rgba("#eab308"))


def icon_hands(im):
    rect(im, 6, 6, 17, 14, rgba("#92400e"))
    rect(im, 8, 14, 15, 19, rgba("#f59e0b"))
    rect(im, 8, 8, 15, 12, rgba("#38bdf8"))


def icon_feet(im):
    poly(im, [(7, 5), (14, 5), (14, 14), (20, 15), (20, 19), (6, 19)], rgba("#475569"))
    rect(im, 7, 16, 19, 18, rgba("#eab308"))


def icon_accessory(im):
    ellipse(im, 5, 5, 18, 18, rgba("#eab308"))
    ellipse(im, 8, 8, 15, 15, rgba("#1e1b4b"))
    poly(im, [(11, 3), (14, 6), (11, 9), (8, 6)], rgba("#f43f5e"))


def icon_potion(im):
    rect(im, 9, 3, 14, 6, rgba("#b45309"))
    ellipse(im, 5, 8, 18, 20, rgba("#e11d48"))
    ellipse(im, 7, 10, 16, 18, rgba("#fb7185"))
    rect(im, 8, 10, 10, 12, rgba("#fff1f2"))


def icon_credits(im):
    ellipse(im, 4, 4, 19, 19, rgba("#ca8a04"))
    ellipse(im, 6, 6, 17, 17, rgba("#facc15"))
    poly(im, [(11, 7), (15, 11), (11, 16), (8, 11)], rgba("#fef08a"))


def icon_enhance_stone(im):
    poly(im, [(11, 3), (19, 9), (16, 20), (7, 20), (4, 9)], rgba("#0284c7"))
    poly(im, [(11, 5), (16, 10), (14, 17), (9, 17), (7, 10)], rgba("#7dd3fc"))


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
    rect(im, 5, 4, 18, 20, rgba("#312e81"))
    rect(im, 7, 6, 16, 18, rgba("#4f46e5"))
    line(im, 11, 7, 11, 17, rgba("#38bdf8"), 2)
    line(im, 8, 10, 15, 14, rgba("#fde047"), 2)


# ==============================================================================
# ATLAS PACKER
# ==============================================================================
def build_atlas():
    sprites = {
        # Hero
        "student_0": make_student(0),
        "student_1": make_student(1),
        # NPCs
        "npc_mentor_0": make_npc_mentor(0),
        "npc_mentor_1": make_npc_mentor(1),
        "npc_blacksmith_0": make_npc_blacksmith(0),
        "npc_blacksmith_1": make_npc_blacksmith(1),
        "npc_merchant_0": make_npc_merchant(0),
        "npc_merchant_1": make_npc_merchant(1),
        # Pets
        "pet_cat_0": make_pet_cat(0),
        "pet_cat_1": make_pet_cat(1),
        "pet_owl_0": make_pet_owl(0),
        "pet_owl_1": make_pet_owl(1),
        "pet_plane_0": make_pet_plane(0),
        "pet_plane_1": make_pet_plane(1),
        # Monsters
        "origami_0": make_origami(0),
        "origami_1": make_origami(1),
        "ink_slime_0": make_ink_slime(0),
        "ink_slime_1": make_ink_slime(1),
        "type_golem_0": make_type_golem(0),
        "type_golem_1": make_type_golem(1),
        "flask_imp_0": make_flask_imp(0),
        "flask_imp_1": make_flask_imp(1),
        "coil_sentinel_0": make_coil_sentinel(0),
        "coil_sentinel_1": make_coil_sentinel(1),
        "condenser_0": make_condenser(0),
        "condenser_1": make_condenser(1),
        "ball_turret_0": make_ball_turret(0),
        "ball_turret_1": make_ball_turret(1),
        "dumbbell_golem_0": make_dumbbell_golem(0),
        "dumbbell_golem_1": make_dumbbell_golem(1),
        "hourglass_wraith_0": make_hourglass_wraith(0),
        "hourglass_wraith_1": make_hourglass_wraith(1),
        # Bosses
        "boss_grimoire_0": make_boss_grimoire(0),
        "boss_grimoire_1": make_boss_grimoire(1),
        "boss_reactor_0": make_boss_reactor(0),
        "boss_reactor_1": make_boss_reactor(1),
        "boss_coach_0": make_boss_coach(0),
        "boss_coach_1": make_boss_coach(1),
        "boss_clock_0": make_boss_clock(0),
        "boss_clock_1": make_boss_clock(1),
        # Weapons
        "wpn_pen_blade_0": make_wpn_pen_blade(),
        "wpn_cube_gun_0": make_wpn_cube_gun(0),
        "wpn_cube_gun_1": make_wpn_cube_gun(1),
        "wpn_alch_cannon_0": make_wpn_alch_cannon(),
        "wpn_star_staff_0": make_wpn_star_staff(),
        # Props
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
        "portal_tower_0": make_portal_tower(),
        # UI Icons (24x24)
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
        "icon_core_ch1": make_icon_box(make_core_icon("#0284c7", "#7dd3fc")),
        "icon_core_ch2": make_icon_box(make_core_icon("#059669", "#6ee7b7")),
        "icon_core_ch3": make_icon_box(make_core_icon("#dc2626", "#fde047")),
        "icon_core_ch4": make_icon_box(make_core_icon("#7c3aed", "#fef08a")),
        "icon_gem_red": make_icon_box(make_gem_icon("#dc2626", "#fca5a5")),
        "icon_gem_yellow": make_icon_box(make_gem_icon("#eab308", "#fef08a")),
        "icon_gem_green": make_icon_box(make_gem_icon("#16a34a", "#86efac")),
        "icon_gem_purple": make_icon_box(make_gem_icon("#9333ea", "#d8b4fe")),
        "icon_rune": make_icon_box(icon_rune),
    }

    # Shelf-pack into power-of-two friendly 512px wide sheet with 2px padding
    pad = 2
    atlas_w = 512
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
    atlas_h = y + row_h + pad
    # Round height up to multiple of 16
    atlas_h = ((atlas_h + 15) // 16) * 16

    atlas = new_img(atlas_w, atlas_h)
    for name, img in sprites.items():
        f = frames[name]
        atlas.paste(img, (f["x"], f["y"]))

    png_path = os.path.join(OUT_DIR, "academy_atlas.png")
    json_path = os.path.join(OUT_DIR, "academy_atlas.json")
    atlas.save(png_path)
    with open(json_path, "w", encoding="utf-8") as fp:
        json.dump({"width": atlas_w, "height": atlas_h, "frames": frames}, fp, indent=2)

    print(f"Packed {len(sprites)} sprites into {png_path} ({atlas_w}x{atlas_h}, {os.path.getsize(png_path)} bytes)")


if __name__ == "__main__":
    build_atlas()
