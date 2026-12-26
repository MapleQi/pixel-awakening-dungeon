"""
Production V6 HD-Pixel Atlas Compiler for Starlight Anomaly Chronicles (《星辉异象录》).

Compiles all 12 curated raw HD-pixel sheets in `art_src/pixel_v6_raw/` into 4 compact,
Vite-bundled production atlases in `src/assets/`:
  1. `ui_atlas.png` / `.json`         — All 50 exact `icon_*` UI sprites (48x48 crisp pixel art)
  2. `v6_hero_atlas.png` / `.json`    — 20-frame Midnight-Navy Spellsword (4 Idle + 8 Run + 8 Combat)
  3. `v6_world_atlas.png` / `.json`   — 37 world sprites (4 NPCs, 3 Pets, 9 Monsters, 4 Giant Bosses,
                                        3 Portals, 8 Town/Dungeon Props, 4 Arcane Weapons)
  4. `v6_tileset_atlas.png` / `.json` — 16 seamless 40x40 (exact 1:1 TILE_SIZE) 4-Biome + Town tiles
"""

import json
import math
import os
from collections import deque
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
from scipy.ndimage import binary_fill_holes

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "art_src", "pixel_v6_raw")
ASSETS_DIR = os.path.join(ROOT, "src", "assets")


# ---------------------------------------------------------------------------
# Precision Native Grid Sampling & Chroma-Key Utilities
# ---------------------------------------------------------------------------
def estimate_global_pitch(arr_rgb, p_min=3.80, p_max=4.05):
    arr = arr_rgb.astype(np.float32)
    mag = (arr[:, :, 0] > 180) & (arr[:, :, 2] > 180) & (arr[:, :, 1] < 100)
    gx = np.abs(np.diff(arr, axis=1)).sum(axis=2)
    gy = np.abs(np.diff(arr, axis=0)).sum(axis=2)
    gx[mag[:, :-1] & mag[:, 1:]] = 0
    gy[mag[:-1, :] & mag[1:, :]] = 0
    H, W = mag.shape
    gx[int(H * 0.87):, int(W * 0.86):] = 0
    gy[int(H * 0.87):, int(W * 0.86):] = 0
    col_e = gx.sum(axis=0)
    row_e = gy.sum(axis=1)

    def fit_p(energy):
        n = len(energy)
        best_s = -1.0
        best_p = 3.906
        for p in np.linspace(p_min, p_max, 51):
            for b0 in np.linspace(0.0, p, 20, endpoint=False):
                idxs = np.round(np.arange(b0, n - 1, p)).astype(int)
                idxs = idxs[(idxs >= 0) & (idxs < n)]
                s = energy[idxs].mean()
                if s > best_s:
                    best_s = s
                    best_p = float(p)
        for p in np.linspace(best_p - 0.015, best_p + 0.015, 31):
            for b0 in np.linspace(0.0, p, 30, endpoint=False):
                idxs = np.round(np.arange(b0, n - 1, p)).astype(int)
                idxs = idxs[(idxs >= 0) & (idxs < n)]
                s = energy[idxs].mean()
                if s > best_s:
                    best_s = s
                    best_p = float(p)
        return best_p

    return fit_p(col_e), fit_p(row_e)


def estimate_phase_for_pitch(crop_rgb, px, py):
    arr = crop_rgb.astype(np.float32)
    mag = (arr[:, :, 0] > 180) & (arr[:, :, 2] > 180) & (arr[:, :, 1] < 100)
    gx = np.abs(np.diff(arr, axis=1)).sum(axis=2)
    gy = np.abs(np.diff(arr, axis=0)).sum(axis=2)
    gx[mag[:, :-1] & mag[:, 1:]] = 0
    gy[mag[:-1, :] & mag[1:, :]] = 0
    col_e = gx.sum(axis=0)
    row_e = gy.sum(axis=1)

    def fit_phase(energy, p):
        n = len(energy)
        best_s = -1.0
        best_b0 = 0.0
        for b0 in np.linspace(0.0, p, 64, endpoint=False):
            idxs = np.round(np.arange(b0, n - 1, p)).astype(int)
            idxs = idxs[(idxs >= 0) & (idxs < n)]
            if len(idxs) == 0:
                continue
            s = energy[idxs].mean()
            if s > best_s:
                best_s = s
                best_b0 = float(b0)
        return (best_b0 + 0.5 + p * 0.5) % p

    return fit_phase(col_e, px), fit_phase(row_e, py)


def sample_native_grid(crop_rgb, px, py, ox, oy):
    h, w, _ = crop_rgb.shape
    xs = np.arange(ox, w - 0.5, px)
    ys = np.arange(oy, h - 0.5, py)
    rx = min(0.6, px * 0.16)
    ry = min(0.6, py * 0.16)
    out = np.zeros((len(ys), len(xs), 3), dtype=np.uint8)
    for j, y in enumerate(ys):
        y_lo = max(0, int(np.floor(y - ry)))
        y_hi = min(h, int(np.ceil(y + ry)) + 1)
        for i, x in enumerate(xs):
            x_lo = max(0, int(np.floor(x - rx)))
            x_hi = min(w, int(np.ceil(x + rx)) + 1)
            patch = crop_rgb[y_lo:y_hi, x_lo:x_hi].reshape(-1, 3)
            out[j, i] = np.median(patch, axis=0).astype(np.uint8)
    return out


def chroma_key_hd(rgb_arr, allow_interior_holes=True, keep_violet_glow=False):
    h, w, _ = rgb_arr.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = rgb_arr
    rgba[:, :, 3] = 255

    r = rgb_arr[:, :, 0].astype(np.int16)
    g = rgb_arr[:, :, 1].astype(np.int16)
    b = rgb_arr[:, :, 2].astype(np.int16)

    if keep_violet_glow:
        mag_cand = (r > 165) & (b > 165) & (g < 105) & ((np.minimum(r, b) - g) > 85) & (np.abs(r - b) < 55)
        pure_mag = (r > 205) & (b > 205) & (g < 85) & ((np.minimum(r, b) - g) > 130) & (np.abs(r - b) < 40)
    else:
        mag_cand = (r > 140) & (b > 140) & (g < 125) & ((np.minimum(r, b) - g) > 55)
        pure_mag = (
            ((r > 170) & (b > 160) & (g < 135) & ((np.minimum(r, b) - g) > 65))
            | ((r > 135) & (b > 128) & (g < 85) & ((np.minimum(r, b) - g) > 50) & (np.abs(r - b) < 28))
        )

    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    for y in range(h):
        for x in range(w):
            is_border = (x == 0 or y == 0 or x == w - 1 or y == h - 1)
            if (is_border and mag_cand[y, x]) or (allow_interior_holes and pure_mag[y, x]):
                if not bg[y, x]:
                    bg[y, x] = True
                    q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and mag_cand[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    rgba[bg, 3] = 0

    for _ in range(3):
        alpha = rgba[:, :, 3]
        adj_bg = np.zeros((h, w), dtype=bool)
        adj_bg[1:, :] |= (alpha[:-1, :] == 0)
        adj_bg[:-1, :] |= (alpha[1:, :] == 0)
        adj_bg[:, 1:] |= (alpha[:, :-1] == 0)
        adj_bg[:, :-1] |= (alpha[:, 1:] == 0)

        ys, xs = np.where((alpha > 0) & adj_bg)
        for y, x in zip(ys, xs):
            rr, gg, bb = int(rgba[y, x, 0]), int(rgba[y, x, 1]), int(rgba[y, x, 2])
            if rr > gg + 28 and bb > gg + 28 and abs(rr - bb) < 80:
                if (rr + bb) > 230 and gg < 115:
                    rgba[y, x, 3] = 0
                elif not keep_violet_glow and gg < 75:
                    rgba[y, x, 0] = min(rr, 26)
                    rgba[y, x, 1] = min(gg, 18)
                    rgba[y, x, 2] = min(bb, 42)
                elif gg >= 75 and (rr + bb) > 250:
                    rgba[y, x, 0] = min(rr, gg)

    visited = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if rgba[y, x, 3] > 0 and not visited[y, x]:
                comp = []
                qq = deque([(y, x)])
                visited[y, x] = True
                while qq:
                    cy, cx = qq.popleft()
                    comp.append((cy, cx))
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and rgba[ny, nx, 3] > 0:
                            visited[ny, nx] = True
                            qq.append((ny, nx))
                if len(comp) < 6:
                    for cy, cx in comp:
                        rgba[cy, cx, 3] = 0

    return rgba


def trim_rgba(rgba):
    ys, xs = np.where(rgba[:, :, 3] > 0)
    if len(xs) == 0:
        return rgba
    return rgba[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]


def find_spans(vec, min_len=20):
    spans = []
    in_s = False
    s0 = 0
    for i, v in enumerate(vec):
        if v and not in_s:
            s0 = i
            in_s = True
        elif not v and in_s:
            if i - s0 >= min_len:
                spans.append((s0, i))
            in_s = False
    if in_s and len(vec) - s0 >= min_len:
        spans.append((s0, len(vec)))
    return spans


def slice_grid_cells(img_path, n_rows, n_cols, mask_br_watermark=False):
    """Slices an n_rows x n_cols magenta-backed sheet cleanly at the true empty magenta gutters."""
    im = Image.open(img_path).convert("RGB")
    arr = np.array(im)
    H, W, _ = arr.shape
    if mask_br_watermark:
        arr[int(H * 0.87):, int(W * 0.86):] = (255, 0, 255)

    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    fg = ~((r > 180) & (b > 180) & (g < 100))

    row_bounds = [0]
    row_fg = fg.sum(axis=1)
    for k in range(1, n_rows):
        est = int(round(k * H / n_rows))
        lo = max(10, est - int(H * 0.16))
        hi = min(H - 10, est + int(H * 0.16))
        band = row_fg[lo:hi]
        zeros = np.where(band <= int(band.min()) + 2)[0]
        row_bounds.append(lo + int(np.median(zeros)))
    row_bounds.append(H)

    cells = []
    for ri in range(n_rows):
        y0, y1 = row_bounds[ri], row_bounds[ri + 1]
        col_fg = fg[y0:y1, :].sum(axis=0)
        col_bounds = [0]
        for k in range(1, n_cols):
            est = int(round(k * W / n_cols))
            lo = max(10, est - int(W * 0.12))
            hi = min(W - 10, est + int(W * 0.12))
            band = col_fg[lo:hi]
            zeros = np.where(band <= int(band.min()) + 2)[0]
            col_bounds.append(lo + int(np.median(zeros)))
        col_bounds.append(W)
        for ci in range(n_cols):
            cells.append(arr[y0:y1, col_bounds[ci]:col_bounds[ci + 1]])
    return cells


def resize_pixel_crisp(rgba_arr, target_h=None, target_w=None, max_box=None, wipe_pink=True, enhance_ink=True):
    # ALWAYS trim empty transparent borders FIRST so target_h/target_w/max_box reflect true visible art size!
    rgba_arr = trim_rgba(rgba_arr)
    h, w, _ = rgba_arr.shape
    if w == 0 or h == 0:
        return rgba_arr

    if max_box is not None:
        bw, bh = max_box
        scale = min(bw / w, bh / h)
        nw = max(1, int(round(w * scale)))
        nh = max(1, int(round(h * scale)))
    elif target_h is not None:
        scale = target_h / h
        nw = max(1, int(round(w * scale)))
        nh = target_h
    elif target_w is not None:
        scale = target_w / w
        nw = target_w
        nh = max(1, int(round(h * scale)))
    else:
        return rgba_arr

    a = rgba_arr[:, :, 3:4].astype(np.float32) / 255.0
    rgb = rgba_arr[:, :, :3].astype(np.float32) * a
    pre = np.concatenate([rgb, rgba_arr[:, :, 3:4].astype(np.float32)], axis=2).astype(np.uint8)
    resized = np.array(Image.fromarray(pre).resize((nw, nh), Image.Resampling.LANCZOS), dtype=np.float32)

    alpha = resized[:, :, 3]
    out = np.zeros((nh, nw, 4), dtype=np.uint8)
    keep = alpha >= 105
    safe_a = np.maximum(alpha[keep] / 255.0, 0.38)
    out[keep, 0] = np.clip(resized[keep, 0] / safe_a, 0, 255).astype(np.uint8)
    out[keep, 1] = np.clip(resized[keep, 1] / safe_a, 0, 255).astype(np.uint8)
    out[keep, 2] = np.clip(resized[keep, 2] / safe_a, 0, 255).astype(np.uint8)
    out[keep, 3] = 255

    # Crisp pixel-art edge sharpening inside opaque region (prevents Lanczos softness!)
    rgb_im = Image.fromarray(out[:, :, :3]).filter(ImageFilter.UnsharpMask(radius=1.0, percent=165, threshold=2))
    sharp_rgb = np.array(rgb_im, dtype=np.float32)
    out[keep, :3] = np.clip(sharp_rgb[keep], 0, 255).astype(np.uint8)

    # Preserve crisp dark-indigo (#141024) 32-bit pixel-art ink outlines from the full-res source
    if enhance_ink and (nw < w or nh < h):
        orig_lum = (
            0.299 * rgba_arr[:, :, 0].astype(np.float32)
            + 0.587 * rgba_arr[:, :, 1].astype(np.float32)
            + 0.114 * rgba_arr[:, :, 2].astype(np.float32)
        )
        orig_ink = ((rgba_arr[:, :, 3] > 140) & (orig_lum < 54)).astype(np.uint8) * 255
        ink_im = Image.fromarray(orig_ink)
        if min(nw / w, nh / h) < 0.42:
            ink_im = ink_im.filter(ImageFilter.MaxFilter(3))
        ink_map = np.array(ink_im.resize((nw, nh), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0

        cur_lum = (
            0.299 * out[:, :, 0].astype(np.float32)
            + 0.587 * out[:, :, 1].astype(np.float32)
            + 0.114 * out[:, :, 2].astype(np.float32)
        )
        ink_sel = keep & (ink_map > 0.36) & (cur_lum < 118.0)
        if np.any(ink_sel):
            strength = np.clip((ink_map[ink_sel] - 0.28) * 1.15, 0.0, 0.78)[:, None]
            ink_col = np.array([20.0, 16.0, 36.0], dtype=np.float32)
            blended = out[ink_sel, :3].astype(np.float32) * (1.0 - strength) + ink_col * strength
            out[ink_sel, :3] = np.clip(blended, 0, 255).astype(np.uint8)

        # Clean 1px outer silhouette contour consolidation matching Hero's exact #141024 ink rim
        a_bool = out[:, :, 3] > 0
        outer = np.zeros_like(a_bool)
        outer[1:, :] |= a_bool[1:, :] & (~a_bool[:-1, :])
        outer[:-1, :] |= a_bool[:-1, :] & (~a_bool[1:, :])
        outer[:, 1:] |= a_bool[:, 1:] & (~a_bool[:, :-1])
        outer[:, :-1] |= a_bool[:, :-1] & (~a_bool[:, 1:])
        outer[0, :] |= a_bool[0, :]
        outer[-1, :] |= a_bool[-1, :]
        outer[:, 0] |= a_bool[:, 0]
        outer[:, -1] |= a_bool[:, -1]
        rim_sel = outer & (cur_lum < 135.0) & (ink_map > 0.16)
        if np.any(rim_sel):
            ink_col = np.array([22.0, 17.0, 38.0], dtype=np.float32)
            out[rim_sel, :3] = np.clip(out[rim_sel, :3].astype(np.float32) * 0.42 + ink_col * 0.58, 0, 255).astype(np.uint8)

    if wipe_pink:
        r, g, b = out[:, :, 0].astype(int), out[:, :, 1].astype(int), out[:, :, 2].astype(int)
        pink = (out[:, :, 3] > 0) & (r > g + 35) & (b > g + 35) & ((r + b) > 220) & (g < 105)
        out[pink, 3] = 0
    return trim_rgba(out)


def extract_hero_rows(img_path, row_indices, names_per_row, fixed_pitch=None):
    im = Image.open(img_path).convert("RGB")
    arr = np.array(im)
    H, W, _ = arr.shape
    dist_mag = np.sqrt(
        (arr[:, :, 0].astype(np.float32) - 255) ** 2
        + arr[:, :, 1].astype(np.float32) ** 2
        + (arr[:, :, 2].astype(np.float32) - 255) ** 2
    )
    fg = dist_mag > 95
    fg[int(H * 0.87):, int(W * 0.85):] = False

    global_px, global_py = (fixed_pitch, fixed_pitch) if fixed_pitch else estimate_global_pitch(arr)
    rows = find_spans(fg.any(axis=1))
    out = []
    pad = 16
    for idx_pos, ri in enumerate(row_indices):
        ry0, ry1 = rows[ri]
        cols = find_spans(fg[ry0:ry1, :].any(axis=0))
        row_names = names_per_row[idx_pos]
        for ci, (cx0, cx1) in enumerate(cols):
            sub_fg = fg[ry0:ry1, cx0:cx1]
            sy_spans = find_spans(sub_fg.any(axis=1), min_len=20)
            y0 = max(0, ry0 + sy_spans[0][0] - pad)
            y1 = min(H, ry0 + sy_spans[-1][1] + pad)
            x0 = max(0, cx0 - pad)
            x1 = min(W, cx1 + pad)
            crop = arr[y0:y1, x0:x1]
            ox, oy = estimate_phase_for_pitch(crop, global_px, global_py)
            nat = sample_native_grid(crop, global_px, global_py, ox, oy)
            rgba = trim_rgba(chroma_key_hd(nat))
            out.append({"name": row_names[ci], "rgba": rgba, "w": int(rgba.shape[1]), "h": int(rgba.shape[0])})
    return out


# ---------------------------------------------------------------------------
# 1. PRODUCTION HERO ATLAS (`v6_hero_atlas.png` / `.json`)
# ---------------------------------------------------------------------------
def build_v6_hero_atlas():
    idle_sprites = extract_hero_rows(
        os.path.join(RAW_DIR, "hero_locomotion.jpg"),
        row_indices=[0],
        names_per_row=[["hero_idle_0", "hero_idle_1", "hero_idle_2", "hero_idle_3"]],
    )
    run_sprites = extract_hero_rows(
        os.path.join(RAW_DIR, "hero_run_nanobanana_shaded.png"),
        row_indices=[0, 1],
        names_per_row=[
            ["hero_run_0", "hero_run_1", "hero_run_2", "hero_run_3"],
            ["hero_run_4", "hero_run_5", "hero_run_6", "hero_run_7"],
        ],
        fixed_pitch=2.54,
    )

    combat_names = [
        "hero_atk1_0", "hero_atk1_1", "hero_atk2_0", "hero_atk2_1",
        "hero_atk3_0", "hero_atk3_1", "hero_dash_0", "hero_cast_0",
    ]
    combat_cells = slice_grid_cells(os.path.join(RAW_DIR, "hero_combat_8f.jpg"), 2, 4)
    combat_pitch = 2.18
    combat_sprites = []
    for name, cell in zip(combat_names, combat_cells):
        ox, oy = estimate_phase_for_pitch(cell, combat_pitch, combat_pitch)
        nat = sample_native_grid(cell, combat_pitch, combat_pitch, ox, oy)
        rgba = trim_rgba(chroma_key_hd(nat))
        combat_sprites.append({"name": name, "rgba": rgba, "w": int(rgba.shape[1]), "h": int(rgba.shape[0])})

    all_hero = idle_sprites + run_sprites + combat_sprites

    def find_hero_face(rgba, max_y_ratio=0.55, max_x_ratio=1.0):
        th, tw, _ = rgba.shape
        top = rgba[: int(th * max_y_ratio), : int(tw * max_x_ratio), :]
        a = top[:, :, 3] > 0
        r, g, b = top[:, :, 0].astype(np.int16), top[:, :, 1].astype(np.int16), top[:, :, 2].astype(np.int16)
        skin = a & (r > 195) & (g > 155) & (b > 105) & (r > g + 8) & (g > b + 12) & (b < 185) & ((r - b) < 110)
        ys, xs = np.where(skin)
        if len(xs) < 12:
            return tw * 0.40, th * 0.25
        y_top_skin = np.percentile(ys, 15)
        sel = (ys >= y_top_skin - 4) & (ys <= y_top_skin + 22)
        if sel.sum() >= 10:
            return float(np.median(xs[sel])), float(np.median(ys[sel]))
        return float(np.median(xs)), float(np.median(ys))

    for s in all_hero:
        is_basic = s["name"].startswith(("hero_idle", "hero_run"))
        max_xr = 0.56 if s["name"] in ("hero_atk3_1", "hero_atk1_1", "hero_atk2_1") else 1.0
        s["face_x"], s["face_y"] = find_hero_face(s["rgba"], 0.36 if is_basic else 0.58, max_x_ratio=max_xr)

    for s in idle_sprites:
        s["ax_px"] = s["face_x"] - 3.0
        s["ay_px"] = float(s["h"])

    run_foot_med = float(np.median([s["h"] - s["face_y"] for s in run_sprites]))
    run_bob = [1, 3, -1, -4, 1, 3, -1, -4]
    for i, s in enumerate(run_sprites):
        s["ax_px"] = s["face_x"] - 3.0
        target_ay = s["face_y"] + run_foot_med - run_bob[i]
        max_air = -5.0 if i in (3, 7) else -1.0
        if s["h"] - target_ay < max_air:
            target_ay = s["h"] - max_air
        elif s["h"] - target_ay > 3.0:
            target_ay = s["h"] - 3.0
        s["ay_px"] = target_ay

    combat_x_bias = {
        "hero_atk1_0": -3.0, "hero_atk1_1": -8.0, "hero_atk2_0": -4.0, "hero_atk2_1": -4.0,
        "hero_atk3_0": -3.0, "hero_atk3_1": -10.0, "hero_dash_0": -12.0, "hero_cast_0": -3.0,
    }
    combat_air_lift = {"hero_atk2_1": 10.0, "hero_dash_0": 4.0}
    for s in combat_sprites:
        s["ax_px"] = s["face_x"] + combat_x_bias[s["name"]]
        x_lo = max(0, int(s["ax_px"] - 32))
        x_hi = min(s["w"], int(s["ax_px"] + 32))
        fys, _ = np.where(s["rgba"][:, x_lo:x_hi, 3] > 0)
        foot_y = float(fys.max() + 1) if len(fys) > 0 else float(s["h"])
        s["ay_px"] = foot_y + combat_air_lift.get(s["name"], 0.0)

    # Shelf-pack into clean RGBA atlas; store normalized [0..1] PixiJS anchors (`ax`, `ay`)!
    pad = 4
    atlas_w = 1024
    cx, cy, row_h = pad, pad, 0
    placements = []
    for s in all_hero:
        if cx + s["w"] + pad > atlas_w:
            cx = pad
            cy += row_h + pad
            row_h = 0
        placements.append((s, cx, cy))
        cx += s["w"] + pad
        row_h = max(row_h, s["h"])
    atlas_h = cy + row_h + pad

    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames = {}
    for s, gx, gy in placements:
        im = Image.fromarray(s["rgba"])
        atlas.paste(im, (gx, gy), im)
        frames[s["name"]] = {
            "x": gx, "y": gy, "w": s["w"], "h": s["h"],
            "ax": round(s["ax_px"] / s["w"], 4),
            "ay": round(s["ay_px"] / s["h"], 4),
        }

    # Alias `student_0` cleanly to `hero_idle_0` for portrait/fallback lookups!
    frames["student_0"] = dict(frames["hero_idle_0"])

    out_png = os.path.join(ASSETS_DIR, "v6_hero_atlas.png")
    out_json = os.path.join(ASSETS_DIR, "v6_hero_atlas.json")
    atlas.save(out_png)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({"atlas": "v6_hero_atlas.png", "mode": "pixel", "width": atlas_w, "height": atlas_h, "frames": frames}, f, indent=2)
    print(f"Compiled v6_hero_atlas: {atlas_w}x{atlas_h} ({len(frames)} frames)")


# ---------------------------------------------------------------------------
# 2. PRODUCTION WORLD ATLAS (`v6_world_atlas.png` / `.json`)
# Unified 110px-class 32-bit HD-Pixel density matching Hero (`v6_hero_atlas`) 1:1!
# Rendered in PixiJS at `WORLD_SCALE = 0.76` (matching `HERO_SCALE = 0.74`) so Hero,
# NPCs, Pets, Props, Monsters & Bosses share IDENTICAL razor-sharp pixel clarity,
# AND Title Screen / Portraits render crisp native 62px-118px art with zero blur!
# ---------------------------------------------------------------------------
def build_v6_world_atlas():
    specs = []

    # 4 Town NPCs (108-118px native -> 82-90px world vs Hero 81px!) + 3 Companion Pets (52-66px native -> crisp 1:1 on TitleScreen!)
    npc_cells = slice_grid_cells(os.path.join(RAW_DIR, "npcs_pets.jpg"), 2, 4)
    npc_defs = [
        ("npc_mentor_0", 114, False, 0.44, 0.96),
        ("npc_blacksmith_0", 118, False, 0.50, 0.96),
        ("npc_armorer_0", 116, False, 0.48, 0.96),
        ("npc_merchant_0", 108, False, 0.50, 0.96),
        ("pet_cat_0", 62, False, 0.52, 0.96),
        ("pet_owl_0", 66, False, 0.50, 0.90),
        ("pet_plane_0", 52, False, 0.50, 0.80),
    ]
    for cell, (name, th, vglow, ax, ay) in zip(npc_cells[:7], npc_defs):
        rgba = resize_pixel_crisp(chroma_key_hd(cell, keep_violet_glow=vglow), target_h=th)
        specs.append((name, rgba, ax, ay))

    # 6 Ch.1-2 Monsters (exact spriteKeys from src/content/enemies.ts, matched to 110px pixel density!)
    m12_cells = slice_grid_cells(os.path.join(RAW_DIR, "monsters_1_2.jpg"), 2, 3)
    m12_defs = [
        ("origami_0", 96, False, 0.50, 0.86),
        ("ink_slime_0", 78, False, 0.50, 0.94),
        ("type_golem_0", 96, False, 0.50, 0.94),
        ("flask_imp_0", 90, False, 0.50, 0.95),
        ("coil_sentinel_0", 104, False, 0.50, 0.90),
        ("condenser_0", 108, False, 0.50, 0.95),
    ]
    for cell, (name, th, vglow, ax, ay) in zip(m12_cells, m12_defs):
        rgba = resize_pixel_crisp(chroma_key_hd(cell, keep_violet_glow=vglow), target_h=th)
        specs.append((name, rgba, ax, ay))

    # 3 Ch.3-4 Monsters + 3 Portals
    m34_cells = slice_grid_cells(os.path.join(RAW_DIR, "monsters_3_4_portals.jpg"), 2, 3)
    m34_defs = [
        ("ball_turret_0", 94, False, 0.50, 0.94),
        ("dumbbell_golem_0", 120, False, 0.50, 0.95),
        ("hourglass_wraith_0", 110, True, 0.50, 0.90),
        ("portal_dungeon_0", 160, False, 0.50, 0.95),
        ("portal_blackhole_0", 148, True, 0.50, 0.52),
        ("portal_tower_0", 166, False, 0.50, 0.95),
    ]
    for cell, (name, th, vglow, ax, ay) in zip(m34_cells, m34_defs):
        rgba = resize_pixel_crisp(chroma_key_hd(cell, keep_violet_glow=vglow), target_h=th)
        specs.append((name, rgba, ax, ay))

    # 4 Monumental Giant Chapter Bosses (224-248px native -> 170-188px world = >2x Hero height!)
    b12_cells = slice_grid_cells(os.path.join(RAW_DIR, "bosses_1_2.jpg"), 1, 2)
    b34_cells = slice_grid_cells(os.path.join(RAW_DIR, "bosses_3_4.jpg"), 1, 2)
    boss_defs = [
        (b12_cells[0], "boss_grimoire_0", 224, False, 0.50, 0.82),
        (b12_cells[1], "boss_reactor_0", 236, False, 0.50, 0.88),
        (b34_cells[0], "boss_coach_0", 236, False, 0.48, 0.88),
        (b34_cells[1], "boss_clock_0", 248, False, 0.50, 0.84),
    ]
    for cell, name, th, vglow, ax, ay in boss_defs:
        rgba = resize_pixel_crisp(chroma_key_hd(cell, keep_violet_glow=vglow), target_h=th)
        specs.append((name, rgba, ax, ay))

    # 8 Town & Dungeon Props (matching exact spriteKeys in actRegistry.ts & entitySync.ts!)
    prop_cells = slice_grid_cells(os.path.join(RAW_DIR, "props.jpg"), 2, 4)
    prop_defs = [
        ("prop_bookshelf_0", 132, 0.50, 0.90),
        ("prop_forge_hearth_0", 138, 0.50, 0.90),
        ("prop_stall_0", 132, 0.50, 0.90),
        ("lamp_0", 136, 0.50, 0.95),
        ("chest_0", 72, 0.50, 0.84),
        ("crate_0", 68, 0.50, 0.84),
        ("shrine_0", 96, 0.50, 0.88),
        ("prop_banner_0", 84, 0.50, 0.72),
    ]
    for cell, (name, th, ax, ay) in zip(prop_cells, prop_defs):
        rgba = resize_pixel_crisp(chroma_key_hd(cell), target_h=th)
        specs.append((name, rgba, ax, ay))

    # 4 Core Arcane Weapons (crisp held weapon overlay scale!)
    wpn_cells = slice_grid_cells(os.path.join(RAW_DIR, "weapons.jpg"), 2, 2)
    wpn_defs = [
        ("wpn_pen_blade_0", 88, 0.24, 0.50),
        ("wpn_cube_gun_0", 72, 0.28, 0.54),
        ("wpn_alch_cannon_0", 84, 0.34, 0.54),
        ("wpn_star_staff_0", 96, 0.32, 0.50),
    ]
    for cell, (name, tw, ax, ay) in zip(wpn_cells, wpn_defs):
        rgba = resize_pixel_crisp(chroma_key_hd(cell), target_w=tw)
        specs.append((name, rgba, ax, ay))

    specs_sorted = sorted(specs, key=lambda item: item[1].shape[0], reverse=True)
    pad = 4
    atlas_w = 1600
    cx, cy, row_h = pad, pad, 0
    placements = []
    for name, rgba, ax, ay in specs_sorted:
        sh, sw, _ = rgba.shape
        if cx + sw + pad > atlas_w:
            cx = pad
            cy += row_h + pad
            row_h = 0
        placements.append((name, rgba, cx, cy, sw, sh, ax, ay))
        cx += sw + pad
        row_h = max(row_h, sh)
    atlas_h = cy + row_h + pad

    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames = {}
    for name, rgba, gx, gy, sw, sh, ax, ay in placements:
        im = Image.fromarray(rgba)
        atlas.paste(im, (gx, gy), im)
        frames[name] = {"x": gx, "y": gy, "w": sw, "h": sh, "ax": ax, "ay": ay}

    frames["prop_weapon_rack_0"] = dict(frames["prop_stall_0"])

    out_png = os.path.join(ASSETS_DIR, "v6_world_atlas.png")
    out_json = os.path.join(ASSETS_DIR, "v6_world_atlas.json")
    atlas.save(out_png)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({"atlas": "v6_world_atlas.png", "mode": "pixel", "width": atlas_w, "height": atlas_h, "frames": frames}, f, indent=2)
    print(f"Compiled v6_world_atlas: {atlas_w}x{atlas_h} ({len(frames)} sprites)")


# ---------------------------------------------------------------------------
# 3. PRODUCTION 4x4 SEAMLESS TILESET + HI-RES CENTERPIECE MEDALLIONS (`v6_tileset_atlas.png`)
# Exact 40x40 native pixel tiles matching TILE_SIZE=40px 1:1 + crisp 160x160 medallions!
# ---------------------------------------------------------------------------
def build_v6_tileset_atlas():
    src = Image.open(os.path.join(RAW_DIR, "tileset_4x4.jpg")).convert("RGB")
    W, H = src.size
    tile_sz = 40  # Exact 1:1 match to sim/world/tileGrid.ts TILE_SIZE = 40!
    med_sz = 160  # Crisp 1:1 medallion resolution for Plaza Astrolabe & Trial Spire Center Seal!
    atlas_w = tile_sz * 4 + med_sz * 2  # 480x160 compact strip!
    atlas_h = tile_sz * 4               # 160px tall
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 255))
    tile_names = [
        "tile_plaza_sandstone", "tile_plaza_marble", "tile_plaza_carpet", "tile_plaza_astrolabe",
        "tile_ch1_mossy", "tile_ch1_pages", "tile_ch1_wall", "tile_ch1_window",
        "tile_ch2_slate", "tile_ch2_grate", "tile_ch3_wood", "tile_ch3_pillar",
        "tile_ch4_starstone", "tile_ch4_gears", "tile_ch4_wall", "tile_ch4_compass",
    ]
    frames = {}
    hi_crops = {}
    for idx, name in enumerate(tile_names):
        r, c = idx // 4, idx % 4
        x0 = int(round(c * W / 4)) + 4
        y0 = int(round(r * H / 4)) + 4
        x1 = int(round((c + 1) * W / 4)) - 4
        y1 = int(round((r + 1) * H / 4)) - 4
        raw_crop = src.crop((x0, y0, x1, y1))
        if name in ("tile_plaza_astrolabe", "tile_ch4_compass"):
            hi_crops[name] = raw_crop
        crop = raw_crop.resize((tile_sz, tile_sz), Image.Resampling.LANCZOS)
        crop = crop.filter(ImageFilter.UnsharpMask(radius=0.8, percent=120, threshold=2))
        atlas.paste(crop, (c * tile_sz, r * tile_sz))
        frames[name] = {"x": c * tile_sz, "y": r * tile_sz, "w": tile_sz, "h": tile_sz}

    # Pack razor-sharp 160x160 centerpiece medallions directly beside the 4x4 grid!
    for mi, (base_name, hi_name) in enumerate([
        ("tile_plaza_astrolabe", "tile_plaza_astrolabe_hi"),
        ("tile_ch4_compass", "tile_ch4_compass_hi"),
    ]):
        med = hi_crops[base_name].resize((med_sz, med_sz), Image.Resampling.LANCZOS)
        med = med.filter(ImageFilter.UnsharpMask(radius=1.0, percent=140, threshold=2))
        gx = tile_sz * 4 + mi * med_sz
        atlas.paste(med, (gx, 0))
        frames[hi_name] = {"x": gx, "y": 0, "w": med_sz, "h": med_sz}

    out_png = os.path.join(ASSETS_DIR, "v6_tileset_atlas.png")
    out_json = os.path.join(ASSETS_DIR, "v6_tileset_atlas.json")
    atlas.save(out_png)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({"atlas": "v6_tileset_atlas.png", "mode": "pixel", "width": atlas_w, "height": atlas_h, "frames": frames}, f, indent=2)
    print(f"Compiled v6_tileset_atlas: {atlas_w}x{atlas_h} ({len(frames)} tiles/medallions)")


# ---------------------------------------------------------------------------
# 4. PRODUCTION 50 UI ICONS (`ui_atlas.png` / `.json`)
# ---------------------------------------------------------------------------
def draw_hud_symbol_48(kind):
    im = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    INK = (20, 16, 36, 255)
    GOLD = (228, 174, 68, 255)
    GOLD_HI = (255, 238, 168, 255)
    GOLD_SH = (132, 84, 30, 255)
    CYAN = (56, 217, 255, 255)
    CYAN_HI = (210, 250, 255, 255)
    CYAN_SH = (26, 92, 152, 255)
    CRIMSON = (196, 44, 62, 255)
    CRIMSON_SH = (112, 20, 38, 255)
    GREEN = (62, 224, 120, 255)
    WOOD = (126, 82, 48, 255)
    WOOD_SH = (74, 46, 28, 255)
    NAVY = (44, 60, 108, 255)

    def poly_ink(pts, fill, width=3):
        d.polygon(pts, fill=fill)
        d.line(pts + [pts[0]], fill=INK, width=width, joint="curve")

    if kind == "icon_ui_tower":
        poly_ink([(16, 42), (18, 18), (30, 18), (32, 42)], NAVY)
        poly_ink([(13, 20), (24, 5), (35, 20)], (58, 76, 134, 255))
        d.rectangle([21, 24, 27, 32], fill=GOLD_HI, outline=INK, width=2)
        d.polygon([(24, 2), (26, 6), (24, 9), (22, 6)], fill=CYAN_HI)
    elif kind == "icon_ui_portal":
        d.ellipse([6, 6, 42, 42], fill=CYAN_SH, outline=INK, width=3)
        d.ellipse([11, 11, 37, 37], fill=(92, 54, 168, 255), outline=CYAN, width=3)
        d.ellipse([17, 17, 31, 31], fill=CYAN_HI, outline=CYAN, width=2)
        d.ellipse([21, 21, 27, 27], fill=(24, 16, 52, 255))
    elif kind == "icon_ui_door":
        d.rounded_rectangle([11, 8, 37, 43], radius=12, fill=WOOD, outline=INK, width=3)
        d.rounded_rectangle([15, 12, 33, 41], radius=8, fill=WOOD_SH, outline=GOLD_SH, width=2)
        d.ellipse([27, 25, 32, 30], fill=GOLD_HI, outline=INK, width=1)
    elif kind == "icon_ui_sword":
        poly_ink([(10, 38), (14, 34), (38, 10), (42, 6), (38, 14), (16, 36)], CYAN)
        d.line([(16, 32), (37, 11)], fill=CYAN_HI, width=2)
        poly_ink([(11, 27), (21, 37), (18, 40), (8, 30)], GOLD)
        d.line([(7, 41), (14, 34)], fill=GOLD_SH, width=4)
    elif kind == "icon_ui_dash":
        poly_ink([(14, 12), (24, 12), (24, 28), (38, 30), (38, 38), (12, 38)], NAVY)
        d.rectangle([14, 12, 24, 17], fill=GOLD, outline=INK, width=2)
        poly_ink([(6, 16), (17, 18), (15, 25), (4, 23)], CYAN_HI)
        d.line([(5, 29), (12, 29)], fill=CYAN, width=3)
        d.line([(7, 34), (11, 34)], fill=CYAN, width=2)
    elif kind == "icon_ui_star":
        pts = []
        for i in range(16):
            a = i * math.pi / 8 - math.pi / 2
            rr = 20 if i % 4 == 0 else (13 if i % 2 == 0 else 7)
            pts.append((24 + math.cos(a) * rr, 24 + math.sin(a) * rr))
        poly_ink(pts, GOLD, width=2)
        d.ellipse([19, 19, 29, 29], fill=GOLD_HI)
    elif kind == "icon_ui_crown":
        poly_ink([(7, 35), (6, 15), (16, 23), (24, 10), (32, 23), (42, 15), (41, 35)], GOLD)
        d.rectangle([8, 32, 40, 38], fill=GOLD_SH, outline=INK, width=2)
        d.ellipse([20, 24, 28, 32], fill=CRIMSON, outline=INK, width=2)
        d.ellipse([10, 26, 15, 31], fill=CYAN, outline=INK, width=1)
        d.ellipse([33, 26, 38, 31], fill=CYAN, outline=INK, width=1)
    elif kind == "icon_ui_trophy":
        d.arc([6, 11, 18, 26], start=90, end=270, fill=GOLD, width=4)
        d.arc([30, 11, 42, 26], start=270, end=90, fill=GOLD, width=4)
        poly_ink([(12, 9), (36, 9), (33, 27), (24, 32), (15, 27)], GOLD)
        d.rectangle([21, 30, 27, 37], fill=GOLD_SH, outline=INK, width=2)
        d.rectangle([13, 36, 35, 42], fill=GOLD, outline=INK, width=2)
        d.ellipse([20, 15, 28, 23], fill=GOLD_HI)
    elif kind == "icon_ui_gear":
        for i in range(8):
            a = i * math.pi / 4
            tx, ty = 24 + math.cos(a) * 16, 24 + math.sin(a) * 16
            d.rectangle([tx - 4, ty - 4, tx + 4, ty + 4], fill=GOLD, outline=INK, width=2)
        d.ellipse([10, 10, 38, 38], fill=GOLD, outline=INK, width=3)
        d.ellipse([17, 17, 31, 31], fill=(32, 26, 48, 255), outline=INK, width=2)
    elif kind == "icon_ui_music":
        d.rectangle([18, 9, 38, 16], fill=GOLD, outline=INK, width=2)
        d.rectangle([18, 14, 22, 34], fill=GOLD, outline=INK, width=2)
        d.rectangle([34, 14, 38, 31], fill=GOLD, outline=INK, width=2)
        d.ellipse([10, 29, 23, 39], fill=GOLD_HI, outline=INK, width=2)
        d.ellipse([26, 26, 39, 36], fill=GOLD_HI, outline=INK, width=2)
    elif kind == "icon_ui_mute":
        d.rectangle([18, 11, 36, 17], fill=GOLD_SH, outline=INK, width=2)
        d.rectangle([18, 15, 22, 34], fill=GOLD_SH, outline=INK, width=2)
        d.ellipse([11, 29, 23, 39], fill=GOLD_SH, outline=INK, width=2)
        d.line([(8, 8), (40, 40)], fill=INK, width=7)
        d.line([(9, 9), (39, 39)], fill=CRIMSON, width=4)
    elif kind == "icon_ui_fullscreen":
        for sx, sy in [(-1, -1), (1, -1), (-1, 1), (1, 1)]:
            cx, cy = 24 + sx * 14, 24 + sy * 14
            d.line([(cx, cy), (cx - sx * 9, cy)], fill=GOLD_HI, width=4)
            d.line([(cx, cy), (cx, cy - sy * 9)], fill=GOLD_HI, width=4)
            d.line([(cx, cy), (cx - sx * 6, cy - sy * 6)], fill=GOLD, width=3)
    elif kind == "icon_ui_save":
        d.rounded_rectangle([10, 9, 36, 41], radius=4, fill=WOOD, outline=INK, width=3)
        d.rectangle([14, 13, 32, 37], fill=(238, 224, 190, 255), outline=GOLD_SH, width=2)
        d.line([(24, 32), (40, 10)], fill=INK, width=5)
        d.line([(24, 32), (40, 10)], fill=CYAN_HI, width=2)
    elif kind == "icon_ui_lock":
        d.arc([14, 6, 34, 26], start=180, end=360, fill=INK, width=7)
        d.arc([14, 6, 34, 26], start=180, end=360, fill=GOLD_HI, width=3)
        d.rounded_rectangle([10, 19, 38, 42], radius=4, fill=GOLD, outline=INK, width=3)
        d.ellipse([21, 26, 27, 32], fill=INK)
        d.rectangle([22, 30, 26, 36], fill=INK)
    elif kind == "icon_ui_unlock":
        d.arc([20, 5, 40, 25], start=180, end=350, fill=INK, width=7)
        d.arc([20, 5, 40, 25], start=180, end=350, fill=GOLD_HI, width=3)
        d.rounded_rectangle([10, 20, 38, 42], radius=4, fill=GOLD_HI, outline=INK, width=3)
        d.ellipse([21, 27, 27, 33], fill=INK)
        d.rectangle([22, 31, 26, 37], fill=INK)
    elif kind == "icon_ui_check":
        d.line([(9, 25), (19, 36), (39, 13)], fill=INK, width=10, joint="curve")
        d.line([(10, 25), (19, 35), (38, 14)], fill=GREEN, width=5, joint="curve")
    elif kind == "icon_ui_warn":
        poly_ink([(24, 7), (43, 40), (5, 40)], GOLD, width=3)
        d.rectangle([22, 18, 26, 30], fill=INK)
        d.rectangle([22, 33, 26, 37], fill=INK)
    elif kind == "icon_ui_wax_seal":
        d.ellipse([6, 6, 42, 42], fill=CRIMSON_SH, outline=INK, width=3)
        d.ellipse([10, 10, 38, 38], fill=CRIMSON, outline=GOLD_SH, width=2)
        pts = []
        for i in range(16):
            a = i * math.pi / 8
            rr = 11 if i % 2 == 0 else 5
            pts.append((24 + math.cos(a) * rr, 24 + math.sin(a) * rr))
        d.polygon(pts, fill=GOLD_HI)
    return im


def build_ui_atlas():
    icon_sz = 48
    icons_8a_keys = [
        "icon_head", "icon_body", "icon_hands", "icon_feet",
        "icon_accessory", "icon_wpn_pen", "icon_wpn_cube", "icon_wpn_cannon",
        "icon_wpn_staff", "icon_potion", "icon_gem_red", "icon_gem_yellow",
        "icon_gem_green", "icon_gem_purple", "icon_rune", "icon_credits",
    ]
    icons_8b_keys = [
        "icon_enhance_stone", "icon_mat_crystal", "icon_mat_iron", "icon_mat_paper",
        "icon_mat_stardust", "icon_core_ch1", "icon_core_ch2", "icon_core_ch3",
        "icon_core_ch4", "icon_ui_crest", "icon_ui_scroll", "icon_ui_bag",
        "icon_ui_anvil", "icon_ui_armory", "icon_ui_shop", "icon_ui_paw",
    ]
    icons_8c_keys = [
        "icon_ui_tower", "icon_ui_portal", "icon_ui_door", "icon_ui_sword",
        "icon_ui_dash", "icon_ui_star", "icon_ui_crown", "icon_ui_trophy",
        "icon_ui_gear", "icon_ui_music", "icon_ui_mute", "icon_ui_fullscreen",
        "icon_ui_save", "icon_ui_lock", "icon_ui_unlock", "icon_ui_check",
        "icon_ui_warn", "icon_ui_wax_seal",
    ]

    all_icons = []
    cells_8a = slice_grid_cells(os.path.join(RAW_DIR, "ui_icons_8a.jpg"), 4, 4)
    for key, cell in zip(icons_8a_keys, cells_8a):
        if key == "icon_gem_purple":
            rgba_raw = chroma_key_hd(cell, allow_interior_holes=False, keep_violet_glow=True)
            filled = binary_fill_holes(rgba_raw[:, :, 3] > 0)
            rgba_raw[filled, 3] = 255
            rgba = resize_pixel_crisp(rgba_raw, max_box=(44, 44), wipe_pink=False)
        else:
            rgba = resize_pixel_crisp(chroma_key_hd(cell), max_box=(44, 44), wipe_pink=True)
        tile = Image.new("RGBA", (icon_sz, icon_sz), (0, 0, 0, 0))
        sp = Image.fromarray(rgba)
        tile.paste(sp, ((icon_sz - sp.width) // 2, (icon_sz - sp.height) // 2), sp)
        all_icons.append((key, tile))

    cells_8b = slice_grid_cells(os.path.join(RAW_DIR, "ui_icons_8b.jpg"), 4, 4)
    for key, cell in zip(icons_8b_keys, cells_8b):
        rgba = resize_pixel_crisp(chroma_key_hd(cell), max_box=(44, 44))
        tile = Image.new("RGBA", (icon_sz, icon_sz), (0, 0, 0, 0))
        sp = Image.fromarray(rgba)
        tile.paste(sp, ((icon_sz - sp.width) // 2, (icon_sz - sp.height) // 2), sp)
        all_icons.append((key, tile))

    for key in icons_8c_keys:
        all_icons.append((key, draw_hud_symbol_48(key)))

    cols, rows = 10, 5
    atlas = Image.new("RGBA", (cols * icon_sz, rows * icon_sz), (0, 0, 0, 0))
    frames = {}
    for idx, (key, tile) in enumerate(all_icons):
        r, c = idx // cols, idx % cols
        atlas.paste(tile, (c * icon_sz, r * icon_sz), tile)
        frames[key] = {"x": c * icon_sz, "y": r * icon_sz, "w": icon_sz, "h": icon_sz}

    out_png = os.path.join(ASSETS_DIR, "ui_atlas.png")
    out_json = os.path.join(ASSETS_DIR, "ui_atlas.json")
    atlas.save(out_png)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({"atlas": "ui_atlas.png", "mode": "pixel", "width": cols * icon_sz, "height": rows * icon_sz, "frames": frames}, f, indent=2)
    print(f"Compiled ui_atlas: {cols*icon_sz}x{rows*icon_sz} ({len(frames)} icons)")


if __name__ == "__main__":
    os.makedirs(ASSETS_DIR, exist_ok=True)
    build_v6_hero_atlas()
    build_v6_world_atlas()
    build_v6_tileset_atlas()
    build_ui_atlas()
    print("=== V6 PRODUCTION ATLASES READY IN src/assets/ ===")
