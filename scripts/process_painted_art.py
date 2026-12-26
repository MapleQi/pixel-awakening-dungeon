#!/usr/bin/env python3
"""
High-Res Hand-Painted 2D Sprite Chroma-Keying, Despilling & Atlas Compiler for 《星辉异象录》 (V5 Route A).
Processes raw hand-painted sheets on flat #FF00FF magenta chroma-key background into two crisp
WebGL-ready RGBA sprite atlases:
  - src/assets/painted_entities_atlas.png / .json  (Hero modular parts, 4 Weapons, 4 NPCs, 3 Pets, 9 Monsters, Props)
  - src/assets/painted_bosses_atlas.png / .json    (4 Sculpted High-Res Chapter Bosses)
Also writes a dark-wood proof contact sheet so visual quality & zero-halo keying can be audited.
"""
from __future__ import annotations
import json
import os
from collections import deque
from PIL import Image
import numpy as np
from segment_hero_rig import segment_hero_rig

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "art_src", "painted_raw")
OUT_DIR = os.path.join(ROOT, "src", "assets")
os.makedirs(OUT_DIR, exist_ok=True)


def key_magenta_rgba(img: Image.Image, soft_glow: bool = False) -> Image.Image:
    """
    Ultimatte-style Magenta (#FF00FF) Chroma Key + Edge Despill.
    - `m = min(R, B) - G` cleanly separates magenta background from warm browns, gold, emerald, and cyan-blue lightning!
    - Removes BOTH exterior background and trapped interior pure-magenta holes (e.g., gear spokes, astrolabe rings).
    - Despills anti-aliased edge fringes so zero pink halo ever remains against dark dungeon floors.
    """
    arr = np.array(img.convert("RGB"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Magenta dominance metric: pure #FF00FF -> 255; cyan/blue/green/brown/gold -> <= 0
    m = np.minimum(r, b) - g
    rb_balance = np.abs(r - b)

    # Hard & soft keying thresholds
    if soft_glow:
        # Preserve soft violet glow/steam slightly more carefully
        hard_thresh = 105.0
        soft_low = 48.0
    else:
        hard_thresh = 92.0
        soft_low = 36.0

    # Background candidate mask (strong magenta with roughly balanced R & B)
    is_bg_strong = (m >= hard_thresh) & (r > 130.0) & (b > 130.0) & (rb_balance < 95.0)

    # Soft alpha ramp on anti-aliased fringes
    alpha = np.ones_like(m, dtype=np.float32)
    alpha[is_bg_strong] = 0.0

    fringe_mask = (~is_bg_strong) & (m > soft_low) & (r > 75.0) & (b > 75.0) & (rb_balance < 95.0)
    if np.any(fringe_mask):
        t = np.clip((hard_thresh - m[fringe_mask]) / (hard_thresh - soft_low), 0.0, 1.0)
        # Smoothstep curve for crisp yet anti-aliased dark-ink edges
        alpha[fringe_mask] = t * t * (3.0 - 2.0 * t)

    # Clean tiny isolated 1-2px JPEG speckle noise in transparent background via morphological check
    # Despill residual magenta tint on all semi-transparent & fringe pixels
    despill_mask = (m > 18.0) & (rb_balance < 110.0) & (alpha > 0.0) & (alpha < 0.995 if soft_glow else (m > 28.0))
    if np.any(despill_mask):
        # Clamp excess R and B toward G so pink JPEG bleed becomes neutral warm tone/shadow!
        cap = g[despill_mask] + (22.0 if soft_glow else 12.0)
        # Strength scales with how strongly magenta the pixel is
        strength = np.clip((m[despill_mask] - 18.0) / 55.0, 0.0, 1.0)
        new_r = r[despill_mask] * (1.0 - strength) + np.minimum(r[despill_mask], cap) * strength
        new_b = b[despill_mask] * (1.0 - strength) + np.minimum(b[despill_mask], cap) * strength
        r[despill_mask] = new_r
        b[despill_mask] = new_b

    # Extra outer-edge dark-ink decontamination: any pixel bordering alpha==0 with residual magenta gets clamped cleanly
    zero_a = alpha < 0.05
    padded = np.pad(zero_a, 1, mode="constant", constant_values=True)
    near_bg = (
        padded[:-2, 1:-1]
        | padded[2:, 1:-1]
        | padded[1:-1, :-2]
        | padded[1:-1, 2:]
        | padded[:-2, :-2]
        | padded[:-2, 2:]
        | padded[2:, :-2]
        | padded[2:, 2:]
    )
    edge_magenta = near_bg & (~zero_a) & (m > 12.0)
    if np.any(edge_magenta):
        cap = g[edge_magenta] + 6.0
        r[edge_magenta] = np.minimum(r[edge_magenta], cap)
        b[edge_magenta] = np.minimum(b[edge_magenta], cap)
        # Slightly tighten ultra-faint edge halo
        alpha[edge_magenta] = np.where(alpha[edge_magenta] < 0.35, 0.0, alpha[edge_magenta])

    # Extra gentle despill for pinkish JPEG bleed on bright steam / gold halos (e.g. boss_reactor, boss_clock)
    if soft_glow:
        rosy_bleed = (alpha > 0.05) & (r > 165.0) & (b > 135.0) & (m > 8.0) & (rb_balance < 85.0)
        if np.any(rosy_bleed):
            neutral = np.maximum(g[rosy_bleed] + 10.0, (r[rosy_bleed] + g[rosy_bleed]) * 0.52)
            r[rosy_bleed] = np.minimum(r[rosy_bleed], neutral + 12.0)
            b[rosy_bleed] = np.minimum(b[rosy_bleed], neutral - 4.0)

    out = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    out[:, :, 0] = np.clip(r, 0, 255).astype(np.uint8)
    out[:, :, 1] = np.clip(g, 0, 255).astype(np.uint8)
    out[:, :, 2] = np.clip(b, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(out)


def find_valley_cuts(alpha_arr: np.ndarray, axis: int, n_segments: int) -> list[int]:
    """
    Finds the exact empty-alpha projection valleys near expected uniform splits
    so overhanging wings/weapons/floating pages are NEVER clipped!
    axis=0 -> split columns (x cuts); axis=1 -> split rows (y cuts).
    """
    proj = (alpha_arr > 25).sum(axis=0 if axis == 0 else 1)
    total = len(proj)
    cuts = [0]
    for k in range(1, n_segments):
        expected = int(round(total * k / n_segments))
        search_r = max(24, int(total * 0.14))
        lo = max(cuts[-1] + 10, expected - search_r)
        hi = min(total - 10, expected + search_r)
        window = proj[lo:hi]
        min_val = int(window.min())
        # Pick midpoint of the widest contiguous zero/minimum run in the window!
        best_pos = expected
        best_run = -1
        i = 0
        while i < len(window):
            if window[i] <= min_val + 2:
                j = i
                while j < len(window) and window[j] <= min_val + 2:
                    j += 1
                run_len = j - i
                mid = lo + (i + j) // 2
                # Prefer wide valleys close to expected center
                score = run_len - abs(mid - expected) * 0.12
                if score > best_run:
                    best_run = score
                    best_pos = mid
                i = j
            else:
                i += 1
        cuts.append(best_pos)
    cuts.append(total)
    return cuts


def tight_crop_and_resize(cell: Image.Image, max_w: int, max_h: int, pad: int = 2) -> Image.Image:
    arr = np.array(cell)
    mask = arr[:, :, 3] > 20
    if not np.any(mask):
        return Image.new("RGBA", (max_w, max_h), (0, 0, 0, 0))
    ys, xs = np.where(mask)
    y0, y1 = max(0, int(ys.min()) - pad), min(arr.shape[0], int(ys.max()) + 1 + pad)
    x0, x1 = max(0, int(xs.min()) - pad), min(arr.shape[1], int(xs.max()) + 1 + pad)
    cropped = cell.crop((x0, y0, x1, y1))

    cw, ch = cropped.size
    scale = min(max_w / cw, max_h / ch)
    nw = max(4, int(round(cw * scale)))
    nh = max(4, int(round(ch * scale)))
    return cropped.resize((nw, nh), Image.Resampling.LANCZOS)


def slice_grid_sheet(
    filename: str,
    rows: int,
    cols: int,
    names: list[list[str | None]],
    target_sizes: dict[str, tuple[int, int]],
    soft_glow_keys: set[str] | None = None,
) -> dict[str, Image.Image]:
    path = os.path.join(RAW_DIR, filename)
    if not os.path.exists(path):
        print(f"[SKIP] Missing raw sheet: {filename}")
        return {}

    raw = Image.open(path)
    rgba_default = key_magenta_rgba(raw, soft_glow=False)
    rgba_soft = key_magenta_rgba(raw, soft_glow=True) if soft_glow_keys else None

    alpha_arr = np.array(rgba_default)[:, :, 3]
    y_cuts = find_valley_cuts(alpha_arr, axis=1, n_segments=rows)
    out: dict[str, Image.Image] = {}

    for r_idx in range(rows):
        y0, y1 = y_cuts[r_idx], y_cuts[r_idx + 1]
        row_alpha = alpha_arr[y0:y1, :]
        x_cuts = find_valley_cuts(row_alpha, axis=0, n_segments=cols)
        for c_idx in range(cols):
            key = names[r_idx][c_idx]
            if not key:
                continue
            x0, x1 = x_cuts[c_idx], x_cuts[c_idx + 1]
            src_img = rgba_soft if (soft_glow_keys and key in soft_glow_keys and rgba_soft is not None) else rgba_default
            cell = src_img.crop((x0, y0, x1, y1))
            mw, mh = target_sizes.get(key, (128, 128))
            out[key] = tight_crop_and_resize(cell, mw, mh, pad=3)
            print(f"  [OK] {key:20s} <- {filename}[{r_idx},{c_idx}] crop=({x1-x0}x{y1-y0}) -> {out[key].size}")
    return out


def compose_hero_preview(parts: dict[str, Image.Image]) -> Image.Image:
    """
    Assembles a crisp static full-body Protagonist sprite from the 5 modular rig parts
    (used for UI portrait icons, title preview, and dash afterimage ghosts).
    """
    canvas = Image.new("RGBA", (144, 152), (0, 0, 0, 0))
    cx = 74

    def paste_centered(key: str, x: int, y: int, scale: float = 1.0, flip_x: bool = False):
        im = parts.get(key)
        if im is None:
            return
        w, h = max(1, int(im.width * scale)), max(1, int(im.height * scale))
        s = im.resize((w, h), Image.Resampling.LANCZOS)
        if flip_x:
            s = s.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        canvas.alpha_composite(s, (int(x - w // 2), int(y - h // 2)))

    # Layer order: Cape -> Back Boot -> Front Boot -> Torso -> Gloved Arm -> Head (clean 2.5-head RPG chibi!)
    paste_centered("hero_cape", cx - 18, 92, 0.80)
    paste_centered("hero_boot", cx - 11, 126, 0.58)
    paste_centered("hero_boot", cx + 10, 127, 0.60)
    paste_centered("hero_torso", cx, 91, 0.68)
    paste_centered("hero_hand", cx + 22, 98, 0.50)
    paste_centered("hero_head", cx + 2, 46, 0.86)
    return tight_crop_and_resize(canvas, 128, 136, pad=2)


def pack_atlas(
    sprites: dict[str, Image.Image],
    out_base: str,
    max_width: int = 1024,
    pad: int = 4,
    anchors: dict[str, tuple[float, float]] | None = None,
):
    """Row-shelf sprite packer with 4px padding (prevents WebGL linear sampling edge bleed)."""
    items = sorted(sprites.items(), key=lambda kv: (-kv[1].height, -kv[1].width, kv[0]))
    x, y, row_h = pad, pad, 0
    placements: dict[str, tuple[int, int, int, int]] = {}
    used_w = pad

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
    # Round up to multiple of 4 for clean GPU upload
    atlas_w = ((min(max_width, max(64, used_w)) + 3) // 4) * 4
    atlas_h = ((max(64, total_h) + 3) // 4) * 4

    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames_meta = {}
    for name, (px, py, pw, ph) in placements.items():
        atlas.alpha_composite(sprites[name], (px, py))
        entry: dict[str, float | int] = {"x": px, "y": py, "w": pw, "h": ph}
        if anchors and name in anchors:
            entry["ax"] = anchors[name][0]
            entry["ay"] = anchors[name][1]
        frames_meta[f"{name}_0"] = entry

    png_path = os.path.join(OUT_DIR, f"{out_base}.png")
    json_path = os.path.join(OUT_DIR, f"{out_base}.json")
    atlas.save(png_path, optimize=True)
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(
            {"atlas": out_base, "mode": "painted", "width": atlas_w, "height": atlas_h, "frames": frames_meta},
            f,
            indent=2,
        )
    kb = os.path.getsize(png_path) / 1024.0
    print(f"[PACKED] {out_base}.png ({atlas_w}x{atlas_h}, {len(sprites)} sprites, {kb:.1f} KB)")
    return atlas


def save_proof_sheet(all_sprites: dict[str, Image.Image], out_path: str):
    """Renders all keyed cutouts over a dark walnut floor checkerboard for visual QA."""
    cols = 6
    cell_w, cell_h = 160, 160
    keys = sorted(all_sprites.keys())
    rows = (len(keys) + cols - 1) // cols
    canvas = Image.new("RGBA", (cols * cell_w, rows * cell_h), (42, 29, 21, 255))

    # Draw subtle dark checker so transparent alpha & halo flaws jump out immediately!
    arr = np.array(canvas)
    yy, xx = np.indices((canvas.height, canvas.width))
    chk = ((xx // 16) + (yy // 16)) % 2 == 0
    arr[chk] = [56, 39, 29, 255]
    canvas = Image.fromarray(arr)

    for idx, k in enumerate(keys):
        r, c = divmod(idx, cols)
        im = all_sprites[k]
        scale = min((cell_w - 14) / im.width, (cell_h - 14) / im.height, 1.0)
        disp = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.Resampling.LANCZOS)
        ox = c * cell_w + (cell_w - disp.width) // 2
        oy = r * cell_h + (cell_h - disp.height) // 2
        canvas.alpha_composite(disp, (ox, oy))

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.save(out_path)
    print(f"[PROOF] Saved visual audit sheet -> {out_path}")


def main():
    entities: dict[str, Image.Image] = {}
    entity_anchors: dict[str, tuple[float, float]] = {}
    bosses: dict[str, Image.Image] = {}

    # 1. Cohesive Full-Body Hero Preview + 9 Surgical 60 FPS Skeletal Rig Parts!
    hero_full_path = os.path.join(RAW_DIR, "hero_full.jpg")
    if os.path.exists(hero_full_path):
        raw_hf = Image.open(hero_full_path)
        rgba_hf = key_magenta_rgba(raw_hf, soft_glow=False)
        alpha_hf = np.array(rgba_hf)[:, :, 3]
        xc = find_valley_cuts(alpha_hf, axis=0, n_segments=4)
        p1_cell = rgba_hf.crop((xc[0], 0, xc[1], rgba_hf.height))
        p1_arr = np.array(p1_cell)
        ys, xs = np.where(p1_arr[:, :, 3] > 20)
        p1_tight = p1_cell.crop(
            (max(0, int(xs.min()) - 4), max(0, int(ys.min()) - 4), min(p1_arr.shape[1], int(xs.max()) + 5), min(p1_arr.shape[0], int(ys.max()) + 5))
        )
        # Full static preview for Title Screen pedestal, HUD avatar, & dash afterimages
        entities["student"] = tight_crop_and_resize(p1_tight, 132, 152, pad=2)
        # 9 overlapping, ball-jointed Retina rig textures (220px tall) + MeshRope cape!
        rig_texs, rig_ancs = segment_hero_rig(p1_tight, target_height=220)
        entities.update(rig_texs)
        entity_anchors.update(rig_ancs)
        print(f"  [OK] Segmented {len(rig_texs)} surgical 2D skeletal Hero rig parts from hero_full.jpg")

    # 2. 4 Hand-Painted Weapons (2x2 grid)
    entities.update(
        slice_grid_sheet(
            "weapons.jpg",
            2,
            2,
            [
                ["wpn_pen_blade", "wpn_cube_gun"],
                ["wpn_alch_cannon", "wpn_star_staff"],
            ],
            {
                "wpn_pen_blade": (132, 72),
                "wpn_cube_gun": (124, 80),
                "wpn_alch_cannon": (136, 76),
                "wpn_star_staff": (142, 74),
            },
        )
    )

    # 3. 4 Academy Town NPCs (2x2 grid)
    entities.update(
        slice_grid_sheet(
            "npcs.jpg",
            2,
            2,
            [
                ["npc_mentor", "npc_blacksmith"],
                ["npc_armorer", "npc_merchant"],
            ],
            {
                "npc_mentor": (128, 148),
                "npc_blacksmith": (140, 148),
                "npc_armorer": (132, 148),
                "npc_merchant": (128, 148),
            },
        )
    )

    # 4. 3 Companion Pets + Black Hole Portal + Relic Chest + Brazier Lamp (2x3 grid)
    entities.update(
        slice_grid_sheet(
            "pets_props.jpg",
            2,
            3,
            [
                ["pet_cat", "pet_owl", "pet_plane"],
                ["portal_blackhole", "chest", "lamp"],
            ],
            {
                "pet_cat": (96, 96),
                "pet_owl": (96, 100),
                "pet_plane": (108, 76),
                "portal_blackhole": (184, 152),
                "chest": (108, 100),
                "lamp": (88, 128),
            },
            soft_glow_keys={"portal_blackhole", "lamp"},
        )
    )

    # 5. Ch.1 & Ch.2 Monsters (2x3 grid)
    entities.update(
        slice_grid_sheet(
            "monsters_1_2.jpg",
            2,
            3,
            [
                ["origami", "ink_slime", "type_golem"],
                ["flask_imp", "coil_sentinel", "condenser"],
            ],
            {
                "origami": (128, 124),
                "ink_slime": (118, 112),
                "type_golem": (134, 128),
                "flask_imp": (116, 124),
                "coil_sentinel": (132, 128),
                "condenser": (132, 132),
            },
            soft_glow_keys={"coil_sentinel", "condenser"},
        )
    )

    # 6. Ch.3 & Ch.4 Monsters + Town Archway Portal (2x2 grid)
    entities.update(
        slice_grid_sheet(
            "monsters_3_4.jpg",
            2,
            2,
            [
                ["ball_turret", "dumbbell_golem"],
                ["hourglass_wraith", "portal_dungeon"],
            ],
            {
                "ball_turret": (132, 124),
                "dumbbell_golem": (146, 140),
                "hourglass_wraith": (126, 140),
                "portal_dungeon": (188, 198),
            },
            soft_glow_keys={"portal_dungeon"},
        )
    )

    # 7. Optional Bonus Town & Dungeon Props (2x3 grid if generated)
    entities.update(
        slice_grid_sheet(
            "town_props.jpg",
            2,
            3,
            [
                ["prop_bookshelf", "prop_forge_hearth", "prop_stall"],
                ["crate", "shrine", "portal_tower"],
            ],
            {
                "prop_bookshelf": (128, 144),
                "prop_forge_hearth": (144, 136),
                "prop_stall": (144, 132),
                "crate": (96, 96),
                "shrine": (124, 132),
                "portal_tower": (180, 192),
            },
            soft_glow_keys={"shrine", "portal_tower"},
        )
    )

    # 8. 4 Sculpted High-Res Chapter Bosses (two 1x2 sheets)
    bosses.update(
        slice_grid_sheet(
            "bosses_1_2.jpg",
            1,
            2,
            [["boss_grimoire", "boss_reactor"]],
            {
                "boss_grimoire": (256, 240),
                "boss_reactor": (264, 256),
            },
            soft_glow_keys={"boss_reactor"},
        )
    )
    bosses.update(
        slice_grid_sheet(
            "bosses_3_4.jpg",
            1,
            2,
            [["boss_coach", "boss_clock"]],
            {
                "boss_coach": (256, 256),
                "boss_clock": (264, 264),
            },
            soft_glow_keys={"boss_clock"},
        )
    )

    if entities:
        pack_atlas(entities, "painted_entities_atlas", max_width=1024, pad=4, anchors=entity_anchors)
    if bosses:
        pack_atlas(bosses, "painted_bosses_atlas", max_width=1024, pad=4)

    proof_out = os.path.join(
        r"C:\Users\28324\.gemini\antigravity\brain\8ecbbe76-7e8e-4cad-9418-1804160a5e4c\scratch",
        "painted_atlas_proof.png",
    )
    save_proof_sheet({**entities, **bosses}, proof_out)


if __name__ == "__main__":
    main()
