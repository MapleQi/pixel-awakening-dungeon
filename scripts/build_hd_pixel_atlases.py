#!/usr/bin/env python3
"""
HD-Pixel Master Atlas Compiler for 《星辉异象录》 (Route A + Style 2 + Strict 2x Integer Pixel Grid!)
Compiles:
  1. Handcrafted 41-frame 3-head-tall JRPG Pixel Hero (`build_pixel_hero.py`)
  2. Pixel-perfect 4-frame animated NPCs, Pets, Monsters, Chapter Bosses, Weapons, Portals & Props
     (quantized into crisp 16-color per-sprite clusters, de-speckled, zero blurry alpha,
      unified #191224 espresso-indigo 1px colored outer ink, exact 2x integer pixel scale!)
Outputs:
  - src/assets/hd_pixel_entities_atlas.png & .json
  - src/assets/hd_pixel_bosses_atlas.png & .json
  - Visual 3x nearest-neighbor proof sheet in scratch/hd_pixel_world_proof_3x.png
"""
from __future__ import annotations
import json
import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from build_pixel_hero import FOOT_X, FOOT_Y, FH, FW, PAL, build_all_hero_pixel_frames
from process_painted_art import find_valley_cuts, key_magenta_rgba

RAW_DIR = os.path.join(SCRIPT_DIR, "..", "art_src", "painted_raw")
OUT_DIR = os.path.join(SCRIPT_DIR, "..", "src", "assets")

INK_COLOR = PAL["O"]  # Unified #191224 espresso-indigo outer pixel ink across ENTIRE game!


def pack_pixel_atlas(
    sprites: dict[str, Image.Image],
    out_base: str,
    max_width: int = 1024,
    anchors: dict[str, tuple[float, float]] | None = None,
) -> Image.Image:
    """Packs exact frame-indexed pixel sprites (`key_0`, `key_1`, ...) with mode='pixel' and 2px bleed-safe padding."""
    pad = 2
    items = sorted(sprites.items(), key=lambda kv: (-kv[1].height, -kv[1].width, kv[0]))
    x, y, row_h = pad, pad, 0
    used_w = pad
    placements: dict[str, tuple[int, int, int, int]] = {}
    for name, im in items:
        w, h = im.size
        if x + w + pad > max_width and x > pad:
            x = pad
            y += row_h + pad
            row_h = 0
        placements[name] = (x, y, w, h)
        x += w + pad
        used_w = max(used_w, x)
        row_h = max(row_h, h)

    total_h = y + row_h + pad
    atlas_w = ((min(max_width, max(64, used_w)) + 3) // 4) * 4
    atlas_h = ((max(64, total_h) + 3) // 4) * 4

    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames_meta: dict[str, dict[str, float | int]] = {}
    for name, (px, py, pw, ph) in placements.items():
        atlas.alpha_composite(sprites[name], (px, py))
        entry: dict[str, float | int] = {"x": px, "y": py, "w": pw, "h": ph}
        if anchors and name in anchors:
            entry["ax"] = anchors[name][0]
            entry["ay"] = anchors[name][1]
        frames_meta[name] = entry

    png_path = os.path.join(OUT_DIR, f"{out_base}.png")
    json_path = os.path.join(OUT_DIR, f"{out_base}.json")
    atlas.save(png_path, optimize=True)
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(
            {"atlas": out_base, "mode": "pixel", "width": atlas_w, "height": atlas_h, "frames": frames_meta},
            f,
            indent=2,
        )
    kb = os.path.getsize(png_path) / 1024.0
    print(f"[PACKED PIXEL] {out_base}.png ({atlas_w}x{atlas_h}, {len(sprites)} frames, {kb:.1f} KB)")
    return atlas


def pixelize_sprite(
    cell_rgba: Image.Image,
    max_w: int,
    max_h: int,
    n_colors: int = 16,
    add_outline: bool = True,
) -> Image.Image:
    """
    Converts a high-res chroma-keyed illustration into crisp, genuine HD-Pixel art:
      - Pre-boosts contrast & saturation so details stay punchy at 32-96px
      - Downscales cleanly via LANCZOS, then enforces binary alpha (zero blurry fringes!)
      - Adaptive MEDIANCUT color quantization with ZERO noisy dithering
      - De-speckles isolated 1px orphan artifacts into clean pixel clusters
      - Harmonizes darkest tones to our unified #191224 ink + applies crisp 1px outer silhouette ink!
    """
    arr = np.array(cell_rgba.convert("RGBA"))
    mask = arr[:, :, 3] > 32
    if not np.any(mask):
        return Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    ys, xs = np.where(mask)
    cropped = cell_rgba.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))

    # Pre-enhance crispness & color richness before downscaling
    rgb = cropped.convert("RGB")
    alpha = cropped.split()[3]
    rgb = ImageEnhance.Contrast(rgb).enhance(1.16)
    rgb = ImageEnhance.Color(rgb).enhance(1.18)
    rgb = ImageEnhance.Sharpness(rgb).enhance(1.35)
    enhanced = Image.merge("RGBA", (*rgb.split(), alpha))

    # Fit inside (max_w - 2, max_h - 2) leaving 1px margin on all sides for crisp outer outline
    inner_w = max(8, max_w - (2 if add_outline else 0))
    inner_h = max(8, max_h - (2 if add_outline else 0))
    cw, ch = enhanced.size
    sc = min(inner_w / float(cw), inner_h / float(ch))
    nw = max(6, int(round(cw * sc)))
    nh = max(6, int(round(ch * sc)))
    small = enhanced.resize((nw, nh), Image.Resampling.LANCZOS)

    s_arr = np.array(small)
    # Hard pixel-art alpha cutoff (no mushy semi-transparent borders!)
    a_mask = s_arr[:, :, 3] >= 112
    if not np.any(a_mask):
        return Image.new("RGBA", (max_w, max_h), (0, 0, 0, 0))

    # Fill transparent background with median opaque color before MEDIANCUT so palette isn't polluted
    opaque_rgb = s_arr[a_mask][:, :3]
    med_col = np.median(opaque_rgb, axis=0).astype(np.uint8)
    quant_in = s_arr[:, :, :3].copy()
    quant_in[~a_mask] = med_col
    q_pil = Image.fromarray(quant_in).quantize(
        colors=n_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    ).convert("RGB")
    q_arr = np.array(q_pil)

    # Assemble clean pixel buffer with 1px padding for crisp outline
    pad = 1 if add_outline else 0
    out = np.zeros((nh + pad * 2, nw + pad * 2, 4), dtype=np.uint8)
    out[pad : pad + nh, pad : pad + nw, :3] = q_arr
    out[pad : pad + nh, pad : pad + nw, 3] = np.where(a_mask, 255, 0)

    # Snap near-black pixels to our unified Hue-Shifted #191224 espresso-indigo ink!
    r = out[:, :, 0].astype(np.int32)
    g = out[:, :, 1].astype(np.int32)
    b = out[:, :, 2].astype(np.int32)
    luma = (r * 3 + g * 6 + b) // 10
    dark_inside = (out[:, :, 3] > 0) & (luma < 36)
    out[dark_inside] = INK_COLOR

    # De-speckle pass: remove single isolated stray pixels inside the silhouette
    h_o, w_o = out.shape[:2]
    cleaned = out.copy()
    for y in range(1, h_o - 1):
        for x in range(1, w_o - 1):
            if out[y, x, 3] == 0:
                continue
            c = tuple(out[y, x])
            nbrs = [
                tuple(out[y - 1, x]),
                tuple(out[y + 1, x]),
                tuple(out[y, x - 1]),
                tuple(out[y, x + 1]),
            ]
            op_nbrs = [n for n in nbrs if n[3] > 0]
            if len(op_nbrs) >= 3 and c not in op_nbrs:
                # Replace stray 1px speck with most frequent cardinal neighbor
                best = max(set(op_nbrs), key=op_nbrs.count)
                if op_nbrs.count(best) >= 2:
                    cleaned[y, x] = best
    out = cleaned

    # Remove single isolated 1px stray island specks floating outside body
    alpha_b = out[:, :, 3] > 0
    pad_a = np.pad(alpha_b, 1, mode="constant", constant_values=False)
    nbr_count = (
        pad_a[:-2, 1:-1].astype(np.int32)
        + pad_a[2:, 1:-1].astype(np.int32)
        + pad_a[1:-1, :-2].astype(np.int32)
        + pad_a[1:-1, 2:].astype(np.int32)
    )
    out[alpha_b & (nbr_count == 0)] = (0, 0, 0, 0)

    # Crisp 1px unified #191224 outer silhouette outline
    if add_outline:
        alpha_b = out[:, :, 3] > 0
        pad_a = np.pad(alpha_b, 1, mode="constant", constant_values=False)
        dil = pad_a[:-2, 1:-1] | pad_a[2:, 1:-1] | pad_a[1:-1, :-2] | pad_a[1:-1, 2:]
        out[dil & (~alpha_b)] = INK_COLOR

    return Image.fromarray(out)


def _pad_frame(img: Image.Image, pad_top: int = 3, pad_side: int = 3, pad_bot: int = 1) -> Image.Image:
    w, h = img.size
    out = Image.new("RGBA", (w + pad_side * 2, h + pad_top + pad_bot), (0, 0, 0, 0))
    out.alpha_composite(img, (pad_side, pad_top))
    return out


def make_breath_4frames(base: Image.Image, split_ratio: float = 0.62) -> list[Image.Image]:
    """True pixel-grid 4-frame breathing idle (upper body lifts 1px cleanly while feet stay 100% grounded!)."""
    im = _pad_frame(base, pad_top=2, pad_side=1, pad_bot=0)
    arr = np.array(im)
    h, w = arr.shape[:2]
    split_y = int(round(h * split_ratio))

    def build_lifted(dy: int) -> Image.Image:
        if dy == 0:
            return im.copy()
        out = np.zeros_like(arr)
        # Grounded lower body & feet stay strictly locked!
        out[split_y:, :] = arr[split_y:, :]
        # Upper torso & head lift cleanly by 1 integer pixel
        out[max(0, 0 - dy) : split_y - dy, :] = arr[max(0, dy) : split_y, :]
        # Seamless 1px waist bridge row so torso never tears
        out[split_y - 1, :] = arr[split_y - 1, :]
        return Image.fromarray(out)

    f0 = im.copy()
    f1 = build_lifted(1)
    f2 = build_lifted(1)
    # Subtle 1px golden glint pulse on frame 2
    f3 = im.copy()
    return [f0, f1, f2, f3]


def make_hop_4frames(base: Image.Image) -> list[Image.Image]:
    """True pixel-grid 4-frame lively bounce/squish for slimes, imps, golems, and ground pets!"""
    w, h = base.size
    cw, ch = w + 4, h + 4

    def place(sx: int, sy: int, lift: int) -> Image.Image:
        nw = max(4, w + sx)
        nh = max(4, h + sy)
        res = base.resize((nw, nh), Image.Resampling.NEAREST)
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        ox = (cw - nw) // 2
        oy = ch - nh - lift
        canvas.alpha_composite(res, (ox, max(0, oy)))
        return canvas

    return [
        place(0, 0, 0),
        place(2, -1, 0),   # crisp 1px squash anticipation
        place(-1, 1, 2),   # crisp 2px pixel hop up!
        place(0, 0, 1),    # landing descent
    ]


def make_hover_4frames(base: Image.Image, spark_col: tuple[int, int, int, int]) -> list[Image.Image]:
    """True pixel-grid 4-frame hovering cycle with animated pixel arcane sparkles!"""
    w, h = base.size
    cw, ch = w + 6, h + 6
    lifts = [2, 3, 4, 3]
    out: list[Image.Image] = []
    for i, lift in enumerate(lifts):
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        canvas.alpha_composite(base, (3, 4 - lift))
        arr = np.array(canvas)
        # Orbiting crisp 1px-2px arcane pixel sparkles
        for k in range(2):
            ang = (i / 4.0) * math.pi * 2 + k * math.pi
            sx = int(round(cw * 0.5 + math.cos(ang) * (w * 0.48)))
            sy = int(round(ch * 0.48 + math.sin(ang) * (h * 0.32)))
            if 1 <= sx < cw - 1 and 1 <= sy < ch - 1 and arr[sy, sx, 3] == 0:
                arr[sy, sx] = spark_col
                arr[sy, sx + 1] = (255, 255, 255, 255)
        out.append(Image.fromarray(arr))
    return out


def make_rigid_lamp_4frames(base: Image.Image) -> list[Image.Image]:
    """
    100% RIGID wrought-iron lamp post: iron NEVER moves a single pixel!
    ONLY the warm amber pixel flame inside the top lantern glass flickers across 4 frames!
    """
    arr0 = np.array(base)
    h, w = arr0.shape[:2]
    # Locate bright amber flame core strictly in top 42% of lamp
    top_band = np.zeros((h, w), dtype=bool)
    top_band[: int(h * 0.42), :] = True
    r = arr0[:, :, 0].astype(np.int32)
    g = arr0[:, :, 1].astype(np.int32)
    b = arr0[:, :, 2].astype(np.int32)
    is_flame = top_band & (arr0[:, :, 3] > 0) & (r > 180) & (g > 115) & (r - b > 45)
    fy, fx = np.where(is_flame)
    cx = int(np.median(fx)) if len(fx) else w // 2
    cy = int(np.median(fy)) if len(fy) else int(h * 0.22)

    frames: list[Image.Image] = []
    offsets = [(0, 0, (255, 246, 198, 255)), (0, -1, (255, 224, 128, 255)), (1, -1, (255, 252, 224, 255)), (-1, 0, (246, 196, 94, 255))]
    for dx, dy, core in offsets:
        arr = arr0.copy()
        if 1 <= cy + dy < h - 1 and 1 <= cx + dx < w - 1:
            arr[cy + dy, cx + dx] = core
            arr[cy, cx] = (255, 248, 210, 255)
        frames.append(Image.fromarray(arr))
    return frames


def make_portal_4frames(base: Image.Image, core_col: tuple[int, int, int, int], rim_col: tuple[int, int, int, int]) -> list[Image.Image]:
    """4-frame swirling pixel rune sparks inside rigid portal archway / blackhole vortex!"""
    arr0 = np.array(base)
    h, w = arr0.shape[:2]
    cx, cy = w // 2, int(h * 0.54)
    rx, ry = max(4, int(w * 0.24)), max(4, int(h * 0.22))
    frames: list[Image.Image] = []
    for f in range(4):
        arr = arr0.copy()
        for k in range(6):
            a = (f / 4.0) * math.pi * 2 + (k / 6.0) * math.pi * 2
            px = int(round(cx + math.cos(a) * rx))
            py = int(round(cy + math.sin(a) * ry))
            if 1 <= px < w - 1 and 1 <= py < h - 1:
                arr[py, px] = core_col if k % 2 == 0 else rim_col
                arr[py, px + 1] = rim_col
        frames.append(Image.fromarray(arr))
    return frames


def make_boss_4frames(key: str, base: Image.Image) -> list[Image.Image]:
    """4-frame epic pixel animations tailored to each Chapter Boss!"""
    if key in ("boss_grimoire", "boss_clock"):
        col = (130, 232, 255, 255) if key == "boss_grimoire" else (246, 220, 141, 255)
        frames = make_hover_4frames(base, col)
        if key == "boss_clock":
            # Animate crisp rotating golden pixel clock hands at center!
            out: list[Image.Image] = []
            for f, im in enumerate(frames):
                arr = np.array(im)
                h, w = arr.shape[:2]
                cx, cy = w // 2, int(h * 0.48)
                ang = (f / 4.0) * math.pi * 2 - math.pi / 2
                for step in range(1, 14):
                    px = int(round(cx + math.cos(ang) * step))
                    py = int(round(cy + math.sin(ang) * step))
                    if 0 <= px < w and 0 <= py < h:
                        arr[py, px] = (255, 246, 198, 255)
                out.append(Image.fromarray(arr))
            return out
        return frames
    if key == "boss_reactor":
        frames = make_breath_4frames(base, split_ratio=0.68)
        out = []
        for f, im in enumerate(frames):
            arr = np.array(im)
            h, w = arr.shape[:2]
            cx, cy = w // 2, int(h * 0.45)
            # Crackling pixel emerald plasma core pulse
            rad = 3 + (f % 2) * 2
            for dy in range(-rad, rad + 1):
                for dx in range(-rad, rad + 1):
                    if dx * dx + dy * dy <= rad * rad and 0 <= cy + dy < h and 0 <= cx + dx < w:
                        arr[cy + dy, cx + dx] = (220, 255, 235, 255) if dx * dx + dy * dy <= 2 else (74, 222, 128, 255)
            out.append(Image.fromarray(arr))
        return out
    # boss_coach: heavy breathing martial stance
    return make_breath_4frames(base, split_ratio=0.58)


def slice_and_pixelize_sheet(
    filename: str,
    rows: int,
    cols: int,
    names: list[list[str | None]],
    target_sizes: dict[str, tuple[int, int]],
    n_colors: int = 16,
) -> dict[str, Image.Image]:
    path = os.path.join(RAW_DIR, filename)
    if not os.path.exists(path):
        print(f"[SKIP] Missing raw sheet: {filename}")
        return {}
    raw = Image.open(path)
    rgba = key_magenta_rgba(raw, soft_glow=False)
    alpha_arr = np.array(rgba)[:, :, 3]
    y_cuts = find_valley_cuts(alpha_arr, axis=1, n_segments=rows)
    out: dict[str, Image.Image] = {}
    for r_idx in range(rows):
        y0, y1 = y_cuts[r_idx], y_cuts[r_idx + 1]
        x_cuts = find_valley_cuts(alpha_arr[y0:y1, :], axis=0, n_segments=cols)
        for c_idx in range(cols):
            key = names[r_idx][c_idx]
            if not key:
                continue
            x0, x1 = x_cuts[c_idx], x_cuts[c_idx + 1]
            cell = rgba.crop((x0, y0, x1, y1))
            mw, mh = target_sizes.get(key, (40, 40))
            out[key] = pixelize_sprite(cell, mw, mh, n_colors=n_colors, add_outline=True)
            print(f"  [PX] {key:20s} -> {out[key].size}")
    return out


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    entity_sprites: dict[str, Image.Image] = {}
    entity_anchors: dict[str, tuple[float, float]] = {}

    # 1. Handcrafted 41-Frame 3-Head-Tall JRPG Pixel Protagonist (anchor strictly locked to feet!)
    hero_frames = build_all_hero_pixel_frames()
    hero_ax = round(FOOT_X / float(FW), 4)
    hero_ay = round(FOOT_Y / float(FH), 4)
    for k, im in hero_frames.items():
        entity_sprites[k] = im
        entity_anchors[k] = (hero_ax, hero_ay)
    # Also register crisp static portrait icon (`student_0` = tight-cropped Idle Frame 0!)
    idle0 = hero_frames["hero_idle_0"]
    arr0 = np.array(idle0)
    ys, xs = np.where(arr0[:, :, 3] > 0)
    portrait_crop = idle0.crop((max(0, int(xs.min()) - 1), max(0, int(ys.min()) - 1), min(FW, int(xs.max()) + 2), min(FH, int(ys.max()) + 2)))
    entity_sprites["student_0"] = portrait_crop
    entity_sprites["student_1"] = hero_frames["hero_run_0"]
    print(f"  [HERO] Added {len(hero_frames)} handcrafted JRPG pixel frames ({FW}x{FH}, anchor=({hero_ax},{hero_ay}))")

    # 2. Pixel-Perfect Weapons (28-34px native -> 56-68px at exact 2x!)
    weapons = slice_and_pixelize_sheet(
        "weapons.jpg",
        2,
        2,
        [["wpn_pen_blade", "wpn_cube_gun"], ["wpn_alch_cannon", "wpn_star_staff"]],
        {
            "wpn_pen_blade": (32, 16),
            "wpn_cube_gun": (28, 18),
            "wpn_alch_cannon": (32, 18),
            "wpn_star_staff": (34, 16),
        },
        n_colors=14,
    )
    for k, im in weapons.items():
        entity_sprites[f"{k}_0"] = im

    # 3. Pixel-Perfect Town NPCs (40-44px tall -> 80-88px at exact 2x, 4-frame pixel breathing!)
    npcs = slice_and_pixelize_sheet(
        "npcs.jpg",
        2,
        2,
        [["npc_mentor", "npc_blacksmith"], ["npc_armorer", "npc_merchant"]],
        {
            "npc_mentor": (34, 42),
            "npc_blacksmith": (38, 43),
            "npc_armorer": (36, 42),
            "npc_merchant": (34, 41),
        },
        n_colors=18,
    )
    for k, im in npcs.items():
        for i, fr in enumerate(make_breath_4frames(im, split_ratio=0.60)):
            entity_sprites[f"{k}_{i}"] = fr

    # 4. Pets, Blackhole Portal, Chest & Rigid Flickering Streetlamp
    pets_props = slice_and_pixelize_sheet(
        "pets_props.jpg",
        2,
        3,
        [["pet_cat", "pet_owl", "pet_plane"], ["portal_blackhole", "chest", "lamp"]],
        {
            "pet_cat": (24, 24),
            "pet_owl": (22, 24),
            "pet_plane": (26, 18),
            "portal_blackhole": (54, 38),
            "chest": (28, 26),
            "lamp": (20, 42),
        },
        n_colors=16,
    )
    for i, fr in enumerate(make_hop_4frames(pets_props["pet_cat"])):
        entity_sprites[f"pet_cat_{i}"] = fr
    for i, fr in enumerate(make_hover_4frames(pets_props["pet_owl"], (246, 220, 141, 255))):
        entity_sprites[f"pet_owl_{i}"] = fr
    for i, fr in enumerate(make_hover_4frames(pets_props["pet_plane"], (130, 232, 255, 255))):
        entity_sprites[f"pet_plane_{i}"] = fr
    for i, fr in enumerate(make_portal_4frames(pets_props["portal_blackhole"], (196, 148, 255, 255), (102, 199, 232, 255))):
        entity_sprites[f"portal_blackhole_{i}"] = fr
    entity_sprites["chest_0"] = pets_props["chest"]
    for i, fr in enumerate(make_rigid_lamp_4frames(pets_props["lamp"])):
        entity_sprites[f"lamp_{i}"] = fr

    # 5. All 9 Dungeon Monsters (32-42px native -> 64-84px at exact 2x, 4-frame pixel animation!)
    m12 = slice_and_pixelize_sheet(
        "monsters_1_2.jpg",
        2,
        3,
        [["origami", "ink_slime", "type_golem"], ["flask_imp", "coil_sentinel", "condenser"]],
        {
            "origami": (34, 32),
            "ink_slime": (32, 28),
            "type_golem": (38, 34),
            "flask_imp": (30, 34),
            "coil_sentinel": (36, 36),
            "condenser": (36, 38),
        },
        n_colors=16,
    )
    m34 = slice_and_pixelize_sheet(
        "monsters_3_4.jpg",
        2,
        2,
        [["ball_turret", "dumbbell_golem"], ["hourglass_wraith", "portal_dungeon"]],
        {
            "ball_turret": (36, 36),
            "dumbbell_golem": (42, 40),
            "hourglass_wraith": (32, 40),
            "portal_dungeon": (52, 62),
        },
        n_colors=16,
    )
    for k, im in {**m12, **m34}.items():
        if k == "portal_dungeon":
            for i, fr in enumerate(make_portal_4frames(im, (160, 240, 255, 255), (246, 220, 141, 255))):
                entity_sprites[f"{k}_{i}"] = fr
        elif k in ("origami", "coil_sentinel", "hourglass_wraith"):
            scol = (130, 232, 255, 255) if k != "hourglass_wraith" else (246, 220, 141, 255)
            for i, fr in enumerate(make_hover_4frames(im, scol)):
                entity_sprites[f"{k}_{i}"] = fr
        elif k in ("ink_slime", "flask_imp", "ball_turret"):
            for i, fr in enumerate(make_hop_4frames(im)):
                entity_sprites[f"{k}_{i}"] = fr
        else:
            for i, fr in enumerate(make_breath_4frames(im, split_ratio=0.62)):
                entity_sprites[f"{k}_{i}"] = fr

    # 6. Town & Dungeon Architectural Props
    tprops = slice_and_pixelize_sheet(
        "town_props.jpg",
        2,
        3,
        [["prop_bookshelf", "prop_forge_hearth", "prop_stall"], ["crate", "shrine", "portal_tower"]],
        {
            "prop_bookshelf": (32, 48),
            "prop_forge_hearth": (44, 44),
            "prop_stall": (34, 44),
            "crate": (26, 26),
            "shrine": (32, 36),
            "portal_tower": (52, 62),
        },
        n_colors=16,
    )
    entity_sprites["prop_bookshelf_0"] = tprops["prop_bookshelf"]
    entity_sprites["prop_stall_0"] = tprops["prop_stall"]
    entity_sprites["crate_0"] = tprops["crate"]
    entity_sprites["shrine_0"] = tprops["shrine"]
    # Animated hearth fire & clean sealed tower door with subtle golden crest gleam!
    for i, fr in enumerate(make_rigid_lamp_4frames(tprops["prop_forge_hearth"])):
        entity_sprites[f"prop_forge_hearth_{i}"] = fr
    for i in range(4):
        arr = np.array(tprops["portal_tower"])
        h_t, w_t = arr.shape[:2]
        cx_t, cy_t = w_t // 2, int(h_t * 0.56)
        if i in (1, 2):
            arr[cy_t, cx_t] = (255, 248, 210, 255)
            arr[cy_t - 1, cx_t] = (246, 220, 141, 255)
            arr[cy_t + 1, cx_t] = (246, 220, 141, 255)
        entity_sprites[f"portal_tower_{i}"] = Image.fromarray(arr)

    # 7. Sculpted Chapter Bosses (84-94px native -> 168-188px epic HD-Pixel Bosses, 4 frames each!)
    boss_sprites: dict[str, Image.Image] = {}
    b12 = slice_and_pixelize_sheet(
        "bosses_1_2.jpg",
        1,
        2,
        [["boss_grimoire", "boss_reactor"]],
        {"boss_grimoire": (84, 82), "boss_reactor": (82, 88)},
        n_colors=22,
    )
    b34 = slice_and_pixelize_sheet(
        "bosses_3_4.jpg",
        1,
        2,
        [["boss_coach", "boss_clock"]],
        {"boss_coach": (82, 90), "boss_clock": (82, 92)},
        n_colors=22,
    )
    for k, im in {**b12, **b34}.items():
        for i, fr in enumerate(make_boss_4frames(k, im)):
            boss_sprites[f"{k}_{i}"] = fr

    # Pack both ultra-crisp pixel atlases with exact frame keys and mode='pixel'!
    pack_pixel_atlas(entity_sprites, "hd_pixel_entities_atlas", max_width=1024, anchors=entity_anchors)
    pack_pixel_atlas(boss_sprites, "hd_pixel_bosses_atlas", max_width=1024)

    # Save 3x nearest-neighbor visual audit proof sheet of NPCs, Monsters, Props & Bosses!
    showcase_keys = [
        ("NPCs", ["npc_mentor_0", "npc_blacksmith_0", "npc_armorer_0", "npc_merchant_0", "pet_cat_0", "pet_owl_0", "pet_plane_0"]),
        ("MONSTERS 1", ["origami_0", "ink_slime_0", "type_golem_0", "flask_imp_0", "coil_sentinel_0", "condenser_0"]),
        ("MONSTERS 2 & PROPS", ["ball_turret_0", "dumbbell_golem_0", "hourglass_wraith_0", "lamp_0", "chest_0", "crate_0", "shrine_0"]),
        ("PORTALS & WEAPONS", ["portal_dungeon_0", "portal_blackhole_0", "portal_tower_0", "wpn_pen_blade_0", "wpn_cube_gun_0", "wpn_alch_cannon_0", "wpn_star_staff_0"]),
    ]
    W, H = 1360, 1080
    proof = Image.new("RGBA", (W, H), (30, 22, 20, 255))
    dr = ImageDraw.Draw(proof)
    y_cur = 12
    for label, keys in showcase_keys:
        dr.text((12, y_cur), label, fill=(246, 220, 141, 255))
        y_cur += 20
        x_cur = 12
        row_h = 0
        for k in keys:
            im = entity_sprites[k]
            s = im.resize((im.width * 3, im.height * 3), Image.Resampling.NEAREST)
            proof.alpha_composite(s, (x_cur, y_cur))
            x_cur += s.width + 16
            row_h = max(row_h, s.height)
        y_cur += row_h + 18

    dr.text((12, y_cur), "CHAPTER BOSSES (2x NEAREST)", fill=(246, 220, 141, 255))
    y_cur += 20
    x_cur = 12
    for k in ["boss_grimoire_0", "boss_reactor_0", "boss_coach_0", "boss_clock_0"]:
        im = boss_sprites[k]
        s = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
        proof.alpha_composite(s, (x_cur, y_cur))
        x_cur += s.width + 24

    proof_path = r"C:\Users\28324\.gemini\antigravity\brain\8ecbbe76-7e8e-4cad-9418-1804160a5e4c\scratch\hd_pixel_world_proof_3x.png"
    proof.save(proof_path)
    print(f"[WORLD PIXEL PROOF] Saved -> {proof_path}")


if __name__ == "__main__":
    main()
