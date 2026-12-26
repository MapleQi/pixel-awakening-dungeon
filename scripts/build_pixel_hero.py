#!/usr/bin/env python3
"""
Hand-Crafted 3-Head-Tall JRPG HD-Pixel Protagonist Artist for 《星辉异象录》
Inspired by Sea of Stars, Octopath Traveler, and Chrono Trigger (exact 2x integer pixel scale).

Design Specs:
  - Native body height: ~38px (13px head : 12px navy coat torso : 13px legs/boots -> true 3-head JRPG proportions!)
  - Frame canvas: 76x58 native pixels (generous room for sweeping 160-degree pixel smear arcs & flowing crimson cape;
    anchor at exact ground foot center `(38, 52)` so every single animation shares 100% locked foot alignment!)
  - Master Hue-Shifted Arcane Academy Palette (zero dead #000000 black; uses #191224 espresso-indigo ink!)
  - 34 true frame-by-frame pixel animations:
      * hero_idle_0..3   (4 frames: breathing chest rise, scarf flutter, hair bounce, eye blink)
      * hero_run_0..7    (8 frames: full Octopath/Sea-of-Stars bent-elbow sprint, 2-bone knee tuck, waving cape)
      * hero_guard_0..3  (4 frames: martial ready stance holding glowing astral blade)
      * hero_dash_0..3   (4 frames: anime forward blink-sprint with horizontal cyan/white pixel motion smears)
      * hero_atk1_0..3   (4 frames: Combo 1 Overhead Cleave + 160-deg dithered cyan-white pixel smear arc!)
      * hero_atk2_0..3   (4 frames: Combo 2 Rising Uppercut + aerial leap + skyward pixel smear!)
      * hero_atk3_0..3   (4 frames: Combo 3 Heavy Gilded Iaido Lunge + golden pixel lance & crescent smear!)
      * hero_cast_0..2   (3 frames: Skyward blade raise + pulsing pixel arcane rune orb + updraft cape!)
      * hero_hurt_0..1   (2 frames: crisp hit flinch)
"""
from __future__ import annotations
import math
import os
import numpy as np
from PIL import Image, ImageDraw

# ==================== HUE-SHIFTED ARCANE ACADEMY PIXEL PALETTE ====================
PAL: dict[str, tuple[int, int, int, int]] = {
    ".": (0, 0, 0, 0),
    # Outer Ink & Internal Crease (Hue-shifted dark espresso-indigo, NEVER dead #000000!)
    "O": (25, 18, 36, 255),      # Primary outer pixel outline (#191224)
    "k": (46, 31, 51, 255),      # Soft internal crease / eye pupil (#2e1f33)
    # Chestnut Hair Ramp (cool deep shadow -> warm golden amber highlight)
    "h0": (62, 34, 34, 255),     # Hair deep shadow
    "h1": (106, 56, 40, 255),    # Hair mid-dark
    "h2": (154, 86, 52, 255),    # Hair base chestnut
    "h3": (204, 128, 74, 255),   # Hair warm highlight
    "h4": (242, 186, 118, 255),  # Hair crown shine
    # Warm Porcelain Skin Ramp
    "s0": (148, 92, 82, 255),    # Skin shadow (cool rose-brown)
    "s1": (214, 152, 124, 255),  # Skin mid-shade
    "s2": (244, 198, 166, 255),  # Skin base
    "s3": (255, 228, 204, 255),  # Skin highlight
    "bl": (236, 134, 126, 255),  # Soft cheek blush
    "ew": (255, 252, 245, 255),  # Eye white / specular catchlight
    # Scarlet Scarf & Crimson Cape Ramp
    "r0": (86, 22, 38, 255),     # Crimson deep fold
    "r1": (146, 32, 46, 255),    # Crimson shadow
    "r2": (202, 52, 58, 255),    # Crimson base
    "r3": (238, 96, 82, 255),    # Scarlet highlight
    # Navy Academy Uniform Coat Ramp (indigo shadows -> steel sky highlights)
    "n0": (32, 42, 68, 255),     # Navy deep shadow
    "n1": (48, 66, 102, 255),    # Navy base
    "n2": (76, 104, 148, 255),   # Navy highlight
    "n3": (122, 156, 198, 255),  # Navy specular rim
    # Burnished Gold / Brass Trim & Star Hairpin
    "g0": (122, 74, 30, 255),    # Brass shadow
    "g1": (196, 138, 48, 255),   # Gold mid
    "g2": (244, 206, 102, 255),  # Gold bright
    "g3": (255, 244, 196, 255),  # Gold gleam
    # Dark Slate Trousers
    "p0": (36, 34, 52, 255),     # Trouser shadow
    "p1": (58, 56, 78, 255),     # Trouser base
    "p2": (88, 86, 112, 255),    # Trouser highlight
    # Walnut Leather Boots & Gloves
    "b0": (66, 38, 28, 255),     # Leather deep shadow
    "b1": (112, 68, 44, 255),    # Leather base
    "b2": (158, 102, 64, 255),   # Leather cuff highlight
    "b3": (198, 142, 92, 255),   # Leather rim
    # Astral Cyan Sword Blade & Smear VFX
    "c0": (26, 72, 118, 255),    # Deep arcane blue
    "c1": (46, 144, 196, 255),   # Mid astral cyan
    "c2": (110, 214, 244, 255),  # Bright cyan glow
    "c3": (204, 246, 255, 255),  # Ice white-cyan
    "cw": (255, 255, 255, 255),  # Pure core white
}

# ==================== HAND-PIXELLED 3-HEAD-TALL HERO HEAD (17x15) ====================
# Facing RIGHT (+X). Every pixel intentionally placed: spiky chestnut hair, 3px golden star hairpin,
# warm porcelain cheek, expressive 2x3 dark-espresso eyes with crisp 1px specular white catchlights!
HEAD_NORMAL = [
    "......h1h2.......",
    "....h1h2h3h2h1...",
    "...h1h2h3h4h3h2..",
    "..h1h2h3h2h2h3h2.",
    ".h1h2h2g2g3h2h3h1",
    ".h0h1h2g1g2h2h2h1",
    "..h0h1h2h1h2h1h2.",
    "..h0h1s2s2h1s2h1.",
    "...h0s1s2kew s2kew".replace(" ", ""),
    "...h0s1s2kks2kk.",
    "....s0bl s2s2s2s1".replace(" ", ""),
    ".....s0s1s2s3s1..",
    "......s0s1s2s0...",
]

# Clean explicit 18-col x 15-row hand-pixelled JRPG anime head (spiky chestnut silhouette, golden star clip, expressive eyes!)
HEAD_ROWS_NORMAL: list[list[str]] = [
    [".",".",".",".",".",".",".","h1","h2","h1",".",".",".",".",".",".",".","."],
    [".",".",".",".",".","h1","h2","h3","h3","h2","h1",".",".",".",".",".",".","."],
    [".",".",".","h1","h2","h2","h3","h4","h4","h3","h2","h1",".",".",".",".",".","."],
    [".",".","h1","h2","h3","h3","h2","h2","h3","h3","h2","h2","h1","h1",".",".",".","."],
    [".","h1","h2","h2","h2","g2","g3","h2","h2","h3","h2","h2","h2","h2","h1",".",".","."],
    ["h0","h1","h1","h2","h2","g1","g2","h2","h2","h2","h1","h2","h2","h2","h1",".",".","."],
    [".","h0","h0","h1","h2","h2","h1","h1","h2","h1","h1","h2","h1","h2","h1",".",".","."],
    [".",".","h0","h1","h1","s1","s2","s2","h1","s2","s2","h1","s2","h1",".",".",".","."],
    [".",".","h0","h1","s1","s2","s2","ew","k","s2","s2","ew","k","s2",".",".",".","."],
    [".",".",".","h0","s1","s2","s2","k","k","s2","s2","k","k","s2",".",".",".","."],
    [".",".",".","h0","s0","bl","s2","s2","s2","s2","s2","s2","bl","s1",".",".",".","."],
    [".",".",".",".",".","s0","s1","s2","s3","s2","s2","s2","s1",".",".",".",".","."],
    [".",".",".",".",".",".","s0","s1","s2","s2","s2","s1",".",".",".",".",".","."],
    [".",".",".",".",".",".",".","s0","s1","s1","s0",".",".",".",".",".",".","."],
]

HEAD_ROWS_BLINK: list[list[str]] = [row[:] for row in HEAD_ROWS_NORMAL]
HEAD_ROWS_BLINK[8] = [".",".","h0","h1","s1","s2","s2","s2","s2","s2","s2","s2","s2","s2",".",".",".","."]
HEAD_ROWS_BLINK[9] = [".",".",".","h0","s1","s2","s2","k","k","s2","s2","k","k","s2",".",".",".","."]

HEAD_ROWS_FOCUS: list[list[str]] = [row[:] for row in HEAD_ROWS_NORMAL]
# Determined fierce JRPG battle brow!
HEAD_ROWS_FOCUS[7] = [".",".","h0","h1","h1","s1","h0","h0","h1","s2","h0","h0","s2","h1",".",".",".","."]
HEAD_ROWS_FOCUS[11] = [".",".",".",".",".","s0","s1","s2","s2","s0","s2","s2","s1",".",".",".",".","."]

# Hand-pixelled 11x11 Navy Gold-Trimmed Academy Coat Torso + Crimson Collar Scarf!
TORSO_ROWS: list[list[str]] = [
    [".",".","r1","r2","r3","r3","r2","r2","r1",".","."],
    [".","r0","r1","r2","r2","r3","r2","r1","r1","r0","."],
    [".",".","r0","r1","g2","r2","r2","g2","r0",".","."],
    [".","n0","n1","n2","g1","n2","n2","g1","n1","n0","."],
    [".","n0","n1","n2","n1","g2","n2","n1","n2","n0","."],
    [".","n0","n1","n2","n1","n2","n2","g2","n1","n0","."],
    [".",".","n0","n1","n2","g2","n2","n1","n0",".","."],
    [".",".","b0","b1","b1","g2","g3","b1","b0",".","."],
    [".",".","n0","n1","n2","g1","n2","n1","n0",".","."],
    [".","n0","n1","n2","n1",".","n1","n2","n1","n0","."],
    [".","n0","g1","g2","n0",".","n0","g2","g1","n0","."],
]

FW, FH = 92, 66
FOOT_X, FOOT_Y = 44, 58


class PixelCanvas:
    def __init__(self, w: int = FW, h: int = FH):
        self.w = w
        self.h = h
        self.buf = np.zeros((h, w, 4), dtype=np.uint8)

    def px(self, x: int, y: int, col_key: str) -> None:
        if 0 <= x < self.w and 0 <= y < self.h:
            c = PAL[col_key]
            if c[3] > 0:
                self.buf[y, x] = c

    def px_rgba(self, x: int, y: int, rgba: tuple[int, int, int, int]) -> None:
        if 0 <= x < self.w and 0 <= y < self.h and rgba[3] > 0:
            self.buf[y, x] = rgba

    def stamp_matrix(self, rows: list[list[str]], ox: int, oy: int, lean_x: float = 0.0) -> None:
        """Stamps a hand-pixelled ASCII token matrix cleanly onto the integer pixel grid."""
        h = len(rows)
        for ry, row in enumerate(rows):
            # Optional crisp integer shear lean (e.g., lean torso +1px forward near shoulders!)
            sx = int(round((h - 1 - ry) * lean_x))
            for rx, tok in enumerate(row):
                if tok != ".":
                    self.px(ox + rx + sx, oy + ry, tok)

    def draw_capsule(
        self,
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        radius: float,
        c_hi: str,
        c_mid: str,
        c_lo: str,
    ) -> None:
        """Rasterizes a clean pixel-art limb segment with directional top-left lighting."""
        min_x = max(0, int(math.floor(min(x0, x1) - radius - 1)))
        max_x = min(self.w - 1, int(math.ceil(max(x0, x1) + radius + 1)))
        min_y = max(0, int(math.floor(min(y0, y1) - radius - 1)))
        max_y = min(self.h - 1, int(math.ceil(max(y0, y1) + radius + 1)))
        vx, vy = x1 - x0, y1 - y0
        seg_len2 = vx * vx + vy * vy
        for y in range(min_y, max_y + 1):
            for x in range(min_x, max_x + 1):
                if seg_len2 < 1e-5:
                    dx, dy = x - x0, y - y0
                else:
                    t = max(0.0, min(1.0, ((x - x0) * vx + (y - y0) * vy) / seg_len2))
                    dx = x - (x0 + vx * t)
                    dy = y - (y0 + vy * t)
                d = math.hypot(dx, dy)
                if d <= radius:
                    # Directional pixel shading: top-right/top-left warm light, bottom-left shadow!
                    shade = dx * 0.45 - dy * 0.65
                    if shade > radius * 0.28:
                        self.px(x, y, c_hi)
                    elif shade < -radius * 0.25:
                        self.px(x, y, c_lo)
                    else:
                        self.px(x, y, c_mid)

    def draw_boot(self, kx: float, ky: float, fx: float, fy: float, toe_dx: float, front: bool) -> None:
        """Draws a crisp pixel-art cuffed walnut leather boot from knee -> ankle -> pointed toe!"""
        c_hi = "b2" if front else "b1"
        c_mid = "b1" if front else "b0"
        c_lo = "b0"
        # Shin & boot shaft
        self.draw_capsule(kx, ky, fx, fy, 1.85, c_hi, c_mid, c_lo)
        # Folded leather boot cuff right under knee
        cx = int(round(kx + (fx - kx) * 0.25))
        cy = int(round(ky + (fy - ky) * 0.25))
        for dx in (-2, -1, 0, 1, 2):
            self.px(cx + dx, cy, "b3" if (front and dx >= 0) else "b2" if front else "b1")
            self.px(cx + dx, cy + 1, c_mid)
        # Boot foot & toe cap
        tx = fx + toe_dx
        ty = fy + 0.5
        self.draw_capsule(fx - 0.8, fy + 0.5, tx, ty, 1.65, c_hi, c_mid, c_lo)
        # Dark sole line
        for step in range(4):
            u = step / 3.0
            sx = int(round((fx - 1.2) + (tx - (fx - 1.2)) * u))
            sy = int(round(fy + 2.0))
            self.px(sx, sy, "k")

    def draw_arm(
        self,
        sx: float,
        sy: float,
        ex: float,
        ey: float,
        hx: float,
        hy: float,
        front: bool,
    ) -> None:
        """Draws a crisp 2-bone pixel arm: Navy sleeve -> Gold wrist cuff -> Walnut glove!"""
        if front:
            self.draw_capsule(sx, sy, ex, ey, 1.75, "n2", "n1", "n0")
            self.draw_capsule(ex, ey, hx, hy, 1.55, "n2", "n1", "n0")
        else:
            self.draw_capsule(sx, sy, ex, ey, 1.6, "n1", "n0", "n0")
            self.draw_capsule(ex, ey, hx, hy, 1.45, "n1", "n0", "n0")
        # Gold cuff band near wrist
        ux, uy = hx - ex, hy - ey
        ul = math.hypot(ux, uy) or 1.0
        cx = ex + ux * 0.68
        cy = ey + uy * 0.68
        px_n, py_n = -uy / ul, ux / ul
        for off in (-1.1, 0.0, 1.1):
            self.px(int(round(cx + px_n * off)), int(round(cy + py_n * off)), "g2" if front else "g1")
        # Leather gloved fist (3x3 rounded)
        gx, gy = int(round(hx)), int(round(hy))
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if abs(dx) + abs(dy) <= 1 or (dx == 0 and dy == 0):
                    self.px(gx + dx, gy + dy, "b2" if (front and dy <= 0) else "b1" if front else "b0")

    def draw_cape(
        self,
        collar_x: float,
        collar_y: float,
        pts: list[tuple[float, float]],
        width_start: float = 2.6,
        width_end: float = 5.4,
    ) -> None:
        """Rasterizes a true flowing crimson-and-gold pixel cape along control points!"""
        all_pts = [(collar_x, collar_y)] + pts
        samples = 28
        # Subdivide polyline smoothly
        poly_c: list[tuple[float, float]] = []
        n = len(all_pts) - 1
        for i in range(samples + 1):
            u = i / float(samples)
            f = u * n
            idx = min(n - 1, int(f))
            t = f - idx
            x = all_pts[idx][0] * (1 - t) + all_pts[idx + 1][0] * t
            y = all_pts[idx][1] * (1 - t) + all_pts[idx + 1][1] * t
            poly_c.append((x, y))

        # Rasterize tapered ribbon with fold shadows + gold embroidered pixel trim!
        for i, (cx, cy) in enumerate(poly_c):
            u = i / float(samples)
            w = width_start + (width_end - width_start) * (u ** 0.85)
            # Tangent & perpendicular
            p_prev = poly_c[max(0, i - 1)]
            p_next = poly_c[min(samples, i + 1)]
            tx, ty = p_next[0] - p_prev[0], p_next[1] - p_prev[1]
            tl = math.hypot(tx, ty) or 1.0
            nx, ny = -ty / tl, tx / tl
            if ny < 0:
                nx, ny = -nx, -ny

            steps_w = int(math.ceil(w * 2.5)) + 2
            for j in range(-steps_w, steps_w + 1):
                v = j / float(steps_w)  # -1 (top edge) to +1 (bottom edge)
                px_x = int(round(cx + nx * v * w))
                px_y = int(round(cy + ny * v * w))
                if u > 0.91 or abs(v) > 0.87:
                    col = "g2" if v < 0.2 else "g1"
                else:
                    pleat = math.sin(v * 5.2 - u * 4.5)
                    if v < -0.35 or pleat > 0.45:
                        col = "r3" if u < 0.7 else "r2"
                    elif v > 0.45 or pleat < -0.45:
                        col = "r0"
                    else:
                        col = "r2" if pleat > -0.1 else "r1"
                self.px(px_x, px_y, col)

    def draw_scarf_tails(self, sx: float, sy: float, dx_dir: float, wave: float) -> None:
        """Draws two lively fluttering crimson scarf ribbons trailing behind the neck."""
        for rib, (len_r, dy_base) in enumerate([(7, -1.0), (5, 1.5)]):
            for step in range(len_r):
                u = step / float(max(1, len_r - 1))
                x = int(round(sx + dx_dir * (step + 1)))
                y = int(round(sy + dy_base + math.sin(wave - step * 0.75 + rib * 1.4) * (1.2 + u * 1.3)))
                col = "r3" if step < 2 else "r2" if rib == 0 else "r1"
                self.px(x, y, col)
                if step < 4:
                    self.px(x, y + 1, "r1" if rib == 0 else "r0")

    def draw_sword(
        self,
        hx: float,
        hy: float,
        angle_rad: float,
        length: float = 21.0,
        gold_powered: bool = False,
    ) -> None:
        """Draws our iconic glowing Arcane Astral Broadsword locked cleanly into the gloved hand!"""
        ca, sa = math.cos(angle_rad), math.sin(angle_rad)
        nx, ny = -sa, ca

        # Pommel & grip behind hand
        for t in (-3, -2, -1):
            self.px(int(round(hx + ca * t)), int(round(hy + sa * t)), "g2" if t == -3 else "b0")

        # Ornate brass crossguard (5px wide)
        gx, gy = hx + ca * 2.2, hy + sa * 2.2
        for off in (-2.4, -1.2, 0.0, 1.2, 2.4):
            self.px(int(round(gx + nx * off)), int(round(gy + ny * off)), "g3" if abs(off) < 1.3 else "g1")
        self.px(int(round(gx)), int(round(gy)), "c3" if not gold_powered else "g3")

        # Glowing tapered astral blade (length px)
        c_edge = "g2" if gold_powered else "c2"
        c_mid = "g3" if gold_powered else "c3"
        c_core = "cw"
        c_dark = "g1" if gold_powered else "c1"
        steps = int(length * 1.5)
        for s in range(3, steps + 1):
            d = (s / float(steps)) * length
            taper = 1.0 - max(0.0, (d - length * 0.62) / (length * 0.38))
            half_w = 1.65 * taper
            bx = hx + ca * (2.5 + d)
            by = hy + sa * (2.5 + d)
            self.px(int(round(bx)), int(round(by)), c_core if d < length * 0.82 else c_mid)
            if half_w >= 0.65:
                self.px(int(round(bx + nx * half_w)), int(round(by + ny * half_w)), c_mid)
                self.px(int(round(bx - nx * half_w)), int(round(by - ny * half_w)), c_edge)
            if half_w >= 1.25:
                self.px(int(round(bx - nx * (half_w + 0.7))), int(round(by - ny * (half_w + 0.7))), c_dark)

    def draw_pixel_smear_arc(
        self,
        cx: float,
        cy: float,
        r_outer: float,
        r_inner: float,
        a_start: float,
        a_end: float,
        gold: bool = False,
        sparks: int = 5,
    ) -> None:
        """
        Draws an authentic hand-styled pixel-art SMEAR FRAME crescent with sharp leading edge
        and crisp checkerboard pixel dithering on the trailing fade!
        """
        c_lead = "cw"
        c_hi = "g3" if gold else "c3"
        c_mid = "g2" if gold else "c2"
        c_tail = "g1" if gold else "c1"
        c_deep = "g0" if gold else "c0"

        span = a_end - a_start
        # Scan bounding box on native pixel grid
        for y in range(max(0, int(cy - r_outer - 2)), min(self.h, int(cy + r_outer + 3))):
            for x in range(max(0, int(cx - r_outer - 2)), min(self.w, int(cx + r_outer + 3))):
                dx, dy = x - cx, y - cy
                r = math.hypot(dx, dy)
                if r < r_inner * 0.75 or r > r_outer + 0.6:
                    continue
                ang = math.atan2(dy, dx)
                # Normalize angle relative to a_start along sweep direction
                diff = ang - a_start
                while diff > math.pi:
                    diff -= 2 * math.pi
                while diff < -math.pi:
                    diff += 2 * math.pi
                if span > 0:
                    if diff < 0:
                        diff += 2 * math.pi
                    u = diff / span
                else:
                    if diff > 0:
                        diff -= 2 * math.pi
                    u = diff / span  # both negative -> positive u in [0..1]
                if not (0.0 <= u <= 1.0):
                    continue

                # Tapered crescent thickness (thickest near leading edge u ~ 0.8, razor thin at tail u ~ 0!)
                taper = (u ** 0.65) * math.sin(min(1.0, u * 1.06) * math.pi * 0.94 + 0.08)
                cur_inner = r_outer - (r_outer - r_inner) * max(0.12, taper)
                if r < cur_inner:
                    continue

                # Checkerboard pixel dithering at trailing tail (u < 0.34) for classic 16-bit/HD-pixel motion blur!
                if u < 0.22 and (x + y) % 2 == 0:
                    continue
                if u < 0.12 and (x % 2 == 0 or y % 2 == 0):
                    continue

                rad_frac = (r - cur_inner) / max(0.5, r_outer - cur_inner)
                if u > 0.76 and rad_frac > 0.55:
                    self.px(x, y, c_lead)
                elif u > 0.55 and rad_frac > 0.35:
                    self.px(x, y, c_hi)
                elif u > 0.32:
                    self.px(x, y, c_mid)
                elif u > 0.16:
                    self.px(x, y, c_tail)
                else:
                    self.px(x, y, c_deep)

        # Crisp pixel star sparks flying off the slash arc!
        for i in range(sparks):
            u = 0.25 + (i / float(max(1, sparks - 1))) * 0.68
            ang = a_start + span * u
            rr = r_outer + 1.5 + (i % 3) * 2.0
            sx = int(round(cx + math.cos(ang) * rr))
            sy = int(round(cy + math.sin(ang) * rr))
            self.px(sx, sy, c_lead if i % 2 == 0 else c_hi)
            if i % 2 == 0:
                self.px(sx + 1, sy, c_mid)
                self.px(sx - 1, sy, c_mid)

    def apply_outer_outline(self, skip_vfx_mask: np.ndarray | None = None) -> None:
        """Applies a single crisp 1px Hue-Shifted outer silhouette outline (#191224) to the character only."""
        alpha = self.buf[:, :, 3] > 0
        if skip_vfx_mask is not None:
            char_alpha = alpha & (~skip_vfx_mask)
        else:
            char_alpha = alpha
        padded = np.pad(char_alpha, 1, mode="constant", constant_values=False)
        dilated = (
            padded[:-2, 1:-1]
            | padded[2:, 1:-1]
            | padded[1:-1, :-2]
            | padded[1:-1, 2:]
        )
        outline_mask = dilated & (~alpha)
        self.buf[outline_mask] = PAL["O"]

    def to_image(self) -> Image.Image:
        return Image.fromarray(self.buf)


def _solve_2bone(
    x0: float, y0: float, l1: float, l2: float, ang1: float, ang2_rel: float
) -> tuple[float, float, float, float]:
    """Computes joint (elbow/knee) & end (hand/foot) from top-down angle (0 = straight down +Y, neg = forward +X)."""
    # Vector (0, +1) rotated by ang: x = -sin(ang), y = cos(ang)
    jx = x0 - math.sin(ang1) * l1
    jy = y0 + math.cos(ang1) * l1
    a2 = ang1 + ang2_rel
    ex = jx - math.sin(a2) * l2
    ey = jy + math.cos(a2) * l2
    return jx, jy, ex, ey


def render_hero_frame(
    *,
    hip_dx: float = 0.0,
    hip_dy: float = 0.0,
    torso_lean: float = 0.0,
    head_dx: float = 0.0,
    head_dy: float = 0.0,
    face_expr: str = "normal",
    # Legs (ang=0 down; neg=forward +X, pos=back -X; knee_rel>=0 bends back!)
    f_thigh: float = -0.06,
    f_knee: float = 0.08,
    b_thigh: float = 0.08,
    b_knee: float = 0.08,
    # Arms (ang=0 down; neg=forward +X; elbow_rel<=0 bends forward!)
    f_sh: float = 0.06,
    f_el: float = -0.28,
    b_sh: float = -0.06,
    b_el: float = -0.24,
    # Cape & scarf
    cape_pts: list[tuple[float, float]] | None = None,
    scarf_wave: float = 0.0,
    # Optional weapon & smear VFX
    show_sword: bool = False,
    sword_angle: float = -0.45,
    sword_len: float = 21.0,
    sword_gold: bool = False,
    smear: tuple[float, float, float, float, float, float, bool] | None = None,
    lance_flash: tuple[float, float, float] | None = None,
    cast_orb: tuple[float, float, float] | None = None,
    dash_lines: bool = False,
) -> Image.Image:
    c = PixelCanvas(FW, FH)

    # Exact 3-Head-Tall JRPG Anatomy Anchors (Standing feet strictly at y = FOOT_Y = 52!)
    hip_x = FOOT_X + hip_dx
    hip_y = FOOT_Y - 12.5 + hip_dy  # 12.5px leg height -> total standing height ~38px!
    torso_ox = int(round(hip_x - 5))
    torso_oy = int(round(hip_y - 9.5))

    # Shoulder & head coordinates following torso lean
    sh_y = torso_oy + 3.5
    sh_lean = torso_lean * 7.5
    f_sh_x = hip_x - 3.6 + sh_lean
    b_sh_x = hip_x + 3.8 + sh_lean
    neck_x = hip_x + sh_lean * 1.15
    neck_y = torso_oy + 0.5

    # Solve all 4 articulated 2-bone limbs (pure native pixel geometry!)
    fkx, fky, ffx, ffy = _solve_2bone(hip_x - 2.2, hip_y, 6.0, 6.2, f_thigh, f_knee)
    bkx, bky, bfx, bfy = _solve_2bone(hip_x + 2.2, hip_y, 6.0, 6.2, b_thigh, b_knee)
    fex, fey, fhx, fhy = _solve_2bone(f_sh_x, sh_y, 5.2, 5.4, f_sh, f_el)
    bex, bey, bhx, bhy = _solve_2bone(b_sh_x, sh_y, 5.0, 5.2, b_sh, b_el)

    # 1. Flowing Crimson Cape (strictly BEHIND hero!)
    if cape_pts is None:
        cape_pts = [(-6, 5), (-11, 13), (-14, 21)]
    world_cape = [(neck_x - 2 + dx, neck_y + 2 + dy) for dx, dy in cape_pts]
    c.draw_cape(neck_x - 2, neck_y + 2, world_cape)

    # 2. Far Arm (Back Sleeve & Glove)
    c.draw_arm(b_sh_x, sh_y, bex, bey, bhx, bhy, front=False)

    # 3. Far Leg (Dark Trouser Thigh + Cuffed Leather Boot)
    c.draw_capsule(hip_x + 2.2, hip_y, bkx, bky, 2.0, "p1", "p0", "p0")
    c.draw_boot(bkx, bky, bfx, bfy, toe_dx=2.6, front=False)

    # 4. Near Leg (Dark Trouser Thigh + Cuffed Leather Boot)
    c.draw_capsule(hip_x - 2.2, hip_y, fkx, fky, 2.1, "p2", "p1", "p0")
    c.draw_boot(fkx, fky, ffx, ffy, toe_dx=2.8, front=True)

    # 5. Hand-Pixelled Navy Gold-Trimmed Academy Coat + Crimson Collar Scarf
    c.stamp_matrix(TORSO_ROWS, torso_ox, torso_oy, lean_x=torso_lean)

    # 6. Fluttering Crimson Scarf Tails behind neck
    c.draw_scarf_tails(neck_x - 4, neck_y + 1, -1.0, scarf_wave)

    # 7. Hand-Pixelled 16x13 Expressive JRPG Head (Hair + Golden Star Hairpin + Eyes!)
    head_mat = (
        HEAD_ROWS_BLINK
        if face_expr == "blink"
        else HEAD_ROWS_FOCUS
        if face_expr == "focus"
        else HEAD_ROWS_NORMAL
    )
    head_ox = int(round(neck_x - 8.5 + head_dx))
    head_oy = int(round(neck_y - 12.2 + head_dy))
    c.stamp_matrix(head_mat, head_ox, head_oy, lean_x=0.0)

    # 8. Held Glowing Arcane Broadsword (tucked cleanly behind gloved fingers!)
    if show_sword:
        c.draw_sword(fhx, fhy, sword_angle, length=sword_len, gold_powered=sword_gold)

    # 9. Near Arm (Front Sleeve + Gold Cuff + Leather Glove)
    c.draw_arm(f_sh_x, sh_y, fex, fey, fhx, fhy, front=True)

    # Snapshot pure character mask BEFORE painting additive/glowing pixel VFX (smears, orbs, speed lines)
    char_mask = c.buf[:, :, 3] > 0

    # Apply crisp 1px outer espresso-indigo outline strictly around the character + sword!
    c.apply_outer_outline()

    # 10. Crisp Pixel-Art Motion VFX Layer (NO heavy dark outline around glowing energy smears!)
    if smear is not None:
        scx, scy, ro, ri, a0, a1, is_gold = smear
        c.draw_pixel_smear_arc(hip_x + scx, hip_y + scy, ro, ri, a0, a1, gold=is_gold, sparks=6)

    if lance_flash is not None:
        lx0, ly0, llen = lance_flash
        cx0, cy0 = fhx + lx0, fhy + ly0
        for s in range(int(llen)):
            x = int(round(cx0 + s))
            y = int(round(cy0))
            c.px(x, y, "cw")
            if s < llen * 0.78:
                c.px(x, y - 1, "g3")
                c.px(x, y + 1, "g2")
            if s < llen * 0.42:
                c.px(x, y - 2, "g2")
                c.px(x, y + 2, "g1")

    if cast_orb is not None:
        ox, oy, rad = cast_orb
        cx0, cy0 = int(round(hip_x + ox)), int(round(hip_y + oy))
        for dy in range(-int(rad) - 1, int(rad) + 2):
            for dx in range(-int(rad) - 1, int(rad) + 2):
                d = math.hypot(dx, dy)
                if d <= rad * 0.45:
                    c.px(cx0 + dx, cy0 + dy, "cw")
                elif d <= rad * 0.78:
                    c.px(cx0 + dx, cy0 + dy, "c3")
                elif d <= rad:
                    if (dx + dy) % 2 == 0:
                        c.px(cx0 + dx, cy0 + dy, "c2")
        # 4-point star sparkle rays
        for d in range(int(rad) + 1, int(rad) + 4):
            c.px(cx0 + d, cy0, "g3")
            c.px(cx0 - d, cy0, "g3")
            c.px(cx0, cy0 + d, "g3")
            c.px(cx0, cy0 - d, "g3")

    if dash_lines:
        for ly, lx0, llen, col in [
            (hip_y - 16, hip_x - 24, 15, "c3"),
            (hip_y - 7, hip_x - 29, 19, "cw"),
            (hip_y + 2, hip_x - 25, 16, "c2"),
            (hip_y + 9, hip_x - 21, 12, "c1"),
        ]:
            for s in range(llen):
                if s < 4 and s % 2 == 1:
                    continue
                c.px(int(round(lx0 + s)), int(round(ly)), col)

    _ = char_mask
    return c.to_image()


def build_all_hero_pixel_frames() -> dict[str, Image.Image]:
    """Builds all 34 hand-crafted 3-head-tall JRPG pixel frames for the Protagonist!"""
    frames: dict[str, Image.Image] = {}

    # ==================== 1. TOWN IDLE (4 frames: chest breath, scarf breeze, eye blink!) ====================
    idle_cfg = [
        (0.0, 0.0, "normal", [(-6, 5), (-11, 13), (-14, 21)], 0.0, 0.04, -0.26),
        (0.0, -0.8, "normal", [(-7, 5), (-12, 12), (-16, 20)], 1.2, 0.02, -0.32),
        (0.0, -1.0, "normal", [(-6, 6), (-12, 13), (-15, 21)], 2.4, 0.06, -0.30),
        (0.0, -0.2, "blink", [(-5, 5), (-10, 13), (-13, 21)], 3.6, 0.04, -0.26),
    ]
    for i, (dx, dy, expr, cape, sw, sh, el) in enumerate(idle_cfg):
        frames[f"hero_idle_{i}"] = render_hero_frame(
            hip_dx=dx,
            hip_dy=dy,
            head_dy=dy * 0.5,
            face_expr=expr,
            f_sh=sh,
            f_el=el,
            b_sh=-sh,
            b_el=el + 0.04,
            cape_pts=cape,
            scarf_wave=sw,
        )

    # ==================== 2. 8-FRAME SEA-OF-STARS ATHLETIC RUN CYCLE ====================
    # Full 8-frame sinusoidal/asymmetric human sprint:
    #   0: R-Contact | 1: R-Down/Pass | 2: R-Pushoff | 3: R-Aerial
    #   4: L-Contact | 5: L-Down/Pass | 6: L-Pushoff | 7: L-Aerial
    run_table = [
        # (hip_dy, lean, head_dy, f_th, f_kn, b_th, b_kn, f_sh, f_el, b_sh, b_el, cape_y_wave)
        (0.8, 0.14, 0.4, -0.78, 0.12, 0.72, 0.72, 0.74, -1.15, -0.76, -1.48, 0.0),
        (1.6, 0.16, 1.0, -0.28, 0.18, 0.22, 1.15, 0.34, -1.25, -0.32, -1.35, 1.4),
        (-0.8, 0.18, 0.2, 0.36, 0.22, -0.44, 0.85, -0.32, -1.38, 0.36, -1.22, 2.2),
        (-2.2, 0.16, -0.8, 0.76, 0.68, -0.78, 0.18, -0.76, -1.48, 0.74, -1.15, 1.0),
        (0.8, 0.14, 0.4, 0.72, 0.72, -0.78, 0.12, -0.76, -1.48, 0.74, -1.15, -0.6),
        (1.6, 0.16, 1.0, 0.22, 1.15, -0.28, 0.18, -0.32, -1.35, 0.34, -1.25, -1.6),
        (-0.8, 0.18, 0.2, -0.44, 0.85, 0.36, 0.22, 0.36, -1.22, -0.32, -1.38, -1.2),
        (-2.2, 0.16, -0.8, -0.78, 0.18, 0.76, 0.68, 0.74, -1.15, -0.76, -1.48, 0.4),
    ]
    for i, (hdy, lean, heady, fth, fkn, bth, bkn, fsh, fel, bsh, bel, cw) in enumerate(run_table):
        ang = (i / 8.0) * math.pi * 2
        cape = [
            (-8, 1 + math.sin(ang) * 1.4),
            (-16, 2.5 + math.sin(ang - 1.1) * 2.2),
            (-24, 3.5 + cw * 1.1),
        ]
        frames[f"hero_run_{i}"] = render_hero_frame(
            hip_dy=hdy,
            torso_lean=lean,
            head_dx=0.6,
            head_dy=heady,
            f_thigh=fth,
            f_knee=fkn,
            b_thigh=bth,
            b_knee=bkn,
            f_sh=fsh,
            f_el=fel,
            b_sh=bsh,
            b_el=bel,
            cape_pts=cape,
            scarf_wave=ang,
        )
        # Dungeon Melee Sword-Run (Hero grips glowing astral broadsword cleanly while sprinting — ZERO sword pop-out!)
        frames[f"hero_run_sword_{i}"] = render_hero_frame(
            hip_dy=hdy,
            torso_lean=lean + 0.02,
            head_dx=0.6,
            head_dy=heady,
            face_expr="focus",
            f_thigh=fth,
            f_knee=fkn,
            b_thigh=bth,
            b_knee=bkn,
            f_sh=0.22 + math.sin(ang) * 0.16,
            f_el=-0.78 + math.cos(ang) * 0.08,
            b_sh=bsh,
            b_el=bel,
            cape_pts=cape,
            scarf_wave=ang,
            show_sword=True,
            sword_angle=-0.24 + math.sin(ang) * 0.12,
        )

    # ==================== 3. DUNGEON MARTIAL GUARD (4 frames: wide combat stance + glowing blade) ====================
    for i in range(4):
        ph = (i / 4.0) * math.pi * 2
        bob = math.sin(ph) * 0.9
        frames[f"hero_guard_{i}"] = render_hero_frame(
            hip_dy=1.2 + bob,
            torso_lean=0.06,
            head_dy=bob * 0.5,
            face_expr="focus",
            f_thigh=-0.26,
            f_knee=0.28,
            b_thigh=0.30,
            b_knee=0.26,
            f_sh=-0.38 + math.sin(ph) * 0.06,
            f_el=-0.92,
            b_sh=0.32,
            b_el=-0.96,
            cape_pts=[(-7, 5), (-13, 12 + bob), (-17, 19 + bob)],
            scarf_wave=ph,
            show_sword=True,
            sword_angle=-0.42 + math.sin(ph) * 0.06,
        )

    # ==================== 4. FORWARD ANIME DASH / BLINK-STEP (4 frames) ====================
    dash_cfg = [
        (2.0, 1.0, 0.26, 0.45, 0.85, 0.88, 0.95, 0.78, -0.75, True),
        (4.0, -1.5, 0.30, 0.68, 0.95, 1.02, 1.05, 0.92, -0.58, True),
        (3.5, -1.2, 0.28, 0.60, 0.90, 0.94, 0.98, 0.86, -0.65, True),
        (1.5, 0.6, 0.16, -0.35, 0.32, 0.50, 0.48, 0.42, -0.88, False),
    ]
    for i, (hdx, hdy, lean, fth, fkn, bth, bkn, fsh, fel, lines) in enumerate(dash_cfg):
        for unarmed_suffix, has_sw in [("", True), ("_u", False)]:
            frames[f"hero_dash{unarmed_suffix}_{i}"] = render_hero_frame(
                hip_dx=hdx,
                hip_dy=hdy,
                torso_lean=lean,
                head_dx=1.0,
                face_expr="focus",
                f_thigh=fth,
                f_knee=fkn,
                b_thigh=bth,
                b_knee=bkn,
                f_sh=fsh,
                f_el=fel,
                b_sh=1.08,
                b_el=-0.42,
                cape_pts=[(-10, -1), (-19, -0.5), (-28, 0.5)],
                scarf_wave=i * 1.4,
                show_sword=has_sw,
                sword_angle=0.12,
                dash_lines=lines,
            )

    # ==================== 5. COMBO 1 — OVERHEAD DIAGONAL CLEAVE (4 frames + PIXEL SMEAR!) ====================
    # f0: Coiled overhead windup -> f1: MASSIVE CYAN SMEAR CLEAVE -> f2: Low lunge impact -> f3: Guard return
    frames["hero_atk1_0"] = render_hero_frame(
        hip_dx=-3.0,
        hip_dy=2.2,
        torso_lean=-0.16,
        head_dx=-1.0,
        face_expr="focus",
        f_thigh=-0.34,
        f_knee=0.38,
        b_thigh=0.40,
        b_knee=0.44,
        f_sh=-2.28,
        f_el=-1.05,
        b_sh=-0.72,
        b_el=-1.25,
        cape_pts=[(-7, 6), (-12, 13), (-16, 18)],
        scarf_wave=0.4,
        show_sword=True,
        sword_angle=-2.55,
    )
    frames["hero_atk1_1"] = render_hero_frame(
        hip_dx=5.0,
        hip_dy=1.0,
        torso_lean=0.26,
        head_dx=1.2,
        face_expr="focus",
        f_thigh=-0.62,
        f_knee=0.22,
        b_thigh=0.62,
        b_knee=0.36,
        f_sh=-0.72,
        f_el=-0.06,
        b_sh=1.02,
        b_el=-0.58,
        cape_pts=[(-10, 0), (-19, 1), (-27, 4)],
        scarf_wave=1.8,
        show_sword=True,
        sword_angle=0.42,
        sword_len=24.0,
        smear=(4.0, -8.0, 29.0, 16.5, -2.05, 0.92, False),
    )
    frames["hero_atk1_2"] = render_hero_frame(
        hip_dx=6.0,
        hip_dy=1.8,
        torso_lean=0.28,
        head_dx=1.4,
        face_expr="focus",
        f_thigh=-0.64,
        f_knee=0.28,
        b_thigh=0.66,
        b_knee=0.42,
        f_sh=-0.22,
        f_el=-0.08,
        b_sh=1.10,
        b_el=-0.52,
        cape_pts=[(-10, 2), (-18, 5), (-25, 9)],
        scarf_wave=2.6,
        show_sword=True,
        sword_angle=1.08,
        smear=(4.0, -8.0, 28.0, 22.0, -0.55, 1.08, False),
    )
    frames["hero_atk1_3"] = render_hero_frame(
        hip_dx=2.0,
        hip_dy=1.2,
        torso_lean=0.10,
        face_expr="focus",
        f_thigh=-0.38,
        f_knee=0.28,
        b_thigh=0.42,
        b_knee=0.30,
        f_sh=-0.42,
        f_el=-0.76,
        b_sh=0.48,
        b_el=-0.88,
        cape_pts=[(-8, 4), (-14, 10), (-19, 16)],
        scarf_wave=3.2,
        show_sword=True,
        sword_angle=-0.12,
    )

    # ==================== 6. COMBO 2 — RISING BACKHAND UPPERCUT (4 frames + AERIAL HOP!) ====================
    frames["hero_atk2_0"] = render_hero_frame(
        hip_dx=-2.0,
        hip_dy=3.2,
        torso_lean=0.22,
        face_expr="focus",
        f_thigh=-0.42,
        f_knee=0.52,
        b_thigh=0.46,
        b_knee=0.54,
        f_sh=0.24,
        f_el=-0.65,
        b_sh=0.88,
        b_el=-0.72,
        cape_pts=[(-7, 5), (-13, 12), (-18, 17)],
        scarf_wave=0.6,
        show_sword=True,
        sword_angle=1.72,
    )
    frames["hero_atk2_1"] = render_hero_frame(
        hip_dx=4.5,
        hip_dy=-4.2,  # Leaps +4 native px (=8 screen px!) skyward into the rising uppercut!
        torso_lean=-0.18,
        head_dy=-0.8,
        face_expr="focus",
        f_thigh=-0.48,
        f_knee=0.18,
        b_thigh=0.56,
        b_knee=0.58,
        f_sh=-2.35,
        f_el=-0.08,
        b_sh=-0.85,
        b_el=-1.10,
        cape_pts=[(-8, 5), (-16, 12), (-23, 19)],
        scarf_wave=2.0,
        show_sword=True,
        sword_angle=-1.12,
        sword_len=24.0,
        smear=(4.0, -9.0, 29.0, 16.5, 1.15, -1.78, False),
    )
    frames["hero_atk2_2"] = render_hero_frame(
        hip_dx=4.0,
        hip_dy=-2.4,
        torso_lean=-0.14,
        face_expr="focus",
        f_thigh=-0.38,
        f_knee=0.22,
        b_thigh=0.44,
        b_knee=0.40,
        f_sh=-2.55,
        f_el=-0.24,
        b_sh=-0.62,
        b_el=-1.05,
        cape_pts=[(-8, 6), (-15, 13), (-21, 20)],
        scarf_wave=2.8,
        show_sword=True,
        sword_angle=-1.68,
        smear=(4.0, -9.0, 28.0, 22.0, -0.35, -1.85, False),
    )
    frames["hero_atk2_3"] = render_hero_frame(
        hip_dx=1.5,
        hip_dy=2.0,  # Soft landing cushion!
        torso_lean=0.06,
        face_expr="focus",
        f_thigh=-0.32,
        f_knee=0.38,
        b_thigh=0.36,
        b_knee=0.36,
        f_sh=-0.62,
        f_el=-0.85,
        b_sh=0.25,
        b_el=-0.92,
        cape_pts=[(-7, 5), (-13, 12), (-17, 19)],
        scarf_wave=3.6,
        show_sword=True,
        sword_angle=-0.48,
    )

    # ==================== 7. COMBO 3 — HEAVY GILDED IAIDO FINISHER (4 frames + GOLDEN LANCE SMEAR!) ====================
    frames["hero_atk3_0"] = render_hero_frame(
        hip_dx=-4.5,
        hip_dy=3.4,
        torso_lean=-0.18,
        head_dx=-1.0,
        face_expr="focus",
        f_thigh=-0.48,
        f_knee=0.52,
        b_thigh=0.52,
        b_knee=0.56,
        f_sh=0.98,
        f_el=-1.52,
        b_sh=-0.92,
        b_el=-0.52,
        cape_pts=[(-8, 4), (-15, 9), (-21, 14)],
        scarf_wave=0.2,
        show_sword=True,
        sword_angle=0.14,
        sword_gold=True,
        cast_orb=(-4.5, -2.5, 3.0),
    )
    frames["hero_atk3_1"] = render_hero_frame(
        hip_dx=8.0,
        hip_dy=1.2,
        torso_lean=0.30,
        head_dx=1.5,
        face_expr="focus",
        f_thigh=-0.78,
        f_knee=0.18,
        b_thigh=0.80,
        b_knee=0.28,
        f_sh=-1.55,
        f_el=0.0,  # Full straight-arm lance punch!
        b_sh=1.22,
        b_el=-0.32,
        cape_pts=[(-11, -1), (-21, -0.5), (-30, 1.5)],
        scarf_wave=1.6,
        show_sword=True,
        sword_angle=0.0,
        sword_len=25.5,
        sword_gold=True,
        smear=(4.0, -7.0, 31.0, 17.5, -1.85, 1.15, True),
        lance_flash=(3.0, 0.0, 30.0),
    )
    frames["hero_atk3_2"] = render_hero_frame(
        hip_dx=7.5,
        hip_dy=1.6,
        torso_lean=0.26,
        head_dx=1.2,
        face_expr="focus",
        f_thigh=-0.74,
        f_knee=0.22,
        b_thigh=0.76,
        b_knee=0.32,
        f_sh=-1.48,
        f_el=-0.06,
        b_sh=1.12,
        b_el=-0.40,
        cape_pts=[(-10, 1), (-19, 3), (-27, 6)],
        scarf_wave=2.4,
        show_sword=True,
        sword_angle=0.0,
        sword_len=24.0,
        sword_gold=True,
        lance_flash=(6.0, 0.0, 22.0),
    )
    frames["hero_atk3_3"] = render_hero_frame(
        hip_dx=2.5,
        hip_dy=1.4,
        torso_lean=0.10,
        face_expr="focus",
        f_thigh=-0.38,
        f_knee=0.28,
        b_thigh=0.40,
        b_knee=0.30,
        f_sh=-0.52,
        f_el=-0.82,
        b_sh=0.40,
        b_el=-0.90,
        cape_pts=[(-8, 4), (-14, 11), (-19, 17)],
        scarf_wave=3.4,
        show_sword=True,
        sword_angle=-0.32,
    )

    # ==================== 8. ARCANE SKILL CAST (3 frames: skyward sword + pulsing starlight rune!) ====================
    for i, (rad, sway) in enumerate([(3.6, 0.0), (5.2, 1.2), (4.2, 2.4)]):
        frames[f"hero_cast_{i}"] = render_hero_frame(
            hip_dy=-1.0 - (i % 2) * 0.8,
            torso_lean=-0.14,
            head_dy=-0.6,
            face_expr="focus",
            f_thigh=-0.30,
            f_knee=0.26,
            b_thigh=0.34,
            b_knee=0.28,
            f_sh=-2.55,
            f_el=-0.20,
            b_sh=-1.45,
            b_el=-0.18,
            cape_pts=[(-9, 2), (-17, 3 + math.sin(sway) * 2.0), (-25, 1 + math.cos(sway) * 2.2)],
            scarf_wave=sway,
            show_sword=True,
            sword_angle=-1.52,
            sword_gold=(i == 1),
            cast_orb=(12.0, -9.0, rad),
        )

    # ==================== 9. HURT FLINCH (2 frames) ====================
    for i in range(2):
        frames[f"hero_hurt_{i}"] = render_hero_frame(
            hip_dx=-3.0 + i * 1.2,
            hip_dy=1.6,
            torso_lean=-0.20 + i * 0.06,
            head_dx=-1.2,
            face_expr="blink",
            f_thigh=-0.24,
            f_knee=0.32,
            b_thigh=0.42,
            b_knee=0.40,
            f_sh=-0.65,
            f_el=-1.15,
            b_sh=0.72,
            b_el=-0.85,
            cape_pts=[(-5, 4), (-10, 10), (-14, 16)],
            scarf_wave=i * 1.5,
            show_sword=False,
        )

    return frames


def save_4x_proof_sheet(frames: dict[str, Image.Image], out_path: str) -> None:
    rows_spec = [
        ("IDLE (4f)", [f"hero_idle_{i}" for i in range(4)]),
        ("RUN (8f)", [f"hero_run_{i}" for i in range(8)]),
        ("GUARD + DASH", [f"hero_guard_{i}" for i in range(4)] + [f"hero_dash_{i}" for i in range(4)]),
        ("COMBO 1 + 2", [f"hero_atk1_{i}" for i in range(4)] + [f"hero_atk2_{i}" for i in range(4)]),
        ("COMBO 3 + CAST + HURT", [f"hero_atk3_{i}" for i in range(4)] + [f"hero_cast_{i}" for i in range(3)] + ["hero_hurt_0"]),
    ]
    scale = 3
    cw, ch = FW * scale, FH * scale
    W = cw * 8
    H = ch * len(rows_spec)
    sheet = Image.new("RGBA", (W, H), (30, 22, 20, 255))
    arr = np.array(sheet)
    yy, xx = np.indices((H, W))
    arr[((xx // 16) + (yy // 16)) % 2 == 0] = [40, 30, 27, 255]
    sheet = Image.fromarray(arr)
    dr = ImageDraw.Draw(sheet)

    for r_idx, (title, keys) in enumerate(rows_spec):
        gy = r_idx * ch
        for c_idx, k in enumerate(keys):
            gx = c_idx * cw
            im = frames[k].resize((cw, ch), Image.Resampling.NEAREST)
            sheet.alpha_composite(im, (gx, gy))
            # Ground baseline indicator
            fy = gy + FOOT_Y * scale
            dr.line([(gx + 10, fy), (gx + cw - 10, fy)], fill=(180, 140, 80, 90), width=1)
            dr.rectangle([gx, gy, gx + cw - 1, gy + ch - 1], outline=(70, 52, 42, 255), width=1)
        dr.rectangle([0, gy, 190, gy + 20], fill=(18, 12, 10, 220))
        dr.text((6, gy + 4), title, fill=(246, 220, 141, 255))

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    sheet.save(out_path)
    print(f"[HERO PIXEL PROOF] Saved {len(frames)} frames (3x nearest) -> {out_path} ({W}x{H})")


if __name__ == "__main__":
    fr = build_all_hero_pixel_frames()
    proof_path = r"C:\Users\28324\.gemini\antigravity\brain\8ecbbe76-7e8e-4cad-9418-1804160a5e4c\scratch\pixel_hero_proof_3x.png"
    save_4x_proof_sheet(fr, proof_path)
