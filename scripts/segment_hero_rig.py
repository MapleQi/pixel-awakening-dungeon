#!/usr/bin/env python3
"""
Surgical Anatomical Rig Segmenter for 《星辉异象录》 Protagonist (Scheme A — True 60 FPS 2D Skeletal Rig).
Extracts 9 overlapping, ball-jointed hand-painted rig parts directly from the 247x506 HD Pose-1 Hero artwork
so every single limb shares 100% identical ink weight, painterly shading, and zero seams under rotation:
  - rig_hero_head      (pivot: neck center tucked neatly behind crimson scarf)
  - rig_hero_torso     (crimson scarf + navy gold-trimmed coat + belt + rounded shoulder/hip underlap)
  - rig_hero_arm_front (near sleeved arm + gold cuff + leather glove, rounded navy shoulder cap)
  - rig_hero_arm_back  (far sleeved arm + leather glove, rounded shoulder cap behind torso)
  - rig_hero_thigh_f   (near upper trouser thigh, clean trouser top + rounded hip & knee caps)
  - rig_hero_boot_f    (near cuffed walnut leather boot, rounded knee cap)
  - rig_hero_thigh_b   (far upper trouser thigh, clean trouser top + rounded hip & knee caps)
  - rig_hero_boot_b    (far cuffed walnut leather boot, rounded knee cap)
  - rig_hero_cape      (smooth horizontal crimson-and-gold cloth strip for PixiJS v8 MeshRope 6-node physics!)
"""
from __future__ import annotations
import math
import os
import numpy as np
from PIL import Image, ImageDraw

OUTLINE = (30, 18, 13, 255)
NAVY_FILL = (47, 66, 94, 255)
NAVY_SHADOW = (34, 48, 70, 255)
TROUSER_FILL = (46, 44, 47, 255)
TROUSER_SHADOW = (32, 30, 34, 255)


def _polygon_mask(h: int, w: int, pts: list[tuple[float, float]]) -> np.ndarray:
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return np.array(m) > 127


def _extract_masked(src_arr: np.ndarray, mask: np.ndarray) -> Image.Image:
    out = src_arr.copy()
    out[~mask, 3] = 0
    return Image.fromarray(out)


def _paint_joint_cap(
    img: Image.Image,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    fill_col: tuple[int, int, int, int],
    outline_col: tuple[int, int, int, int] = OUTLINE,
    outline_w: int = 3,
    behind: bool = True,
) -> Image.Image:
    """Adds a clean Spine2D-style rounded ball-joint cap so limbs NEVER open a gap when rotated."""
    cap = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(cap)
    dr.ellipse([cx - rx - outline_w, cy - ry - outline_w, cx + rx + outline_w, cy + ry + outline_w], fill=outline_col)
    dr.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill_col)
    if behind:
        cap.alpha_composite(img)
        return cap
    res = img.copy()
    res.alpha_composite(cap)
    return res


def _crop_around_pivot(
    img: Image.Image,
    pivot_x: float,
    pivot_y: float,
    scale: float,
    pad: int = 4,
) -> tuple[Image.Image, float, float]:
    """
    Tight-crops a rig part, rescales by `scale`, and returns `(resized_img, anchor_x_norm, anchor_y_norm)`
    so PixiJS Sprite `.anchor.set(ax, ay)` lands on the EXACT anatomical joint pixel!
    """
    arr = np.array(img)
    mask = arr[:, :, 3] > 20
    if not np.any(mask):
        return Image.new("RGBA", (16, 16), (0, 0, 0, 0)), 0.5, 0.5
    ys, xs = np.where(mask)
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(arr.shape[1], int(xs.max()) + 1 + pad)
    y1 = min(arr.shape[0], int(ys.max()) + 1 + pad)
    cropped = img.crop((x0, y0, x1, y1))

    cw, ch = cropped.size
    ax = (pivot_x - x0) / max(1, cw)
    ay = (pivot_y - y0) / max(1, ch)

    nw = max(4, int(round(cw * scale)))
    nh = max(4, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    return resized, round(ax, 4), round(ay, 4)


def _paint_meshrope_cape_texture(w: int = 160, h: int = 72) -> Image.Image:
    """
    Paints a rich hand-painted dark-crimson & gilded-gold academy cape ribbon texture
    matching the exact palette and dark-espresso ink outline of our protagonist!
    Left edge (x=0) attaches at the shoulders behind the crimson scarf; right edge (x=w) is the
    scalloped, gold-trimmed fluttering cape hem driven by PixiJS v8 MeshRope (6 physics nodes!).
    """
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(img)

    pts_outer = [
        (2, 22),
        (38, 14),
        (96, 8),
        (148, 5),
        (157, 16),
        (150, 34),
        (157, 52),
        (146, 66),
        (94, 63),
        (38, 57),
        (2, 49),
    ]
    dr.polygon(pts_outer, fill=(28, 16, 11, 255))

    pts_inner = [
        (5, 25),
        (40, 18),
        (96, 12),
        (145, 9),
        (153, 18),
        (146, 35),
        (153, 50),
        (143, 62),
        (94, 59),
        (40, 53),
        (5, 46),
    ]
    dr.polygon(pts_inner, fill=(142, 37, 40, 255))

    arr = np.array(img, dtype=np.float32)
    yy, xx = np.indices((h, w))
    inside = (arr[:, :, 0] > 90) & (arr[:, :, 3] > 200)
    pleat = np.sin((yy * 0.22) - (xx * 0.045)) * 16.0
    v_grad = (yy / float(h) - 0.35) * -32.0
    h_grad = (xx / float(w)) * 12.0
    delta = pleat + v_grad + h_grad
    arr[inside, 0] = np.clip(arr[inside, 0] + delta[inside], 68, 198)
    arr[inside, 1] = np.clip(arr[inside, 1] + delta[inside] * 0.32, 18, 72)
    arr[inside, 2] = np.clip(arr[inside, 2] + delta[inside] * 0.34, 20, 74)
    img = Image.fromarray(arr.astype(np.uint8))
    dr = ImageDraw.Draw(img)

    gold_hi = (224, 180, 92, 255)
    gold_lo = (168, 122, 48, 255)
    dr.line([(8, 25), (42, 18), (96, 12), (144, 10)], fill=gold_hi, width=3)
    dr.line([(8, 46), (42, 53), (94, 59), (142, 62)], fill=gold_lo, width=3)
    dr.line([(142, 11), (150, 19), (143, 35), (149, 50), (141, 61)], fill=gold_hi, width=3)
    dr.polygon([(126, 35), (133, 28), (140, 35), (133, 42)], outline=gold_hi, fill=(116, 28, 32, 255))
    return img


def segment_hero_rig(
    hero_pose1_rgba: Image.Image, target_height: int = 220
) -> tuple[dict[str, Image.Image], dict[str, tuple[float, float]]]:
    """
    Takes the tight-cropped Pose 1 Hero RGBA (247x506) and produces 9 overlapping Retina rig textures
    plus their exact normalized joint anchors `(ax, ay)`.
    """
    src = hero_pose1_rgba.convert("RGBA")
    w, h = src.size
    arr = np.array(src)
    scale = target_height / float(h)

    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    yy, xx = np.indices((h, w))

    # Strict scarlet/burgundy scarf classifier (g < 82 protects warm peach skin & chestnut hair 100%!)
    is_scarf_red = (r - g > 56) & (r - b > 42) & (r > 95) & (g < 85)
    is_crimson_cloth = (r - g > 44) & (r - b > 34) & (r > 88) & (g < 92)
    is_skin_peach = (r > 180) & (g > 130) & (b > 95) & (r - b > 40)

    # 1. HEAD (100% intact hair, cheeks, and chin; only strip true scarlet scarf pixels below y=154)
    head_poly = _polygon_mask(h, w, [(44, 0), (247, 0), (247, 178), (175, 178), (125, 174), (80, 166), (44, 130)])
    head_mask = head_poly & ~((yy >= 152) & is_scarf_red)
    head_raw = _extract_masked(arr, head_mask)
    head_raw = _paint_joint_cap(head_raw, 152, 168, 19, 13, (226, 178, 142, 255), OUTLINE, 2, behind=True)

    # 2. TORSO (Crimson scarf collar + navy coat + belt + coat tails; NO chin/hair specks above scarf!)
    torso_poly = _polygon_mask(
        h,
        w,
        [
            (96, 156),
            (196, 156),
            (206, 186),
            (210, 212),
            (202, 240),
            (206, 286),
            (205, 344),
            (168, 348),
            (156, 316),
            (142, 348),
            (103, 344),
            (104, 288),
            (113, 244),
            (100, 218),
            (84, 198),
        ],
    )
    # Keep ONLY true scarlet scarf above y=180 (removes any leftover chin/hair outline completely!)
    torso_mask = torso_poly & ~((yy < 180) & (~is_scarf_red))
    torso_raw = _extract_masked(arr, torso_mask)
    torso_raw = _paint_joint_cap(torso_raw, 108, 228, 17, 18, NAVY_SHADOW, OUTLINE, 3, behind=True)
    torso_raw = _paint_joint_cap(torso_raw, 196, 228, 15, 17, NAVY_SHADOW, OUTLINE, 3, behind=True)
    torso_raw = _paint_joint_cap(torso_raw, 152, 330, 38, 20, TROUSER_SHADOW, OUTLINE, 2, behind=True)

    # 3. FRONT ARM — 2-BONE ARTICULATED (Pure Navy Upper Sleeve -> Elbow Ball Joint at y=274 -> Gold Cuff + Leather Glove!)
    arm_f_upper_poly = _polygon_mask(
        h,
        w,
        [
            (84, 216),
            (118, 216),
            (116, 248),
            (104, 280),
            (63, 280),
            (72, 232),
        ],
    )
    arm_f_upper_mask = arm_f_upper_poly & (~is_crimson_cloth)
    arm_f_upper_raw = _extract_masked(arr, arm_f_upper_mask)
    arm_f_upper_raw = _paint_joint_cap(arm_f_upper_raw, 100, 228, 17, 17, NAVY_FILL, OUTLINE, 3, behind=True)
    arm_f_upper_raw = _paint_joint_cap(arm_f_upper_raw, 87, 274, 15, 13, NAVY_FILL, OUTLINE, 3, behind=True)

    arm_f_fore_poly = _polygon_mask(
        h,
        w,
        [
            (61, 266),
            (105, 266),
            (108, 346),
            (94, 362),
            (64, 358),
            (61, 286),
        ],
    )
    arm_f_fore_mask = arm_f_fore_poly & (~is_crimson_cloth)
    arm_f_fore_raw = _extract_masked(arr, arm_f_fore_mask)
    arm_f_fore_raw = _paint_joint_cap(arm_f_fore_raw, 87, 274, 15, 13, NAVY_FILL, OUTLINE, 3, behind=True)

    # 4. BACK ARM — 2-BONE ARTICULATED (Pure Navy Upper Sleeve -> Elbow Ball Joint at y=274 -> Forearm + Leather Glove!)
    arm_b_upper_poly = _polygon_mask(
        h,
        w,
        [
            (192, 214),
            (218, 214),
            (235, 280),
            (196, 280),
            (194, 240),
        ],
    )
    arm_b_upper_mask = arm_b_upper_poly & (~is_crimson_cloth)
    arm_b_upper_raw = _extract_masked(arr, arm_b_upper_mask)
    arm_b_upper_raw = _paint_joint_cap(arm_b_upper_raw, 204, 228, 15, 16, NAVY_SHADOW, OUTLINE, 3, behind=True)
    arm_b_upper_raw = _paint_joint_cap(arm_b_upper_raw, 215, 274, 14, 13, NAVY_SHADOW, OUTLINE, 3, behind=True)

    arm_b_fore_poly = _polygon_mask(
        h,
        w,
        [
            (196, 266),
            (236, 266),
            (244, 352),
            (204, 356),
            (198, 286),
        ],
    )
    arm_b_fore_mask = arm_b_fore_poly & (~is_crimson_cloth)
    arm_b_fore_raw = _extract_masked(arr, arm_b_fore_mask)
    arm_b_fore_raw = _paint_joint_cap(arm_b_fore_raw, 215, 274, 14, 13, NAVY_SHADOW, OUTLINE, 3, behind=True)

    # 5. FRONT LEG — 2-BONE ARTICULATED (Pure dark trousers below coat hem y>=342 + rounded hip cap!)
    thigh_f_poly = _polygon_mask(
        h,
        w,
        [
            (100, 344),
            (152, 344),
            (148, 378),
            (136, 418),
            (90, 418),
            (96, 368),
        ],
    )
    thigh_f_mask = thigh_f_poly & (~is_crimson_cloth) & (~is_skin_peach)
    thigh_f_raw = _extract_masked(arr, thigh_f_mask)
    # Clean rounded trouser thigh top tucked behind torso coat hem!
    thigh_f_raw = _paint_joint_cap(thigh_f_raw, 126, 344, 22, 20, TROUSER_FILL, OUTLINE, 2, behind=True)
    thigh_f_raw = _paint_joint_cap(thigh_f_raw, 114, 410, 18, 14, TROUSER_FILL, OUTLINE, 2, behind=True)

    boot_f_poly = _polygon_mask(
        h,
        w,
        [
            (84, 398),
            (138, 398),
            (126, 466),
            (122, 498),
            (72, 498),
            (74, 456),
        ],
    )
    boot_f_raw = _extract_masked(arr, boot_f_poly)
    boot_f_raw = _paint_joint_cap(boot_f_raw, 112, 408, 17, 13, (118, 76, 48, 255), OUTLINE, 2, behind=True)

    # 6. BACK LEG — 2-BONE ARTICULATED (Pure dark trousers below coat hem y>=342 + rounded hip cap!)
    thigh_b_poly = _polygon_mask(
        h,
        w,
        [
            (154, 344),
            (204, 344),
            (212, 378),
            (208, 418),
            (164, 418),
            (154, 366),
        ],
    )
    thigh_b_mask = thigh_b_poly & (~is_crimson_cloth) & (~is_skin_peach)
    thigh_b_raw = _extract_masked(arr, thigh_b_mask)
    thigh_b_raw = _paint_joint_cap(thigh_b_raw, 176, 344, 22, 20, TROUSER_SHADOW, OUTLINE, 2, behind=True)
    thigh_b_raw = _paint_joint_cap(thigh_b_raw, 186, 410, 18, 14, TROUSER_SHADOW, OUTLINE, 2, behind=True)

    boot_b_poly = _polygon_mask(
        h,
        w,
        [
            (160, 400),
            (212, 400),
            (238, 468),
            (238, 496),
            (164, 496),
            (162, 444),
        ],
    )
    boot_b_raw = _extract_masked(arr, boot_b_poly)
    boot_b_raw = _paint_joint_cap(boot_b_raw, 186, 408, 17, 13, (106, 68, 42, 255), OUTLINE, 2, behind=True)

    specs = [
        ("rig_hero_head", head_raw, 152.0, 164.0),
        ("rig_hero_torso", torso_raw, 152.0, 326.0),
        ("rig_hero_upperarm_f", arm_f_upper_raw, 100.0, 228.0),
        ("rig_hero_forearm_f", arm_f_fore_raw, 87.0, 274.0),
        ("rig_hero_upperarm_b", arm_b_upper_raw, 204.0, 228.0),
        ("rig_hero_forearm_b", arm_b_fore_raw, 215.0, 274.0),
        ("rig_hero_thigh_f", thigh_f_raw, 126.0, 338.0),
        ("rig_hero_boot_f", boot_f_raw, 112.0, 408.0),
        ("rig_hero_thigh_b", thigh_b_raw, 176.0, 338.0),
        ("rig_hero_boot_b", boot_b_raw, 186.0, 408.0),
    ]

    textures: dict[str, Image.Image] = {}
    anchors: dict[str, tuple[float, float]] = {}
    for key, raw_im, px, py in specs:
        im, ax, ay = _crop_around_pivot(raw_im, px, py, scale, pad=4)
        textures[key] = im
        anchors[key] = (ax, ay)

    textures["rig_hero_cape"] = _paint_meshrope_cape_texture(160, 72)
    anchors["rig_hero_cape"] = (0.04, 0.5)

    return textures, anchors


def render_pose_proof(
    textures: dict[str, Image.Image],
    anchors: dict[str, tuple[float, float]],
    out_path: str,
) -> None:
    """
    Renders isolated rig parts (top row) AND 5 biomechanically accurate poses (bottom row):
      1. IDLE        — natural balanced heroic stand
      2. RUN_A       — front leg reaches forward (knee straight), back leg kicks behind (knee bent!)
      3. RUN_B       — opposite stride (back leg forward, front leg kicks behind!)
      4. COMBO_1_UP  — sword arm raised high overhead for anticipation windup!
      5. COMBO_1_HIT — torso twisted forward, sword arm whipped forward into strike!
    """
    canvas = Image.new("RGBA", (1280, 560), (42, 29, 21, 255))
    arr = np.array(canvas)
    yy, xx = np.indices((560, 1280))
    arr[((xx // 16) + (yy // 16)) % 2 == 0] = [54, 38, 28, 255]
    canvas = Image.fromarray(arr)

    x_cur = 14
    for key in [
        "rig_hero_head",
        "rig_hero_torso",
        "rig_hero_upperarm_f",
        "rig_hero_forearm_f",
        "rig_hero_upperarm_b",
        "rig_hero_forearm_b",
        "rig_hero_thigh_f",
        "rig_hero_boot_f",
        "rig_hero_thigh_b",
        "rig_hero_boot_b",
        "rig_hero_cape",
    ]:
        im = textures[key]
        ax, ay = anchors[key]
        canvas.alpha_composite(im, (x_cur, 18))
        px = int(x_cur + im.width * ax)
        py = int(18 + im.height * ay)
        ImageDraw.Draw(canvas).ellipse([px - 3, py - 3, px + 3, py + 3], fill=(255, 60, 60, 255))
        x_cur += im.width + 18

    def draw_rotated(key: str, world_x: float, world_y: float, deg: float, scale_x: float = 1.0, scale_y: float = 1.0):
        im = textures[key]
        ax, ay = anchors[key]
        if scale_x != 1.0 or scale_y != 1.0:
            nw = max(2, int(round(im.width * abs(scale_x))))
            nh = max(2, int(round(im.height * abs(scale_y))))
            im = im.resize((nw, nh), Image.Resampling.LANCZOS)
            if scale_x < 0:
                im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                ax = 1.0 - ax
        pad_sz = max(im.width, im.height) * 3
        tmp = Image.new("RGBA", (pad_sz, pad_sz), (0, 0, 0, 0))
        ox = pad_sz // 2 - int(round(im.width * ax))
        oy = pad_sz // 2 - int(round(im.height * ay))
        tmp.alpha_composite(im, (ox, oy))
        rot = tmp.rotate(-deg, resample=Image.Resampling.BICUBIC)
        canvas.alpha_composite(rot, (int(round(world_x - pad_sz // 2)), int(round(world_y - pad_sz // 2))))

    # Scale offset from 506px raw -> 220px rig
    s = 220.0 / 506.0
    torso_y = 326.0
    # Angles are PixiJS-style clockwise degrees (Y-down):
    #   Negative deg = swings FORWARD (right, +X) / elbow bends naturally FORWARD!
    #   Positive deg = swings BACKWARD (left, -X) / knee bends backward!
    poses = [
        # (label, torso, head, uaf, ef, uab, eb, tf, bf, tb, bb, cape_deg)
        ("IDLE", 0, 0, 2, -16, -2, -14, 0, 0, 0, 0, 128),
        ("RUN_A", 12, -8, 38, -72, -46, -82, -38, 8, 38, 56, 176),
        ("RUN_B", 12, -8, -46, -82, 38, -72, 38, 56, -38, 8, 172),
        ("WINDUP", -22, 10, -138, -56, -32, -55, -20, 16, 26, 24, 148),
        ("SLASH", 24, -14, -46, -4, 58, -48, -42, 10, 44, 34, 184),
    ]

    for idx, (_lbl, tr, hr, uafr, efr, uabr, ebr, tfr, bfr, tbr, bbr, cdeg) in enumerate(poses):
        cx = 138 + idx * 245
        cy = 420
        rad_tr = math.radians(tr)
        # Cape trailing BEHIND back collar!
        draw_rotated("rig_hero_cape", cx - 10, cy - 48, cdeg, scale_x=0.68, scale_y=0.72)

        # Back arm (2-bone shoulder -> elbow -> forearm)
        ab_dx, ab_dy = (204 - 152) * s, (228 - torso_y) * s
        ab_x = cx + ab_dx * math.cos(rad_tr) - ab_dy * math.sin(rad_tr)
        ab_y = cy + ab_dx * math.sin(rad_tr) + ab_dy * math.cos(rad_tr)
        draw_rotated("rig_hero_upperarm_b", ab_x, ab_y, tr + uabr)
        eb_dx, eb_dy = (215 - 204) * s, (274 - 228) * s
        rad_uab = math.radians(tr + uabr)
        eb_x = ab_x + eb_dx * math.cos(rad_uab) - eb_dy * math.sin(rad_uab)
        eb_y = ab_y + eb_dx * math.sin(rad_uab) + eb_dy * math.cos(rad_uab)
        draw_rotated("rig_hero_forearm_b", eb_x, eb_y, tr + uabr + ebr)

        # Back leg (2-bone thigh -> knee -> boot)
        hb_x = cx + (176 - 152) * s
        hb_y = cy + (338 - torso_y) * s
        draw_rotated("rig_hero_thigh_b", hb_x, hb_y, tbr)
        kb_dx, kb_dy = (186 - 176) * s, (408 - 338) * s
        rad_tb = math.radians(tbr)
        kb_x = hb_x + kb_dx * math.cos(rad_tb) - kb_dy * math.sin(rad_tb)
        kb_y = hb_y + kb_dx * math.sin(rad_tb) + kb_dy * math.cos(rad_tb)
        draw_rotated("rig_hero_boot_b", kb_x, kb_y, tbr + bbr)

        # Front leg (2-bone thigh -> knee -> boot)
        hf_x = cx + (126 - 152) * s
        hf_y = cy + (338 - torso_y) * s
        draw_rotated("rig_hero_thigh_f", hf_x, hf_y, tfr)
        kf_dx, kf_dy = (112 - 126) * s, (408 - 338) * s
        rad_tf = math.radians(tfr)
        kf_x = hf_x + kf_dx * math.cos(rad_tf) - kf_dy * math.sin(rad_tf)
        kf_y = hf_y + kf_dx * math.sin(rad_tf) + kf_dy * math.cos(rad_tf)
        draw_rotated("rig_hero_boot_f", kf_x, kf_y, tfr + bfr)

        # Torso
        draw_rotated("rig_hero_torso", cx, cy, tr)

        # Head
        n_dy = (164 - torso_y) * s
        hx = cx - n_dy * math.sin(rad_tr)
        hy = cy + n_dy * math.cos(rad_tr)
        draw_rotated("rig_hero_head", hx, hy, tr + hr)

        # Front arm (2-bone shoulder -> elbow -> forearm)
        af_dx, af_dy = (100 - 152) * s, (228 - torso_y) * s
        af_x = cx + af_dx * math.cos(rad_tr) - af_dy * math.sin(rad_tr)
        af_y = cy + af_dx * math.sin(rad_tr) + af_dy * math.cos(rad_tr)
        draw_rotated("rig_hero_upperarm_f", af_x, af_y, tr + uafr)
        ef_dx, ef_dy = (87 - 100) * s, (274 - 228) * s
        rad_uaf = math.radians(tr + uafr)
        ef_x = af_x + ef_dx * math.cos(rad_uaf) - ef_dy * math.sin(rad_uaf)
        ef_y = af_y + ef_dx * math.sin(rad_uaf) + ef_dy * math.cos(rad_uaf)
        draw_rotated("rig_hero_forearm_f", ef_x, ef_y, tr + uafr + efr)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.save(out_path)
    print(f"[RIG PROOF] Saved 5-pose joint verification sheet -> {out_path}")


if __name__ == "__main__":
    p1_path = r"C:\Users\28324\.gemini\antigravity\brain\8ecbbe76-7e8e-4cad-9418-1804160a5e4c\scratch\hero_p1_raw.png"
    out_proof = r"C:\Users\28324\.gemini\antigravity\brain\8ecbbe76-7e8e-4cad-9418-1804160a5e4c\scratch\hero_rig_pose_proof.png"
    texs, ancs = segment_hero_rig(Image.open(p1_path), 220)
    for k, im in texs.items():
        print(f"  {k:20s}: size={im.size}, anchor={ancs[k]}")
    render_pose_proof(texs, ancs, out_proof)
