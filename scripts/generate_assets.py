"""
High-Craft Pixel Art Asset Compiler (Refined Pass 2)
Sculpted 32x32 characters/props, 64x64 detailed multi-part Bosses, and 32x18 evolving weapons
with hue-shifted 4-tone color ramps, internal dark crease shading, and crisp 1px dark outlines.
"""
import math
import os
from PIL import Image

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "assets", "sprites")
os.makedirs(OUT_DIR, exist_ok=True)

OUTLINE = (20, 14, 34, 255)
INNER = (34, 22, 52, 255)


def hex_rgba(h: str, a: int = 255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


class PixelCanvas:
    def __init__(self, w: int, h: int):
        self.w = w
        self.h = h
        self.img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.px = self.img.load()

    def set(self, x: int, y: int, col):
        if 0 <= x < self.w and 0 <= y < self.h:
            if col[3] == 255:
                self.px[x, y] = col
            elif col[3] == 0:
                self.px[x, y] = (0, 0, 0, 0)
            else:
                bg = self.px[x, y]
                if bg[3] == 0:
                    self.px[x, y] = col
                else:
                    a = col[3] / 255.0
                    inv = 1.0 - a
                    self.px[x, y] = (
                        int(col[0] * a + bg[0] * inv),
                        int(col[1] * a + bg[1] * inv),
                        int(col[2] * a + bg[2] * inv),
                        min(255, int(col[3] + bg[3] * inv)),
                    )

    def rect(self, x0: int, y0: int, w: int, h: int, col):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, col)

    def poly(self, pts, col):
        min_x = max(0, int(min(p[0] for p in pts)))
        max_x = min(self.w - 1, int(max(p[0] for p in pts)))
        min_y = max(0, int(min(p[1] for p in pts)))
        max_y = min(self.h - 1, int(max(p[1] for p in pts)))
        n = len(pts)
        for y in range(min_y, max_y + 1):
            for x in range(min_x, max_x + 1):
                inside = False
                px, py = x + 0.5, y + 0.5
                j = n - 1
                for i in range(n):
                    xi, yi = pts[i]
                    xj, yj = pts[j]
                    if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi + 1e-9) + xi):
                        inside = not inside
                    j = i
                if inside:
                    self.set(x, y, col)

    def shaded_poly(self, pts, ramp):
        min_x = max(0, int(min(p[0] for p in pts)))
        max_x = min(self.w - 1, int(max(p[0] for p in pts)))
        min_y = max(0, int(min(p[1] for p in pts)))
        max_y = min(self.h - 1, int(max(p[1] for p in pts)))
        cx = (min_x + max_x) / 2.0
        cy = (min_y + max_y) / 2.0
        rx = max(1.0, (max_x - min_x) / 2.0)
        ry = max(1.0, (max_y - min_y) / 2.0)
        n = len(pts)
        for y in range(min_y, max_y + 1):
            for x in range(min_x, max_x + 1):
                inside = False
                px, py = x + 0.5, y + 0.5
                j = n - 1
                for i in range(n):
                    xi, yi = pts[i]
                    xj, yj = pts[j]
                    if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi + 1e-9) + xi):
                        inside = not inside
                    j = i
                if inside:
                    lum = -((x - cx) / rx * 0.45 + (y - cy) / ry * 0.65)
                    col = ramp[0] if lum > 0.52 else ramp[1] if lum > 0.08 else ramp[2] if lum > -0.35 else ramp[3]
                    self.set(x, y, col)

    def ellipse(self, cx: float, cy: float, rx: float, ry: float, col):
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                nx = (x + 0.5 - cx) / max(0.5, rx)
                ny = (y + 0.5 - cy) / max(0.5, ry)
                if nx * nx + ny * ny <= 1.0:
                    self.set(x, y, col)

    def shaded_ellipse(self, cx: float, cy: float, rx: float, ry: float, ramp):
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                nx = (x + 0.5 - cx) / max(0.5, rx)
                ny = (y + 0.5 - cy) / max(0.5, ry)
                d2 = nx * nx + ny * ny
                if d2 <= 1.0:
                    lum = -(nx * 0.55 + ny * 0.65)
                    if lum > 0.55 and d2 < 0.72:
                        col = ramp[0]
                    elif lum > 0.12:
                        col = ramp[1]
                    elif lum > -0.35:
                        col = ramp[2]
                    else:
                        col = ramp[3]
                    self.set(x, y, col)

    def shaded_box(self, x0: int, y0: int, w: int, h: int, ramp):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                if y == y0 or x == x0:
                    col = ramp[0]
                elif y == y0 + h - 1 or x == x0 + w - 1:
                    col = ramp[3]
                elif y <= y0 + h // 3:
                    col = ramp[1]
                else:
                    col = ramp[2]
                self.set(x, y, col)

    def line(self, x0: int, y0: int, x1: int, y1: int, col, thickness: int = 1):
        steps = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(steps + 1):
            t = i / steps
            x = int(round(x0 + (x1 - x0) * t))
            y = int(round(y0 + (y1 - y0) * t))
            if thickness <= 1:
                self.set(x, y, col)
            else:
                self.ellipse(x, y, thickness * 0.5, thickness * 0.5, col)

    def add_outline(self, outline_col=OUTLINE):
        src = self.img.copy().load()
        for y in range(self.h):
            for x in range(self.w):
                if src[x, y][3] != 0:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < self.w and 0 <= ny < self.h and src[nx, ny][3] > 180:
                        self.px[x, y] = outline_col
                        break

    def save(self, name: str):
        path = os.path.join(OUT_DIR, f"{name}.png")
        self.img.save(path)
        return self.img


RAMP_STEEL = [hex_rgba("#ffffff"), hex_rgba("#d8e6fa"), hex_rgba("#94aac9"), hex_rgba("#4b5a7a")]
RAMP_IRON = [hex_rgba("#adbcd4"), hex_rgba("#7686a3"), hex_rgba("#4a556e"), hex_rgba("#292f42")]
RAMP_GOLD = [hex_rgba("#fff9c4"), hex_rgba("#ffdf59"), hex_rgba("#e69b24"), hex_rgba("#965014")]
RAMP_CRIMSON = [hex_rgba("#ff9aa2"), hex_rgba("#f0354b"), hex_rgba("#b81832"), hex_rgba("#690d24")]
RAMP_NAVY = [hex_rgba("#7ba4e8"), hex_rgba("#4269b5"), hex_rgba("#294178"), hex_rgba("#18254a")]
RAMP_LEATHER = [hex_rgba("#d69b67"), hex_rgba("#a86a3d"), hex_rgba("#754324"), hex_rgba("#452313")]
RAMP_SLIME = [hex_rgba("#d8ffbf"), hex_rgba("#70ff84"), hex_rgba("#27cf5c"), hex_rgba("#117a43")]
RAMP_GOBLIN = [hex_rgba("#b8f576"), hex_rgba("#6fd448"), hex_rgba("#3e9c2c"), hex_rgba("#20591e")]
RAMP_BONE = [hex_rgba("#ffffff"), hex_rgba("#eef2fa"), hex_rgba("#b8c3d9"), hex_rgba("#6d7996")]
RAMP_FIRE = [hex_rgba("#fffbe0"), hex_rgba("#ffdf4d"), hex_rgba("#ff6a24"), hex_rgba("#b81d24")]
RAMP_VOID = [hex_rgba("#e4b8ff"), hex_rgba("#a04df0"), hex_rgba("#6023ab"), hex_rgba("#311061")]
RAMP_FUR = [hex_rgba("#d48b5c"), hex_rgba("#9e5630"), hex_rgba("#693319"), hex_rgba("#3b1a0e")]
RAMP_STONE = [hex_rgba("#c4cce0"), hex_rgba("#8e99b5"), hex_rgba("#5c6682"), hex_rgba("#333a4f")]
RAMP_CYAN = [hex_rgba("#ffffff"), hex_rgba("#91fbff"), hex_rgba("#2de0f5"), hex_rgba("#1484ab")]


def build_knight(frame: int):
    c = PixelCanvas(32, 32)
    bob = 1 if frame == 1 else 0
    leg_l = 1 if frame == 1 else 0
    leg_r = 0 if frame == 1 else 1

    # Billowing crimson cape
    c.shaded_poly([(8, 18 + bob), (24, 18 + bob), (26, 26 + bob), (21, 28 + bob), (11, 28 + bob), (6, 26 + bob)], RAMP_CRIMSON)
    # Armored Boots
    c.shaded_box(10, 25 - leg_l, 5, 5, RAMP_STEEL)
    c.shaded_box(17, 25 - leg_r, 5, 5, RAMP_STEEL)
    c.rect(10, 29 - leg_l, 5, 1, INNER)
    c.rect(17, 29 - leg_r, 5, 1, INNER)
    # Royal Navy Tunic + Steel Breastplate + Gold Belt
    c.shaded_box(10, 18 + bob, 12, 8, RAMP_NAVY)
    c.shaded_box(11, 17 + bob, 10, 6, RAMP_STEEL)
    c.rect(10, 22 + bob, 12, 2, RAMP_GOLD[2])
    c.rect(14, 21 + bob, 4, 3, RAMP_GOLD[0])
    # Shoulder Pauldrons
    c.shaded_ellipse(9, 19 + bob, 3.2, 2.8, RAMP_STEEL)
    c.shaded_ellipse(23, 19 + bob, 3.2, 2.8, RAMP_STEEL)
    c.set(8, 18 + bob, RAMP_GOLD[1])
    c.set(23, 18 + bob, RAMP_GOLD[1])
    # Neck shadow crease
    c.rect(11, 17 + bob, 10, 1, INNER)
    # Flowing Crimson Feather Plume
    pdx = 1 if frame == 1 else 0
    c.shaded_poly([(12 + pdx, 8 + bob), (15 + pdx, 3 + bob), (21 + pdx, 4 + bob), (20 + pdx, 8 + bob)], RAMP_CRIMSON)
    c.set(15 + pdx, 4 + bob, RAMP_CRIMSON[0])
    # Sculpted Chibi Knight Helmet
    c.shaded_ellipse(16, 12.5 + bob, 7.5, 6.0, RAMP_STEEL)
    c.rect(15, 7 + bob, 2, 4, RAMP_GOLD[1])
    c.set(15, 7 + bob, RAMP_GOLD[0])
    c.rect(11, 9 + bob, 4, 1, RAMP_STEEL[0])
    # Dark Visor + Glowing Amber Eyes
    c.rect(10, 12 + bob, 12, 4, OUTLINE)
    c.rect(11, 13 + bob, 3, 2, RAMP_GOLD[1])
    c.set(11, 13 + bob, RAMP_GOLD[0])
    c.rect(18, 13 + bob, 3, 2, RAMP_GOLD[1])
    c.set(18, 13 + bob, RAMP_GOLD[0])
    c.rect(12, 16 + bob, 8, 1, RAMP_STEEL[2])
    c.add_outline()
    return c.save(f"knight_{frame}")


def build_slime(frame: int):
    c = PixelCanvas(32, 32)
    rx = 11.5 if frame == 1 else 10.0
    ry = 7.4 if frame == 1 else 9.0
    cy = 21.5 if frame == 1 else 19.5
    c.shaded_ellipse(16, cy, rx, ry, RAMP_SLIME)
    c.ellipse(16, cy + 1.5, rx * 0.55, ry * 0.45, hex_rgba("#1aa84b", 180))
    c.ellipse(11.5, cy - ry * 0.45, 2.8, 1.8, hex_rgba("#ffffff"))
    c.set(9, int(cy - ry * 0.12), hex_rgba("#e8ffd6"))
    c.ellipse(21, cy + 2, 1.6, 1.6, hex_rgba("#a8ff99", 180))
    c.rect(11, int(cy) - 1, 3, 4, OUTLINE)
    c.rect(18, int(cy) - 1, 3, 4, OUTLINE)
    c.set(11, int(cy) - 1, hex_rgba("#ffffff"))
    c.set(18, int(cy) - 1, hex_rgba("#ffffff"))
    c.add_outline()
    return c.save(f"slime_{frame}")


def build_goblin(frame: int):
    c = PixelCanvas(32, 32)
    bob = 1 if frame == 1 else 0
    c.shaded_box(11, 25 - bob, 4, 4, RAMP_LEATHER)
    c.shaded_box(17, 25 + bob - 1, 4, 4, RAMP_LEATHER)
    c.shaded_box(10, 17 + bob, 12, 9, RAMP_LEATHER)
    c.rect(15, 17 + bob, 2, 8, INNER)
    c.rect(10, 22 + bob, 12, 2, RAMP_GOLD[2])
    c.line(5, 11 + bob, 10, 13 + bob, RAMP_GOBLIN[1], 3)
    c.line(27, 11 + bob, 22, 13 + bob, RAMP_GOBLIN[2], 3)
    c.shaded_ellipse(16, 13 + bob, 6.5, 5.5, RAMP_GOBLIN)
    c.rect(10, 8 + bob, 12, 3, RAMP_CRIMSON[1])
    c.rect(10, 8 + bob, 12, 1, RAMP_CRIMSON[0])
    c.line(22, 9 + bob, 26, 11 + frame, RAMP_CRIMSON[2], 2)
    c.rect(12, 12 + bob, 3, 2, RAMP_GOLD[0])
    c.rect(17, 12 + bob, 3, 2, RAMP_GOLD[0])
    c.set(13, 13 + bob, OUTLINE)
    c.set(18, 13 + bob, OUTLINE)
    c.rect(14, 16 + bob, 4, 1, RAMP_BONE[0])
    c.shaded_box(21, 19 + bob, 6, 3, RAMP_LEATHER)
    c.rect(24, 17 + bob, 2, 7, RAMP_STEEL[1])
    c.add_outline()
    return c.save(f"goblin_{frame}")


def build_skeleton(frame: int):
    c = PixelCanvas(32, 32)
    bob = 1 if frame == 1 else 0
    c.rect(12, 24 - bob, 3, 6, RAMP_BONE[2])
    c.rect(17, 24 + bob - 1, 3, 6, RAMP_BONE[2])
    c.shaded_box(11, 17 + bob, 10, 8, RAMP_BONE)
    for ry in (19, 21, 23):
        c.rect(12, ry + bob, 3, 1, INNER)
        c.rect(17, ry + bob, 3, 1, INNER)
    c.shaded_ellipse(16, 11 + bob, 6.8, 5.5, RAMP_BONE)
    c.rect(12, 15 + bob, 8, 3, RAMP_BONE[1])
    for tx in (13, 15, 17, 19):
        c.set(tx, 17 + bob, INNER)
    c.rect(11, 11 + bob, 3, 3, OUTLINE)
    c.rect(18, 11 + bob, 3, 3, OUTLINE)
    c.set(12, 12 + bob, hex_rgba("#ff3859"))
    c.set(19, 12 + bob, hex_rgba("#ff3859"))
    c.shaded_ellipse(8, 20 + bob, 4.5, 5.0, RAMP_STEEL)
    c.shaded_ellipse(8, 20 + bob, 1.8, 1.8, RAMP_GOLD)
    c.line(23, 21 + bob, 27, 12 + bob, RAMP_STEEL[1], 2)
    c.set(27, 12 + bob, RAMP_STEEL[0])
    c.rect(21, 20 + bob, 5, 2, RAMP_GOLD[1])
    c.add_outline()
    return c.save(f"skeleton_{frame}")


def build_imp(frame: int):
    c = PixelCanvas(32, 32)
    bob = 1 if frame == 1 else 0
    # Blazing flame hair
    c.shaded_poly([(11, 11 + bob), (16, 3 + bob - frame), (21, 11 + bob)], RAMP_FIRE)
    c.shaded_poly([(9, 12 + bob), (12, 5 + frame), (15, 12 + bob)], RAMP_FIRE)
    c.shaded_poly([(17, 12 + bob), (20, 6 - frame), (23, 12 + bob)], RAMP_FIRE)
    # Stubby claws
    c.shaded_box(10, 25 - bob, 4, 4, RAMP_CRIMSON)
    c.shaded_box(18, 25 + bob - 1, 4, 4, RAMP_CRIMSON)
    # Fiery crimson demon body with glowing molten bomb belly
    c.shaded_ellipse(16, 21 + bob, 8.2, 6.8, RAMP_CRIMSON)
    c.shaded_ellipse(16, 22 + bob, 4.4, 3.6, RAMP_FIRE)
    # Curved Obsidian Horns
    c.line(10, 12 + bob, 6, 7 + bob, RAMP_IRON[2], 3)
    c.line(22, 12 + bob, 26, 7 + bob, RAMP_IRON[2], 3)
    # Sculpted Demon Head + Wicked Yellow Eyes + Fang Grin!
    c.shaded_ellipse(16, 14 + bob, 6.8, 5.2, RAMP_CRIMSON)
    c.rect(11, 13 + bob, 3, 3, OUTLINE)
    c.rect(18, 13 + bob, 3, 3, OUTLINE)
    c.rect(12, 13 + bob, 2, 2, RAMP_FIRE[0])
    c.rect(18, 13 + bob, 2, 2, RAMP_FIRE[0])
    c.rect(13, 17 + bob, 6, 1, RAMP_FIRE[1])
    c.add_outline()
    return c.save(f"imp_{frame}")


def build_mage(frame: int):
    c = PixelCanvas(32, 32)
    bob = -1 if frame == 1 else 1
    c.shaded_poly([(11, 15 + bob), (21, 15 + bob), (25, 29 + bob), (7, 29 + bob)], RAMP_VOID)
    c.rect(14, 16 + bob, 4, 13, RAMP_GOLD[2])
    c.rect(15, 16 + bob, 2, 13, RAMP_GOLD[0])
    c.shaded_ellipse(16, 13 + bob, 7.0, 5.8, RAMP_VOID)
    c.ellipse(16, 14 + bob, 4.6, 3.4, OUTLINE)
    c.shaded_poly([(10, 10 + bob), (16, 2 + bob), (22, 10 + bob)], RAMP_VOID)
    c.rect(13, 13 + bob, 2, 2, hex_rgba("#ff5ce6"))
    c.rect(17, 13 + bob, 2, 2, hex_rgba("#ff5ce6"))
    c.shaded_ellipse(26, 16 - bob, 3.2, 3.2, RAMP_CYAN)
    c.add_outline()
    return c.save(f"mage_{frame}")


def build_minotaur(frame: int):
    c = PixelCanvas(36, 36)
    bob = 1 if frame == 1 else 0
    # Heavy hooves
    c.shaded_box(11, 28 - bob, 5, 5, RAMP_IRON)
    c.shaded_box(20, 28 + bob - 1, 5, 5, RAMP_IRON)
    # Broad muscular trapezoid torso
    c.shaded_poly([(8, 17 + bob), (28, 17 + bob), (25, 29 + bob), (11, 29 + bob)], RAMP_FUR)
    # Iron chest belt + gold buckle
    c.rect(11, 24 + bob, 14, 3, RAMP_IRON[2])
    c.shaded_box(16, 23 + bob, 4, 4, RAMP_GOLD)
    # Spiked Shoulder Pauldrons
    c.shaded_ellipse(8, 19 + bob, 4.2, 3.4, RAMP_IRON)
    c.shaded_ellipse(28, 19 + bob, 4.2, 3.4, RAMP_IRON)
    # Double-bladed War Axe on right!
    c.line(29, 10 + bob, 29, 29 + bob, RAMP_LEATHER[1], 2)
    c.shaded_poly([(25, 10 + bob), (34, 8 + bob), (34, 17 + bob), (25, 15 + bob)], RAMP_STEEL)
    # Giant Curved Ivory Horns
    c.line(12, 10 + bob, 4, 7 + bob, RAMP_BONE[1], 3)
    c.line(4, 7 + bob, 6, 3 + bob, RAMP_BONE[0], 2)
    c.line(24, 10 + bob, 32, 7 + bob, RAMP_BONE[1], 3)
    c.line(32, 7 + bob, 30, 3 + bob, RAMP_BONE[0], 2)
    # Bull Head + Muzzle + Glowing Eyes + Gold Nose Ring
    c.shaded_ellipse(18, 13 + bob, 6.8, 5.8, RAMP_FUR)
    c.rect(13, 18 + bob, 10, 1, INNER)
    c.shaded_ellipse(18, 16 + bob, 4.6, 3.0, RAMP_LEATHER)
    c.rect(13, 11 + bob, 3, 2, hex_rgba("#ff2e3d"))
    c.rect(20, 11 + bob, 3, 2, hex_rgba("#ff2e3d"))
    c.ellipse(18, 18 + bob, 2.3, 1.8, RAMP_GOLD[0])
    c.set(18, 17 + bob, RAMP_LEATHER[3])
    c.add_outline()
    return c.save(f"minotaur_{frame}")


def build_boss_cannon(frame: int):
    """Armored Goblin Cannon King riding a heavy riveted iron siege chariot."""
    c = PixelCanvas(64, 64)
    bob = 1 if frame == 1 else 0

    # Spiked Armored Siege Wheels (left & right)
    for wx in (11, 53):
        c.shaded_ellipse(wx, 46, 8.5, 10.5, RAMP_IRON)
        c.shaded_ellipse(wx, 46, 5.5, 6.5, RAMP_STEEL)
        c.shaded_ellipse(wx, 46, 2.8, 3.2, RAMP_GOLD)
        # Wheel spikes
        for a_deg in (0, 60, 120, 180, 240, 300):
            ang = math.radians(a_deg + frame * 30)
            sx = int(wx + math.cos(ang) * 9.5)
            sy = int(46 + math.sin(ang) * 11)
            c.rect(sx - 1, sy - 1, 2, 2, RAMP_STEEL[0])

    # Dark Armored Sloped War-Chariot Chassis
    c.shaded_poly([(14, 27 + bob), (50, 27 + bob), (53, 52 + bob), (11, 52 + bob)], RAMP_IRON)
    # Riveted steel side plates + gold armor bands
    c.shaded_box(15, 29 + bob, 34, 4, RAMP_GOLD)
    c.shaded_box(13, 47 + bob, 38, 4, RAMP_GOLD)
    for rx in (18, 25, 39, 46):
        c.set(rx, 30 + bob, RAMP_GOLD[3])
        c.set(rx, 48 + bob, RAMP_GOLD[3])
    # Dark armor inner shadow around cannon housing
    c.shaded_box(18, 34 + bob, 28, 12, RAMP_IRON)
    c.rect(18, 33 + bob, 28, 1, INNER)

    # Massive Protruding Siege Cannon Barrel + Molten Glowing Bore!
    c.shaded_ellipse(32, 40 + bob, 11.5, 10.5, RAMP_IRON)
    c.shaded_ellipse(32, 40 + bob, 9.2, 8.2, RAMP_GOLD)
    c.ellipse(32, 40 + bob, 7.2, 6.4, OUTLINE)
    c.shaded_ellipse(32, 40 + bob, 6.0, 5.2, RAMP_FIRE)
    c.ellipse(32, 40 + bob, 3.0 + frame, 2.5 + frame, RAMP_FIRE[0])

    # Goblin King Pilot perched in Armored Turret!
    c.shaded_poly([(14, 17 + bob), (22, 19 + bob), (22, 23 + bob)], RAMP_GOBLIN)
    c.shaded_poly([(50, 17 + bob), (42, 19 + bob), (42, 23 + bob)], RAMP_GOBLIN)
    c.shaded_ellipse(32, 20 + bob, 10.5, 7.8, RAMP_GOBLIN)
    c.rect(22, 26 + bob, 20, 1, INNER)
    # Maniacal red eyes & toothy grin
    c.rect(24, 18 + bob, 5, 3, OUTLINE)
    c.rect(35, 18 + bob, 5, 3, OUTLINE)
    c.rect(25, 18 + bob, 3, 2, hex_rgba("#ff384b"))
    c.rect(36, 18 + bob, 3, 2, hex_rgba("#ff384b"))
    c.set(26, 18 + bob, RAMP_GOLD[0])
    c.set(37, 18 + bob, RAMP_GOLD[0])
    c.rect(26, 23 + bob, 12, 3, OUTLINE)
    for tx in (27, 30, 33, 36):
        c.rect(tx, 23 + bob, 2, 2, RAMP_BONE[0])

    # Ornate Jeweled Golden King Crown!
    c.shaded_box(22, 9 + bob, 20, 6, RAMP_GOLD)
    c.rect(22, 14 + bob, 20, 1, INNER)
    for cx in (22, 30, 38):
        c.shaded_poly([(cx, 9 + bob), (cx + 2, 3 + bob), (cx + 4, 9 + bob)], RAMP_GOLD)
    c.rect(31, 10 + bob, 2, 3, hex_rgba("#ff3859"))
    c.rect(25, 11 + bob, 2, 2, RAMP_CYAN[1])
    c.rect(37, 11 + bob, 2, 2, RAMP_CYAN[1])
    c.add_outline()
    return c.save(f"boss_cannon_{frame}")


def build_boss_necro(frame: int):
    """Regal Gothic Skeletal Lich Lord with tattered royal cloak & crescent soul scythe."""
    c = PixelCanvas(64, 64)
    bob = -2 if frame == 1 else 1

    # Towering Crescent Soul Scythe behind right side
    c.line(53, 8 + bob, 49, 58 + bob, RAMP_GOLD[2], 3)
    c.line(52, 8 + bob, 48, 58 + bob, RAMP_GOLD[0], 1)
    c.shaded_poly([(37, 11 + bob), (55, 7 + bob), (58, 14 + bob), (46, 15 + bob), (34, 21 + bob)], RAMP_CYAN)
    c.line(37, 11 + bob, 55, 8 + bob, RAMP_CYAN[0], 2)

    # Flared Gothic Tattered Royal Cloak (NOT a circle!)
    c.shaded_poly([
        (21, 27 + bob), (43, 27 + bob),
        (51, 37 + bob), (47, 56 + bob),
        (41, 52 + bob), (37, 59 + bob),
        (32, 53 + bob), (27, 59 + bob),
        (23, 52 + bob), (17, 56 + bob),
        (13, 37 + bob),
    ], RAMP_VOID)

    # Pointed Gold-Trimmed Gothic Shoulder Pauldrons
    c.shaded_poly([(10, 31 + bob), (22, 26 + bob), (24, 34 + bob), (13, 36 + bob)], RAMP_VOID)
    c.shaded_poly([(54, 31 + bob), (42, 26 + bob), (40, 34 + bob), (51, 36 + bob)], RAMP_VOID)
    c.line(10, 31 + bob, 22, 26 + bob, RAMP_GOLD[1], 2)
    c.line(54, 31 + bob, 42, 26 + bob, RAMP_GOLD[1], 2)

    # Gold Center Stole + Dark Chest Void + Floating Ribcage + Soul Phylactery!
    c.shaded_box(27, 28 + bob, 10, 26, RAMP_GOLD)
    c.rect(29, 29 + bob, 6, 23, OUTLINE)
    for ry in (32, 37, 42):
        c.shaded_box(23, ry + bob, 18, 3, RAMP_BONE)
    c.shaded_ellipse(32, 38 + bob, 4.6 + frame * 0.6, 5.2 + frame * 0.6, RAMP_CYAN)

    # Sculpted Sharp Lich Skull
    c.shaded_ellipse(32, 19 + bob, 10.5, 8.8, RAMP_BONE)
    c.shaded_box(26, 24 + bob, 12, 5, RAMP_BONE)
    c.rect(25, 28 + bob, 14, 1, INNER)
    for tx in (27, 30, 33, 36):
        c.rect(tx, 26 + bob, 1, 3, INNER)
    # Blazing Cyan Eye Flames
    c.rect(24, 17 + bob, 6, 5, OUTLINE)
    c.rect(34, 17 + bob, 6, 5, OUTLINE)
    c.ellipse(27, 19 + bob, 2.4, 2.0, RAMP_CYAN[1])
    c.ellipse(37, 19 + bob, 2.4, 2.0, RAMP_CYAN[1])
    c.set(27, 19 + bob, RAMP_CYAN[0])
    c.set(37, 19 + bob, RAMP_CYAN[0])

    # Horned Obsidian & Gold Lich Crown
    c.shaded_box(22, 9 + bob, 20, 5, RAMP_GOLD)
    c.rect(22, 13 + bob, 20, 1, INNER)
    c.shaded_poly([(22, 10 + bob), (15, 2 + bob), (25, 9 + bob)], RAMP_VOID)
    c.shaded_poly([(42, 10 + bob), (49, 2 + bob), (39, 9 + bob)], RAMP_VOID)
    c.shaded_poly([(29, 9 + bob), (32, 2 + bob), (35, 9 + bob)], RAMP_GOLD)
    c.ellipse(32, 11 + bob, 2.0, 2.0, RAMP_CYAN[0])

    c.add_outline()
    return c.save(f"boss_necro_{frame}")


def build_boss_dragon(frame: int):
    """Epic Jagged-Winged Crimson Inferno Red Dragon Boss!"""
    c = PixelCanvas(64, 64)
    wdy = -5 if frame == 1 else 2
    bob = 1 if frame == 1 else 0

    # Dramatic Jagged Bat-Like Dragon Wings (sculpted polygons, NOT ellipses!)
    for sign in (-1, 1):
        pts = [
            (32 + sign * 9, 30 + bob),
            (32 + sign * 29, 13 + wdy),
            (32 + sign * 30, 29 + wdy),
            (32 + sign * 23, 39 + wdy),
            (32 + sign * 19, 34 + wdy),
            (32 + sign * 15, 42 + wdy),
            (32 + sign * 9, 38 + bob),
        ]
        c.shaded_poly(pts, RAMP_CRIMSON)
        # Wing bone arm + glowing golden wing veins + wingtip spur claw
        c.line(32 + sign * 9, 30 + bob, 32 + sign * 29, 13 + wdy, RAMP_CRIMSON[0], 3)
        c.line(32 + sign * 29, 13 + wdy, 32 + sign * 23, 38 + wdy, RAMP_CRIMSON[3], 2)
        c.line(32 + sign * 21, 20 + wdy, 32 + sign * 15, 41 + wdy, RAMP_GOLD[2], 2)
        c.rect(32 + sign * 29 - 1, 11 + wdy, 3, 3, RAMP_BONE[0])

    # Barbed Tail curling out behind bottom-right
    c.line(38, 49 + bob, 50, 56 + bob, RAMP_CRIMSON[2], 5)
    c.shaded_poly([(48, 53 + bob), (56, 56 + bob), (50, 61 + bob)], RAMP_CRIMSON)

    # Armored Sculpted Dragon Torso + Segmented Molten Gold Belly Plates
    c.shaded_poly([
        (22, 26 + bob), (42, 26 + bob),
        (46, 42 + bob), (41, 54 + bob),
        (23, 54 + bob), (18, 42 + bob),
    ], RAMP_CRIMSON)
    c.shaded_poly([
        (25, 31 + bob), (39, 31 + bob),
        (41, 46 + bob), (32, 53 + bob), (23, 46 + bob),
    ], RAMP_GOLD)
    for py in (35, 39, 43, 47):
        c.rect(25, py + bob, 14, 1, RAMP_GOLD[3])
    # Blazing Lava Heart Glow on Chest
    c.shaded_ellipse(32, 39 + bob, 4.2 + frame * 0.5, 4.2 + frame * 0.5, RAMP_FIRE)

    # Armored Talons & White Claws
    for fx in (21, 43):
        c.shaded_box(fx - 4, 51 + bob, 8, 6, RAMP_CRIMSON)
        c.rect(fx - 3, 56 + bob, 2, 3, RAMP_BONE[0])
        c.rect(fx, 57 + bob, 2, 3, RAMP_BONE[0])
        c.rect(fx + 3, 56 + bob, 2, 3, RAMP_BONE[0])

    # Swept Twin Ivory Dragon Horns (angled sharply!)
    c.shaded_poly([(24, 14 + bob), (13, 3 + bob), (19, 14 + bob)], RAMP_BONE)
    c.shaded_poly([(40, 14 + bob), (51, 3 + bob), (45, 14 + bob)], RAMP_BONE)

    # Sculpted Fierce Angular Dragon Head + Armored Snout + Fiery Jaws
    c.shaded_poly([
        (23, 12 + bob), (41, 12 + bob),
        (44, 21 + bob), (38, 29 + bob),
        (26, 29 + bob), (20, 21 + bob),
    ], RAMP_CRIMSON)
    c.rect(26, 29 + bob, 12, 1, INNER)
    # Brow ridge + Blazing Molten Eyes
    c.line(23, 17 + bob, 29, 19 + bob, INNER, 2)
    c.line(41, 17 + bob, 35, 19 + bob, INNER, 2)
    c.rect(24, 18 + bob, 5, 3, RAMP_FIRE[0])
    c.rect(35, 18 + bob, 5, 3, RAMP_FIRE[0])
    c.set(27, 19 + bob, hex_rgba("#ff2e3d"))
    c.set(36, 19 + bob, hex_rgba("#ff2e3d"))
    # Glowing fire nostrils + sharp fangs
    c.rect(29, 25 + bob, 2, 2, RAMP_FIRE[1])
    c.rect(33, 25 + bob, 2, 2, RAMP_FIRE[1])
    c.rect(27, 28 + bob, 2, 3, RAMP_BONE[0])
    c.rect(35, 28 + bob, 2, 3, RAMP_BONE[0])

    c.add_outline()
    return c.save(f"boss_dragon_{frame}")


def build_crate():
    c = PixelCanvas(28, 28)
    c.shaded_box(3, 3, 22, 22, RAMP_LEATHER)
    c.rect(6, 6, 16, 16, RAMP_LEATHER[2])
    for py in (9, 13, 17, 20):
        c.rect(6, py, 16, 1, RAMP_LEATHER[3])
    c.line(7, 7, 20, 20, RAMP_LEATHER[1], 3)
    c.line(7, 6, 20, 19, RAMP_LEATHER[0], 1)
    for bx, by in ((3, 3), (20, 3), (3, 20), (20, 20)):
        c.shaded_box(bx, by, 5, 5, RAMP_STEEL)
        c.set(bx + 2, by + 2, INNER)
    c.add_outline()
    return c.save("crate_0")


def build_chest(frame: int):
    c = PixelCanvas(32, 32)
    c.shaded_box(4, 14, 24, 13, RAMP_LEATHER)
    c.shaded_ellipse(16, 13, 12.2, 6.0, RAMP_LEATHER)
    c.shaded_box(4, 14, 24, 3, RAMP_GOLD)
    c.shaded_box(4, 24, 24, 3, RAMP_GOLD)
    c.shaded_box(8, 8, 3, 19, RAMP_GOLD)
    c.shaded_box(21, 8, 3, 19, RAMP_GOLD)
    c.shaded_box(13, 13, 6, 7, RAMP_GOLD)
    c.shaded_ellipse(16, 16.5, 2.2, 2.5, RAMP_CYAN)
    if frame == 1:
        c.rect(10, 9, 12, 2, RAMP_GOLD[0])
        c.set(16, 15, hex_rgba("#ffffff"))
    c.add_outline()
    return c.save(f"chest_{frame}")


def build_shrine(frame: int):
    c = PixelCanvas(32, 32)
    bob = -1 if frame == 1 else 1
    c.shaded_box(4, 25, 24, 5, RAMP_STONE)
    c.shaded_box(7, 19, 18, 7, RAMP_STONE)
    c.shaded_box(9, 14, 14, 6, RAMP_STONE)
    rune_col = RAMP_CYAN[1] if frame == 0 else RAMP_VOID[0]
    c.rect(15, 16, 2, 8, rune_col)
    c.rect(12, 20, 8, 2, rune_col)
    ramp = RAMP_CYAN if frame == 0 else RAMP_VOID
    c.shaded_poly([(16, 1 + bob), (21, 7 + bob), (16, 13 + bob), (11, 7 + bob)], ramp)
    c.set(15, 5 + bob, hex_rgba("#ffffff"))
    c.add_outline()
    return c.save(f"shrine_{frame}")


def build_torch(frame: int):
    c = PixelCanvas(20, 24)
    c.shaded_box(8, 13, 4, 9, RAMP_LEATHER)
    c.shaded_box(6, 11, 8, 3, RAMP_IRON)
    dx = -1 if frame == 1 else (1 if frame == 2 else 0)
    c.shaded_poly([(6, 11), (10 + dx, 2), (14, 11)], RAMP_FIRE)
    c.ellipse(10, 9, 2.2, 2.4, RAMP_FIRE[0])
    c.add_outline()
    return c.save(f"torch_{frame}")


def build_weapons():
    out = []
    # 1. Runic Energy Pistol
    p = PixelCanvas(28, 16)
    p.shaded_box(6, 9, 5, 6, RAMP_LEATHER)
    p.shaded_box(6, 4, 18, 6, RAMP_STEEL)
    p.shaded_box(11, 5, 7, 3, RAMP_CYAN)
    p.rect(23, 5, 3, 4, RAMP_GOLD[1])
    p.add_outline()
    out.append(p.save("weapon_pistol_0"))

    # 2. Spinning Golden Gatling Minigun (2 frames)
    for f in (0, 1):
        g = PixelCanvas(34, 18)
        g.shaded_box(3, 4, 13, 10, RAMP_GOLD)
        g.shaded_box(6, 11, 7, 6, RAMP_CRIMSON)
        g.rect(6, 6, 8, 3, RAMP_FIRE[1])
        for by in (4 + f, 8, 12 - f):
            g.shaded_box(16, by, 15, 3, RAMP_STEEL)
        g.shaded_box(26, 4, 3, 11, RAMP_GOLD)
        g.rect(31, 5, 2, 9, RAMP_FIRE[0])
        g.add_outline()
        im = g.save(f"weapon_gatling_{f}")
        if f == 0:
            out.append(im)

    # 3. Arcane Prism Lightning Staff
    s = PixelCanvas(34, 18)
    s.shaded_box(3, 7, 22, 4, RAMP_GOLD)
    s.shaded_box(22, 4, 4, 10, RAMP_GOLD)
    s.shaded_poly([(24, 9), (28, 3), (33, 9), (28, 15)], RAMP_CYAN)
    s.set(27, 7, hex_rgba("#ffffff"))
    s.add_outline()
    out.append(s.save("weapon_staff_0"))

    # 4. Crimson-Gold Heavy Cannon
    hc = PixelCanvas(32, 18)
    hc.shaded_box(4, 4, 21, 10, RAMP_CRIMSON)
    hc.shaded_box(22, 3, 6, 12, RAMP_GOLD)
    hc.rect(28, 5, 2, 8, OUTLINE)
    hc.add_outline()
    out.append(hc.save("weapon_cannon_0"))
    return out


def main():
    imgs = []
    imgs.append(build_knight(0)); build_knight(1)
    imgs.append(build_slime(0)); build_slime(1)
    imgs.append(build_goblin(0)); build_goblin(1)
    imgs.append(build_skeleton(0)); build_skeleton(1)
    imgs.append(build_imp(0)); build_imp(1)
    imgs.append(build_mage(0)); build_mage(1)
    imgs.append(build_minotaur(0)); build_minotaur(1)
    imgs.append(build_boss_cannon(0)); build_boss_cannon(1)
    imgs.append(build_boss_necro(0)); build_boss_necro(1)
    imgs.append(build_boss_dragon(0)); build_boss_dragon(1)
    imgs.append(build_crate())
    imgs.append(build_chest(0)); build_chest(1)
    imgs.append(build_shrine(0)); build_shrine(1)
    imgs.append(build_torch(0)); build_torch(1); build_torch(2)
    imgs.extend(build_weapons())

    sheet = Image.new("RGBA", (620, 440), (30, 24, 44, 255))
    x, y, row_h = 16, 16, 0
    for im in imgs:
        up = im.resize((im.width * 2, im.height * 2), Image.NEAREST)
        if x + up.width + 14 > sheet.width:
            x = 16
            y += row_h + 16
            row_h = 0
        sheet.paste(up, (x, y), up)
        x += up.width + 14
        row_h = max(row_h, up.height)

    sheet.save(os.path.join(OUT_DIR, "_preview_sheet.png"))
    print("Refined HD Pixel Sprites Generated OK!")


if __name__ == "__main__":
    main()
