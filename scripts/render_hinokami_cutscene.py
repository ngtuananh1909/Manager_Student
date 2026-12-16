"""
Hinokami Kagura: Sun Halo (`ac_anime_demonslayer_hinokami`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_hinokami_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_hinokami_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
"""

from __future__ import annotations

import argparse
import math
import os
import shutil
import subprocess
import sys
import wave
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import signal

CONFIG = {
    "slug": "hinokami",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,  # Syncs with Celebration3D whiteout veil (2380-2400ms peak -> 2400ms AC reveal)
    "sample_rate": 48000,
    "seed": 202609,
    "plate_opening": "scripts/cutscene_assets/hinokami/bg_opening.jpg",
    "plate_aftermath": "scripts/cutscene_assets/hinokami/bg_aftermath.jpg",
    "output_mp4": "public/cutscenes/hinokami.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/hinokami/contact_sheet.png",
    "contact_timestamps_ms": [350, 1450, 2050, 2300, 2410, 3450],
}


def find_ffmpeg() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as exc:
        raise RuntimeError(
            "FFmpeg not found. Install via `pip install imageio-ffmpeg` or `winget install Gyan.FFmpeg`."
        ) from exc


def clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = clamp01((x - edge0) / max(1e-6, edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def build_procedural_shrine_plate(ow: int, oh: int, mode: str) -> np.ndarray:
    """High-detail anime-style procedural moonlit Japanese torii shrine plate (linear float32 [0, 1])."""
    rng = np.random.default_rng(CONFIG["seed"] + (11 if mode == "opening" else 29))
    y = np.linspace(0.0, 1.0, oh, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, ow, dtype=np.float32)[None, :]

    arr = np.zeros((oh, ow, 3), dtype=np.float32)

    if mode == "opening":
        # Deep midnight indigo sky transitioning to warm vermilion-crimson horizon glow
        horizon_glow = np.exp(-(((y - 0.72) / 0.22) ** 2))
        arr[:, :, 0] = 0.03 + 0.05 * y + 0.24 * horizon_glow
        arr[:, :, 1] = 0.025 + 0.03 * y + 0.07 * horizon_glow
        arr[:, :, 2] = 0.11 - 0.05 * y + 0.04 * (1.0 - y) * np.sin(x * math.pi)
    else:
        # Calm moonlit deep-indigo & warm-amber shrine horizon aftermath (dark uncluttered center)
        horizon_glow = np.exp(-(((y - 0.80) / 0.16) ** 2))
        arr[:, :, 0] = 0.025 + 0.04 * y + 0.18 * horizon_glow
        arr[:, :, 1] = 0.025 + 0.035 * y + 0.10 * horizon_glow
        arr[:, :, 2] = 0.10 - 0.04 * y + 0.05 * np.exp(-((y / 0.45) ** 2))

    # Subtle anime moonlight mist bands
    mist = (
        0.5
        + 0.5 * np.sin(x * 7.0 + y * 3.5) * np.cos(x * 3.2 - y * 5.0)
    ) * np.exp(-(((y - 0.68) / 0.18) ** 2))
    arr[:, :, 0] += mist * (0.045 if mode == "opening" else 0.035)
    arr[:, :, 1] += mist * (0.025 if mode == "opening" else 0.028)
    arr[:, :, 2] += mist * 0.045

    # Luminous pale moon in upper sky (off-center for clean center composition)
    mx, my = (0.76, 0.24) if mode == "opening" else (0.78, 0.22)
    aspect = oh / float(ow)
    mr = np.sqrt((x - mx) ** 2 + ((y - my) * aspect) ** 2)
    moon_halo = np.exp(-((mr / 0.16) ** 2)) * 0.18 + np.exp(-((mr / 0.065) ** 2)) * 0.32
    moon_t = np.clip((0.038 - mr) / 0.005, 0.0, 1.0)
    moon_disc = (moon_t * moon_t * (3.0 - 2.0 * moon_t)) * 0.85
    arr[:, :, 0] += moon_halo * 0.95 + moon_disc * 1.00
    arr[:, :, 1] += moon_halo * 0.88 + moon_disc * 0.96
    arr[:, :, 2] += moon_halo * 0.78 + moon_disc * 0.86

    # Crisp night stars in upper sky
    n_stars = 120
    sx = rng.integers(0, ow, n_stars)
    sy = rng.integers(0, int(oh * 0.56), n_stars)
    sb = rng.uniform(0.18, 0.55, n_stars).astype(np.float32)
    for i in range(n_stars):
        cv2.circle(arr, (int(sx[i]), int(sy[i])), 1, (float(sb[i]), float(sb[i] * 0.95), float(sb[i] * 1.1)), -1, cv2.LINE_AA)

    # Distant layered Japanese mountain ridges
    xs_1d = np.linspace(0.0, 1.0, ow, dtype=np.float32)
    ridge1 = 0.66 + 0.05 * np.sin(xs_1d * 5.2 + 0.7) + 0.025 * np.sin(xs_1d * 13.0)
    ridge2 = 0.74 + 0.04 * np.sin(xs_1d * 6.8 + 2.4) + 0.02 * np.cos(xs_1d * 17.0)
    m1 = (y > ridge1[None, :]).astype(np.float32)
    m2 = (y > ridge2[None, :]).astype(np.float32)
    arr = arr * (1.0 - 0.55 * m1[:, :, None]) + m1[:, :, None] * np.array([0.025, 0.02, 0.055], dtype=np.float32)
    arr = arr * (1.0 - 0.72 * m2[:, :, None]) + m2[:, :, None] * np.array([0.015, 0.012, 0.028], dtype=np.float32)

    # Silhouette cedar/pine treetops along outer edges
    for side in (-1, 1):
        for k in range(14):
            tx = int(ow * (0.04 + k * 0.024 if side == -1 else 0.96 - k * 0.024))
            th = int(oh * rng.uniform(0.16, 0.34))
            ty_base = int(oh * 0.86)
            pts = np.array([
                [tx, ty_base - th],
                [tx - int(ow * 0.022), ty_base],
                [tx + int(ow * 0.022), ty_base],
            ], dtype=np.int32)
            cv2.fillPoly(arr, [pts], (0.012, 0.01, 0.02))

    # Vermilion Japanese Torii Gate silhouette (grand framing in opening, distant serene horizon in aftermath)
    if mode == "opening":
        # Framed grand torii gate around center
        vermilion = (0.38, 0.055, 0.025)
        dark_red = (0.14, 0.022, 0.014)
        p_lx = int(ow * 0.33)
        p_rx = int(ow * 0.67)
        p_top = int(oh * 0.30)
        p_bot = int(oh * 0.88)
        pw = max(6, int(ow * 0.018))
        # Pillars
        cv2.rectangle(arr, (p_lx - pw, p_top), (p_lx + pw, p_bot), vermilion, -1)
        cv2.rectangle(arr, (p_rx - pw, p_top), (p_rx + pw, p_bot), vermilion, -1)
        # Pillar bases (dark stone)
        cv2.rectangle(arr, (p_lx - int(pw * 1.4), int(oh * 0.82)), (p_lx + int(pw * 1.4), p_bot), (0.02, 0.018, 0.025), -1)
        cv2.rectangle(arr, (p_rx - int(pw * 1.4), int(oh * 0.82)), (p_rx + int(pw * 1.4), p_bot), (0.02, 0.018, 0.025), -1)
        # Lower tie beam (nuki)
        cv2.rectangle(arr, (int(ow * 0.25), int(oh * 0.38)), (int(ow * 0.75), int(oh * 0.415)), vermilion, -1)
        # Upper curved lintel (kasagi)
        kasagi_pts = np.array([
            [int(ow * 0.20), int(oh * 0.265)],
            [int(ow * 0.35), int(oh * 0.295)],
            [int(ow * 0.65), int(oh * 0.295)],
            [int(ow * 0.80), int(oh * 0.265)],
            [int(ow * 0.78), int(oh * 0.315)],
            [int(ow * 0.65), int(oh * 0.332)],
            [int(ow * 0.35), int(oh * 0.332)],
            [int(ow * 0.22), int(oh * 0.315)],
        ], dtype=np.int32)
        cv2.fillPoly(arr, [kasagi_pts], dark_red)
        # Rim light under lintel
        cv2.line(arr, (int(ow * 0.24), int(oh * 0.325)), (int(ow * 0.76), int(oh * 0.325)), (0.65, 0.16, 0.05), 2, cv2.LINE_AA)
        # Center tablet (gakuzuka) — plain vermilion-gold rectangle, zero text
        cv2.rectangle(arr, (int(ow * 0.485), int(oh * 0.33)), (int(ow * 0.515), int(oh * 0.39)), (0.08, 0.018, 0.012), -1)
        cv2.rectangle(arr, (int(ow * 0.485), int(oh * 0.33)), (int(ow * 0.515), int(oh * 0.39)), (0.55, 0.32, 0.08), 2)
    else:
        # Distant small torii gate along lower horizon so center remains 100% uncluttered
        vermilion_far = (0.24, 0.05, 0.025)
        cx_t = int(ow * 0.50)
        ty = int(oh * 0.77)
        tw = int(ow * 0.065)
        th = int(oh * 0.095)
        pw = max(3, int(ow * 0.0055))
        cv2.rectangle(arr, (cx_t - tw // 2 - pw, ty), (cx_t - tw // 2 + pw, ty + th), vermilion_far, -1)
        cv2.rectangle(arr, (cx_t + tw // 2 - pw, ty), (cx_t + tw // 2 + pw, ty + th), vermilion_far, -1)
        cv2.rectangle(arr, (cx_t - int(tw * 0.82), ty - int(th * 0.08)), (cx_t + int(tw * 0.82), ty + int(th * 0.09)), vermilion_far, -1)
        cv2.rectangle(arr, (cx_t - int(tw * 0.68), ty + int(th * 0.22)), (cx_t + int(tw * 0.68), ty + int(th * 0.32)), vermilion_far, -1)

    # Warm glowing stone shrine lanterns (toro) on left & right foreground edges
    lantern_coords = [(0.18, 0.74), (0.82, 0.74)] if mode == "opening" else [(0.15, 0.80), (0.85, 0.80)]
    for lx, ly in lantern_coords:
        lr = np.sqrt((x - lx) ** 2 + ((y - ly) * aspect) ** 2)
        glow = np.exp(-((lr / 0.055) ** 2)) * 0.42 + np.exp(-((lr / 0.015) ** 2)) * 0.85
        arr[:, :, 0] += glow * 1.00
        arr[:, :, 1] += glow * 0.48
        arr[:, :, 2] += glow * 0.12

    # Soft painterly blur so procedural elements feel atmospheric
    arr = cv2.GaussianBlur(arr, (0, 0), sigmaX=1.2, sigmaY=1.2)
    return np.clip(arr, 0.0, 1.5).astype(np.float32)


def load_overscanned_plate(path: Path, w: int, h: int, overscan: float, mode: str) -> np.ndarray:
    """Load RGB plate in linear-ish float32 [0, 1] with overscan margin for zoom/roll/shake."""
    ow = int(round(w * overscan))
    oh = int(round(h * overscan))
    if path.exists():
        img = Image.open(path).convert("RGB")
        iw, ih = img.size
        target_ratio = ow / float(oh)
        src_ratio = iw / float(ih)
        if src_ratio > target_ratio:
            new_w = int(round(ih * target_ratio))
            left = (iw - new_w) // 2
            img = img.crop((left, 0, left + new_w, ih))
        else:
            new_h = int(round(iw / target_ratio))
            top = (ih - new_h) // 2
            img = img.crop((0, top, iw, top + new_h))
        img = img.resize((ow, oh), Image.Resampling.LANCZOS)
        arr = np.asarray(img, dtype=np.float32) / 255.0
        return np.power(arr, 1.32)
    return build_procedural_shrine_plate(ow, oh, mode)


def sample_camera_plate(
    plate: np.ndarray,
    w: int,
    h: int,
    zoom: float,
    roll_deg: float,
    shake_x: float,
    shake_y: float,
) -> np.ndarray:
    """Extract a camera-transformed 16:9 frame from an overscanned plate with zero black corners."""
    oh, ow = plate.shape[:2]
    center = (ow * 0.5 + shake_x, oh * 0.5 + shake_y)
    mat = cv2.getRotationMatrix2D(center, roll_deg, zoom)
    mat[0, 2] += (w * 0.5) - center[0]
    mat[1, 2] += (h * 0.5) - center[1]
    return cv2.warpAffine(
        plate,
        mat,
        (w, h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT_101,
    )


def apply_heat_mirage(
    img: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    gr: np.ndarray,
    gtheta: np.ndarray,
    t_s: float,
    strength: float,
    ring_radius: float,
) -> np.ndarray:
    """Solar heat-mirage convective distortion + flame-ring vortex warp via cv2.remap."""
    if strength <= 1e-4:
        return img
    h, w = img.shape[:2]
    ring_band = np.exp(-(((gr - ring_radius) / 0.16) ** 2))
    # Rising convective shimmer + circular flame swirl
    wave_x = np.sin(gy * 26.0 - t_s * 16.0 + gtheta * 3.0) * 0.016 * strength * (0.35 + 0.65 * ring_band)
    wave_y = np.cos(gx * 22.0 + t_s * 14.0 - gr * 10.0) * 0.014 * strength * (0.35 + 0.65 * ring_band)
    # Subtle tangential swirl along the Sun Halo arc
    swirl_ang = 0.24 * strength * ring_band
    ca = np.cos(swirl_ang)
    sa = np.sin(swirl_ang)
    nx = gx * ca - gy * sa + wave_x
    ny = gx * sa + gy * ca + wave_y
    map_x = ((nx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ny * (w / float(h)) + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def add_solar_flare(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    cx: float,
    cy: float,
    radius: float,
    intensity: float,
    anamorphic: float = 0.0,
) -> None:
    """Additive 3-pass incandescent solar orb (vermilion corona + molten gold body + white-hot core)."""
    if intensity <= 1e-4 or radius <= 1e-4:
        return
    dx = gx - cx
    dy = gy - cy
    r = np.sqrt(dx * dx + dy * dy)

    corona = np.exp(-((r / (radius * 2.5)) ** 2)) * 0.90 * intensity
    mid = np.exp(-((r / (radius * 1.08)) ** 3.6)) * 1.40 * intensity
    core = np.exp(-((r / (radius * 0.42)) ** 3.0)) * 2.50 * intensity

    buf[:, :, 0] += corona * 1.35 + mid * 1.60 + core * 1.15
    buf[:, :, 1] += corona * 0.24 + mid * 0.82 + core * 1.05
    buf[:, :, 2] += corona * 0.04 + mid * 0.12 + core * 0.82

    if anamorphic > 1e-4:
        flare = np.exp(-((dy / (radius * 0.16)) ** 2)) * np.exp(-((dx / (radius * 7.2)) ** 2))
        flare *= anamorphic * intensity
        buf[:, :, 0] += flare * 1.45
        buf[:, :, 1] += flare * 0.85
        buf[:, :, 2] += flare * 0.35


def build_ribbon_polygon(
    center_pts: List[Tuple[float, float]],
    half_widths: List[float],
) -> np.ndarray:
    """Build a closed tapered polygon around a polyline spine for calligraphic brush strokes."""
    n = len(center_pts)
    left_pts: List[Tuple[int, int]] = []
    right_pts: List[Tuple[int, int]] = []
    for i in range(n):
        x, y = center_pts[i]
        if i == 0:
            dx = center_pts[1][0] - x
            dy = center_pts[1][1] - y
        elif i == n - 1:
            dx = x - center_pts[i - 1][0]
            dy = y - center_pts[i - 1][1]
        else:
            dx = center_pts[i + 1][0] - center_pts[i - 1][0]
            dy = center_pts[i + 1][1] - center_pts[i - 1][1]
        ln = math.hypot(dx, dy) + 1e-5
        nx, ny = -dy / ln, dx / ln
        hw = half_widths[i]
        left_pts.append((int(round(x + nx * hw)), int(round(y + ny * hw))))
        right_pts.append((int(round(x - nx * hw)), int(round(y - ny * hw))))
    return np.array(left_pts + right_pts[::-1], dtype=np.int32)


def draw_sumie_edge_ribbons(
    frame: np.ndarray,
    w: int,
    h: int,
    t_s: float,
    intro_u: float,
    fire_shift: float,
) -> None:
    """
    Beat 1 ufotable-style sumi-e ink fire-and-water calligraphic brush ribbons curling around outer edges.
    """
    if intro_u <= 0.01:
        return
    scale = w / 1280.0
    ink_mask = np.zeros((h, w), dtype=np.float32)
    glow_layer = np.zeros_like(frame)

    for side in (-1, 1):
        for ribbon_idx in range(2):
            n_pts = 48
            spine: List[Tuple[float, float]] = []
            widths_ink: List[float] = []
            widths_fill: List[float] = []
            phase = ribbon_idx * 1.9 + (0.0 if side == -1 else 1.3)
            for i in range(n_pts):
                s = i / float(n_pts - 1)
                # Sweeping ukiyo-e corner-hugging curl along left & right frame borders
                curl_x = (
                    0.02
                    + 0.17 * (math.sin(s * math.pi * 0.92) ** 1.3)
                    + 0.032 * math.sin(s * 7.5 - t_s * 4.4 + phase)
                    + ribbon_idx * 0.035 * math.sin(s * math.pi)
                )
                px = (1.0 - curl_x) * w if side == 1 else curl_x * w
                py = (1.02 - s * 0.96 * intro_u + 0.025 * math.cos(s * 6.0 - t_s * 3.8 + phase)) * h
                spine.append((px, py))

                # Bold calligraphic taper: thin tail -> lush belly -> whip-sharp tip
                taper = math.sin(s * math.pi) ** 0.72
                w_base = (22.0 if ribbon_idx == 0 else 14.0) * scale * taper * intro_u
                widths_ink.append(max(1.5, w_base * 1.28))
                widths_fill.append(max(1.0, w_base * 0.84))

            poly_ink = build_ribbon_polygon(spine, widths_ink)
            poly_fill = build_ribbon_polygon(spine, widths_fill)
            cv2.fillPoly(ink_mask, [poly_ink], 0.92 * intro_u, lineType=cv2.LINE_AA)

            if ribbon_idx == 1 and fire_shift < 0.78:
                # Crisp ukiyo-e Water Breathing cyan-azure ribbon transitioning into flame
                wf = (1.0 - fire_shift) * intro_u
                fill_col = (0.14 * wf + 1.15 * fire_shift * intro_u, 0.72 * wf + 0.35 * fire_shift * intro_u, 1.38 * wf + 0.06 * fire_shift * intro_u)
                core_col = (0.85 * wf + 1.8 * fire_shift * intro_u, 1.25 * wf + 1.1 * fire_shift * intro_u, 1.65 * wf + 0.35 * fire_shift * intro_u)
            else:
                # Molten vermilion-gold Hinokami flame ribbon
                fill_col = (1.42 * intro_u, (0.28 + 0.42 * fire_shift) * intro_u, 0.05 * intro_u)
                core_col = (1.95 * intro_u, 1.25 * intro_u, 0.38 * intro_u)

            cv2.fillPoly(glow_layer, [poly_fill], fill_col, lineType=cv2.LINE_AA)
            spine_arr = np.array([(int(round(x)), int(round(y))) for x, y in spine], dtype=np.int32)
            cv2.polylines(glow_layer, [spine_arr], False, core_col, thickness=max(1, int(round(3.0 * scale))), lineType=cv2.LINE_AA)

    ink_alpha = np.clip(ink_mask, 0.0, 0.90)[:, :, None]
    frame *= (1.0 - ink_alpha * 0.85)
    frame += cv2.GaussianBlur(glow_layer, (0, 0), sigmaX=1.6 * scale, sigmaY=1.6 * scale) * 0.65 + glow_layer * 0.55


def draw_sun_halo_dragon_arc(
    frame: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    w: int,
    h: int,
    t_s: float,
    sweep_u: float,
    ring_radius: float,
) -> Tuple[float, float]:
    """
    Beat 2 molten solar-gold & vermilion flame ring sweeping into a full circular Sun Halo Dragon arc.
    Uses tapered calligraphic flame polygons + sumi-e ink contours + blazing solar dragon head.
    """
    scale = w / 1280.0
    aspect = h / float(w)
    start_ang = -math.pi * 0.72
    # Sweep aggressively so by t=1450ms we already have a bold >130 deg flame arc
    total_sweep = 2.42 * math.pi * (sweep_u ** 0.88)
    n_seg = max(18, int(round(130 * max(0.2, sweep_u))))

    ink_mask = np.zeros((h, w), dtype=np.float32)
    flame_outer = np.zeros_like(frame)
    flame_core = np.zeros_like(frame)

    spine: List[Tuple[float, float]] = []
    w_ink: List[float] = []
    w_outer: List[float] = []
    w_mid: List[float] = []
    w_core: List[float] = []

    head_gx, head_gy = 0.0, 0.0
    head_ang = start_ang
    for i in range(n_seg + 1):
        u = i / float(n_seg)
        ang = start_ang + u * total_sweep
        serpent = 0.028 * math.sin(u * 13.0 - t_s * 17.0) * (0.25 + 0.75 * u)
        rad = ring_radius * (0.94 + 0.08 * sweep_u) + serpent
        nx = rad * math.cos(ang)
        ny = rad * math.sin(ang) * 0.86
        px = (0.5 + 0.5 * nx) * w
        py = (0.5 + 0.5 * (ny / aspect)) * h
        spine.append((px, py))

        # Tapered calligraphic body: razor-sharp tail -> thick blazing dragon torso -> roaring head
        taper = (u ** 0.62) * (1.0 - 0.12 * max(0.0, (u - 0.92) / 0.08))
        flutter = 0.82 + 0.18 * math.sin(u * 26.0 - t_s * 24.0)
        bw = (34.0 * scale) * taper * flutter
        w_ink.append(max(2.0, bw * 1.24))
        w_outer.append(max(1.5, bw * 1.05))
        w_mid.append(max(1.0, bw * 0.62))
        w_core.append(max(0.8, bw * 0.28))

        if i == n_seg:
            head_gx, head_gy = nx, ny
            head_ang = ang

    # 1. Bold ufotable sumi-e ink flame silhouette
    cv2.fillPoly(ink_mask, [build_ribbon_polygon(spine, w_ink)], 0.90, lineType=cv2.LINE_AA)
    # 2. Deep vermilion-crimson outer fire body
    cv2.fillPoly(flame_outer, [build_ribbon_polygon(spine, w_outer)], (1.50, 0.20, 0.03), lineType=cv2.LINE_AA)
    # 3. Molten solar-gold cel mid-body
    cv2.fillPoly(flame_core, [build_ribbon_polygon(spine, w_mid)], (1.92, 0.98, 0.12), lineType=cv2.LINE_AA)
    # 4. White-yellow incandescent core
    cv2.fillPoly(flame_core, [build_ribbon_polygon(spine, w_core)], (2.55, 2.28, 1.38), lineType=cv2.LINE_AA)

    # 5. Swept calligraphic flame tongues & sumi-e ink crease arcs along outer edge
    spine_rng = np.random.default_rng(CONFIG["seed"] + int(t_s * 24) * 13)
    for i in range(6, len(spine), 5):
        u = i / float(len(spine))
        x0, y0 = spine[i]
        ang = start_ang + u * total_sweep
        # Tangential backward sweep like roaring anime fire
        lick_ang = ang - 0.55 + spine_rng.uniform(-0.22, 0.22)
        lick_len = (24.0 + 48.0 * u) * scale
        xm = x0 + math.cos(lick_ang + 0.35) * (lick_len * 0.55)
        ym = y0 + math.sin(lick_ang + 0.35) * (lick_len * 0.55)
        x1 = x0 + math.cos(lick_ang) * lick_len
        y1 = y0 + math.sin(lick_ang) * lick_len
        lick_pts = np.array([(int(x0), int(y0)), (int(xm), int(ym)), (int(x1), int(y1))], dtype=np.int32)
        cv2.polylines(ink_mask, [lick_pts], False, 0.78, max(2, int(round(6 * scale))), cv2.LINE_AA)
        cv2.polylines(flame_outer, [lick_pts], False, (1.72, 0.44, 0.05), max(2, int(round(4.5 * scale))), cv2.LINE_AA)
        cv2.polylines(flame_core, [lick_pts], False, (2.30, 1.55, 0.32), max(1, int(round(2 * scale))), cv2.LINE_AA)

    # Twin trailing Solar Dragon whisker-flames from the leading head
    hx_px, hy_px = spine[-1]
    for side in (-1, 1):
        w_pts = []
        for k in range(12):
            ku = k / 11.0
            back_ang = head_ang - 0.15 - ku * 0.55
            off = side * (10.0 + 26.0 * ku) * scale * math.sin(ku * 4.5 - t_s * 14.0 + side)
            wx = hx_px - math.cos(back_ang + math.pi * 0.5) * (ku * 95.0 * scale) + math.cos(back_ang) * off
            wy = hy_px - math.sin(back_ang + math.pi * 0.5) * (ku * 95.0 * scale) + math.sin(back_ang) * off
            w_pts.append((int(round(wx)), int(round(wy))))
        w_arr = np.array(w_pts, dtype=np.int32)
        cv2.polylines(flame_core, [w_arr], False, (2.35, 1.75, 0.45), max(1, int(round(2.5 * scale))), cv2.LINE_AA)

    flame_outer = cv2.GaussianBlur(flame_outer, (0, 0), sigmaX=5.0 * scale, sigmaY=5.0 * scale)
    ink_alpha = np.clip(ink_mask, 0.0, 0.88)[:, :, None]
    frame *= (1.0 - ink_alpha * 0.78)
    frame += flame_outer + flame_core

    add_solar_flare(
        frame,
        gx,
        gy,
        head_gx,
        head_gy,
        radius=0.072 + 0.032 * sweep_u,
        intensity=1.25 + 0.65 * sweep_u,
        anamorphic=0.55 * sweep_u,
    )
    return head_gx, head_gy


def add_multipass_bloom(linear_rgb: np.ndarray, threshold: float = 0.65, strength: float = 0.55) -> np.ndarray:
    h, w = linear_rgb.shape[:2]
    luma = 0.2126 * linear_rgb[:, :, 0] + 0.7152 * linear_rgb[:, :, 1] + 0.0722 * linear_rgb[:, :, 2]
    mask = np.clip((luma - threshold) / max(1e-5, 1.0 - threshold), 0.0, 1.0)[:, :, None]
    bright = linear_rgb * mask

    b1 = cv2.GaussianBlur(bright, (0, 0), sigmaX=5, sigmaY=5)
    small = cv2.resize(bright, (max(1, w // 4), max(1, h // 4)), interpolation=cv2.INTER_AREA)
    b2 = cv2.resize(cv2.GaussianBlur(small, (0, 0), sigmaX=6, sigmaY=6), (w, h), interpolation=cv2.INTER_LINEAR)
    b3 = cv2.resize(cv2.GaussianBlur(small, (0, 0), sigmaX=18, sigmaY=18), (w, h), interpolation=cv2.INTER_LINEAR)
    return linear_rgb + (0.45 * b1 + 0.35 * b2 + 0.25 * b3) * strength


def apply_chromatic_aberration(rgb: np.ndarray, shift_px: float) -> np.ndarray:
    if shift_px < 0.5:
        return rgb
    s = int(round(shift_px))
    out = rgb.copy()
    out[:, s:, 0] = rgb[:, :-s, 0]
    out[:, :-s, 2] = rgb[:, s:, 2]
    return out


def filmic_tonemap(linear_rgb: np.ndarray, exposure: float = 1.15) -> np.ndarray:
    mapped = 1.0 - np.exp(-np.clip(linear_rgb, 0.0, None) * exposure)
    mapped = np.power(np.clip(mapped, 0.0, 1.0), 1.0 / 1.12)
    return np.clip(mapped * 255.0, 0, 255).astype(np.uint8)


def synthesize_hinokami_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer sample-accurate 48kHz stereo SFX for Hinokami Kagura: Sun Halo:
      1. Warm taiko drum cadence + mountain night wind buildup (0.00-2.30s)
      2. Roaring stereo-sweeping solar flame whoosh + ember crackles (1.15-2.30s)
      3. 60ms pre-impact vacuum drop (2.30-2.36s)
      4. Explosive Sun-Halo boom (2360ms) + warm pentatonic crystalline chime (2440ms) + 250ms tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 77)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    detonate_s = 2.360
    vacuum_start_s = 2.300
    chime_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.05, 0.0)).astype(np.float32)

    # ── LAYER 1: Warm Taiko Drum Buildup + Night Wind ──
    taiko_hits = [
        (0.14, 0.55, 86.0),
        (0.68, 0.62, 82.0),
        (1.16, 0.72, 90.0),
        (1.56, 0.80, 94.0),
        (1.88, 0.90, 98.0),
        (2.12, 1.00, 106.0),
    ]
    for hit_s, amp, f0 in taiko_hits:
        dt = np.clip(t - hit_s, 0.0, None)
        on = (t >= hit_s).astype(np.float32)
        freq = f0 * (0.62 + 0.38 * np.exp(-dt * 18.0))
        phase = 2.0 * np.pi * np.cumsum(freq * on) / sr
        body = np.tanh(1.4 * np.sin(phase)) * np.exp(-dt * 5.8) * amp * on
        # Wooden taiko rim click
        rim = np.sin(2.0 * np.pi * (f0 * 3.1) * dt) * np.exp(-dt * 38.0) * 0.22 * amp * on
        sig = (body * 0.30 + rim * 0.14) * vacuum_gate
        left += sig * 0.98
        right += sig * 1.02

    # Warm rising wind & harmonic drone
    u_build = np.clip(t / max(0.1, vacuum_start_s), 0.0, 1.0)
    sos_wind = signal.butter(3, [180, 920], btype="bandpass", fs=sr, output="sos")
    wind_band = signal.sosfilt(sos_wind, noise).astype(np.float32)
    wind_env = np.clip(t / 0.40, 0.0, 1.0) * (0.12 + 0.24 * (u_build ** 1.6)) * vacuum_gate
    left += wind_band * wind_env * (0.85 + 0.15 * np.sin(2.0 * np.pi * 0.6 * t))
    right += wind_band * wind_env * (0.85 - 0.15 * np.sin(2.0 * np.pi * 0.6 * t))

    # ── LAYER 2: Roaring Solar Flame Whoosh (1.15s -> 2.30s) ──
    flame_u = np.clip((t - 1.12) / (vacuum_start_s - 1.12), 0.0, 1.0)
    flame_on = ((t >= 1.12) & (t < vacuum_start_s)).astype(np.float32)
    sos_roar = signal.butter(3, [240, 2800], btype="bandpass", fs=sr, output="sos")
    flame_roar = signal.sosfilt(sos_roar, noise).astype(np.float32)
    # Circular stereo pan matching the Sun Halo Dragon arc sweep
    pan_ang = 2.0 * np.pi * 1.25 * flame_u
    pan_l = 0.55 + 0.40 * np.cos(pan_ang)
    pan_r = 0.55 - 0.40 * np.cos(pan_ang)
    roar_env = (0.20 + 0.80 * (flame_u ** 1.45)) * 0.42 * flame_on
    left += flame_roar * roar_env * pan_l
    right += flame_roar * roar_env * pan_r

    # Rising molten fire harmonic sweep + ember crackle pops
    f_fire = 165.0 + 360.0 * (flame_u ** 2.1)
    ph_fire = 2.0 * np.pi * np.cumsum(f_fire * flame_on) / sr
    fire_tone = (0.14 * np.sin(ph_fire) + 0.06 * np.sin(2.0 * ph_fire + 0.5)) * (flame_u ** 1.2) * flame_on
    left += fire_tone * pan_l
    right += fire_tone * pan_r

    sos_ember = signal.butter(3, [3200, 10500], btype="bandpass", fs=sr, output="sos")
    ember_band = signal.sosfilt(sos_ember, noise).astype(np.float32)
    ember_env = np.zeros(n, dtype=np.float32)
    for pop_s in np.linspace(0.35, 2.26, 22):
        ember_env += np.exp(-np.abs(t - pop_s) * 140.0) * rng.uniform(0.35, 1.0)
    ember_sig = ember_band * np.clip(ember_env, 0.0, 1.2) * 0.11 * vacuum_gate
    left += ember_sig * 0.92
    right += ember_sig * 1.08

    # ── LAYER 3: Explosive Sun-Halo Boom at 2360ms ──
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 38.0 + 145.0 * np.exp(-dt_b * 11.0)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.90 * np.tanh(1.9 * np.sin(b_phase)) * np.exp(-dt_b * 2.6) * b_on

    sos_blast = signal.butter(3, [260, 5400], btype="bandpass", fs=sr, output="sos")
    solar_blast = signal.sosfilt(sos_blast, noise).astype(np.float32) * 0.42 * np.exp(-dt_b * 4.5) * b_on
    left += sub_boom + solar_blast * 0.96
    right += sub_boom + solar_blast * 1.04

    # ── LAYER 4: Warm Pentatonic Crystalline Chime at 2440ms ──
    dt_c = np.clip(t - chime_s, 0.0, None)
    c_on = (t >= chime_s).astype(np.float32)
    attack = np.clip(dt_c / 0.030, 0.0, 1.0)
    # Warm Japanese Yo pentatonic chord (D5, E5, A5, B5, D6) with shimmering bell overtones
    notes = [
        (587.33, 0.14, 1.55),
        (659.25, 0.09, 1.85),
        (880.00, 0.12, 1.65),
        (987.77, 0.07, 2.05),
        (1174.66, 0.08, 1.90),
    ]
    chime_l = np.zeros(n, dtype=np.float32)
    chime_r = np.zeros(n, dtype=np.float32)
    for freq, amp, decay in notes:
        env = attack * np.exp(-dt_c * decay) * c_on
        chime_l += amp * (np.sin(2.0 * np.pi * freq * dt_c) + 0.22 * np.sin(2.0 * np.pi * (freq * 2.0) * dt_c) * np.exp(-dt_c * 3.5)) * env
        chime_r += amp * (np.sin(2.0 * np.pi * (freq * 1.0022) * dt_c) + 0.22 * np.sin(2.0 * np.pi * (freq * 2.004) * dt_c) * np.exp(-dt_c * 3.5)) * env

    left += chime_l
    right += chime_r

    # Clean 250ms tail fade-out
    fade_n = min(n, int(sr * 0.25))
    fade_curve = np.linspace(1.0, 0.0, fade_n, dtype=np.float32)
    left[-fade_n:] *= fade_curve
    right[-fade_n:] *= fade_curve

    peak = max(float(np.max(np.abs(left))), float(np.max(np.abs(right))), 1e-6)
    scale = 0.84 / peak  # ~ -1.5 dBFS headroom
    stereo = np.stack([left * scale, right * scale], axis=1)
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)

    wav_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def save_contact_sheet(captures: List[Tuple[int, np.ndarray]], out_path: Path) -> None:
    if not captures:
        return
    cols, rows = 3, 2
    tw, th = 426, 240
    sheet = Image.new("RGB", (cols * tw, rows * th), (8, 10, 18))
    draw = ImageDraw.Draw(sheet)
    labels = ["Shrine & Ink", "Sun Halo Sweep", "Dragon Arc Peak", "Woodblock Impact", "Solar Whiteout", "Aftermath (AC)"]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 225, r * th + 30], fill=(8, 10, 18))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(255, 244, 224))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true", help="Fast 640x360 @ 30fps draft")
    parser.add_argument("--full", action="store_true", help="Final 1280x720 @ 60fps master")
    args = parser.parse_args()

    w = 640 if args.preview else CONFIG["width"]
    h = 360 if args.preview else CONFIG["height"]
    fps = 30 if args.preview else CONFIG["fps"]
    duration_ms = CONFIG["duration_ms"]
    reveal_ms = CONFIG["reveal_at_ms"]
    total_frames = int(round((duration_ms / 1000.0) * fps))

    ffmpeg_exe = find_ffmpeg()
    plate_a = load_overscanned_plate(Path(CONFIG["plate_opening"]), w, h, overscan=1.30, mode="opening")
    plate_b = load_overscanned_plate(Path(CONFIG["plate_aftermath"]), w, h, overscan=1.18, mode="aftermath")

    aspect = h / float(w)
    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)
    ys = np.linspace(-aspect, aspect, h, dtype=np.float32)
    gx, gy = np.meshgrid(xs, ys)
    gr = np.sqrt(gx * gx + gy * gy)
    gtheta = np.arctan2(gy, gx)

    rng = np.random.default_rng(CONFIG["seed"])
    # Opening & Sun Halo blazing ember sparks
    n_sparks = 160
    sp_x0 = rng.uniform(0.0, w, n_sparks)
    sp_y0 = rng.uniform(0.0, h, n_sparks)
    sp_vx = rng.uniform(-35.0, 35.0, n_sparks)
    sp_vy = rng.uniform(-95.0, -25.0, n_sparks)
    sp_phase = rng.uniform(0.0, 2.0 * math.pi, n_sparks)
    sp_sz = rng.integers(1, 4, n_sparks)

    # Aftermath gentle rising golden embers
    n_embers = 105
    em_x0 = rng.uniform(0.0, w, n_embers)
    em_y0 = rng.uniform(0.0, h, n_embers)
    em_vx = rng.uniform(-12.0, 12.0, n_embers)
    em_vy = rng.uniform(-28.0, -8.0, n_embers)
    em_sz = rng.integers(1, 4, n_embers)
    em_hue = rng.random(n_embers)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_hinokami_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

    cmd = [
        ffmpeg_exe, "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
        "-i", str(wav_tmp),
        "-c:v", "libx264", "-preset", "fast" if args.preview else "slow",
        "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p",
        "-crf", "23" if args.preview else "20", "-maxrate", "4200k", "-bufsize", "8400k",
        "-c:a", "aac", "-b:a", "128k", "-ar", str(CONFIG["sample_rate"]), "-ac", "2",
        "-movflags", "+faststart", "-shortest",
        str(out_mp4),
    ]

    target_frames: Dict[int, int] = {
        int(round((ms / 1000.0) * fps)): ms for ms in CONFIG["contact_timestamps_ms"]
    }
    captures: List[Tuple[int, np.ndarray]] = []

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    try:
        for f in range(total_frames):
            t_ms = (f / float(fps)) * 1000.0
            t_s = t_ms / 1000.0
            scale = w / 1280.0

            if t_ms < reveal_ms:
                # ── BEATS 1–3: SHRINE + SUMI-E RIBBONS -> SUN HALO DRAGON -> WOODBLOCK IMPACT -> WHITEOUT ──
                u_arc = clamp01(t_ms / 2250.0)
                zoom = 1.00 + 0.07 * smoothstep(0.0, 1150.0, t_ms) + 0.19 * (smoothstep(1150.0, 2340.0, t_ms) ** 2.1)
                roll_deg = 1.4 * math.sin(t_s * 1.8) * (1.0 - 0.55 * u_arc)

                shake_amp = (0.8 + 8.0 * (smoothstep(1100.0, 2340.0, t_ms) ** 2.0)) * scale
                shake_x = shake_amp * math.sin(t_s * 118.0)
                shake_y = shake_amp * math.cos(t_s * 142.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Beat 2 heat-mirage cv2.remap distortion intensifies with the Sun Halo Dragon
                sweep_u = smoothstep(1150.0, 2240.0, t_ms)
                ring_radius = 0.37 - 0.04 * smoothstep(1900.0, 2260.0, t_ms)
                if sweep_u > 0.02:
                    frame = apply_heat_mirage(frame, gx, gy, gr, gtheta, t_s, strength=1.15 * sweep_u, ring_radius=ring_radius)

                # Subtle outer vignette so vermilion & molten gold flames blaze with cinema contrast
                vig = 1.0 - 0.30 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Beat 1: Ufotable-style sumi-e ink fire-and-water ribbons curling around edges
                intro_u = smoothstep(40.0, 520.0, t_ms) * (1.0 - 0.65 * smoothstep(1350.0, 1950.0, t_ms))
                fire_shift = smoothstep(450.0, 1250.0, t_ms)
                draw_sumie_edge_ribbons(frame, w, h, t_s, intro_u, fire_shift)

                # Beat 2: Molten solar-gold & vermilion Sun Halo Dragon arc
                head_gx, head_gy = 0.0, 0.0
                if sweep_u > 0.01:
                    head_gx, head_gy = draw_sun_halo_dragon_arc(frame, gx, gy, w, h, t_s, sweep_u, ring_radius)

                # Center solar ignition core building as ring closes (1820ms -> 2380ms)
                core_u = smoothstep(1820.0, 2280.0, t_ms)
                det_u = smoothstep(2335.0, 2395.0, t_ms)
                if core_u > 0.01:
                    add_solar_flare(
                        frame,
                        gx,
                        gy,
                        0.0,
                        0.0,
                        radius=0.06 + 0.17 * core_u + 0.68 * (det_u ** 1.9),
                        intensity=0.55 + 1.55 * core_u + 2.8 * det_u,
                        anamorphic=0.90 * core_u + 1.8 * det_u,
                    )
                    # Expanding molten shockwave ring
                    shock_r = 0.14 + 0.72 * (smoothstep(1950.0, 2390.0, t_ms) ** 1.25)
                    shock = np.exp(-(((gr - shock_r) / 0.024) ** 2)) * 1.45 * core_u
                    frame[:, :, 0] += shock * 1.55
                    frame[:, :, 1] += shock * 0.78
                    frame[:, :, 2] += shock * 0.14

                # Blazing drifting ember sparks + trail streaks
                fx_layer = np.zeros_like(frame)
                for i in range(n_sparks):
                    sx = (sp_x0[i] + sp_vx[i] * t_s + 22.0 * math.sin(t_s * 3.5 + sp_phase[i]) * scale) % w
                    sy = (sp_y0[i] + sp_vy[i] * t_s * (1.0 + 1.4 * sweep_u)) % h
                    tx = sx - sp_vx[i] * (0.04 + 0.05 * sweep_u)
                    ty = sy - sp_vy[i] * (0.04 + 0.05 * sweep_u)
                    col = (1.65, 0.72, 0.12) if (i % 3 != 0) else (2.15, 1.65, 0.55)
                    cv2.line(fx_layer, (int(sx), int(sy)), (int(tx), int(ty)), col, max(1, int(round(sp_sz[i] * 0.65 * scale))), cv2.LINE_AA)

                # Peripheral anime speed lines (1520ms -> 2275ms)
                sl_u = smoothstep(1520.0, 2260.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 19)
                    for _ in range(int(38 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.32, 0.48) * w
                        r2 = 0.78 * w
                        p1 = (int(w * 0.5 + math.cos(a_s) * r1), int(h * 0.5 + math.sin(a_s) * r1))
                        p2 = (int(w * 0.5 + math.cos(a_s) * r2), int(h * 0.5 + math.sin(a_s) * r2))
                        cv2.line(fx_layer, p1, p2, (1.45 * sl_u, 0.78 * sl_u, 0.18 * sl_u), 1, cv2.LINE_AA)

                frame += fx_layer

                # ── BEAT 3: 2-FRAME WOODBLOCK B&W + MOLTEN GOLD SHOUGEKI-E IMPACT (2280ms..2342ms) ──
                if 2280.0 <= t_ms <= 2342.0:
                    luma = 0.2126 * frame[:, :, 0] + 0.7152 * frame[:, :, 1] + 0.0722 * frame[:, :, 2]
                    # Sharp high-frequency ukiyo-e sunburst wedges
                    rays = (np.sin(gtheta * 44.0 + 0.25) + 0.45 * np.sin(gtheta * 17.0 - 0.8)) > 0.25
                    # Stark woodblock ink vs paper-white contrast
                    ink = ((luma > 0.68) | ((gr > 0.22) & (gr < 0.95) & rays)).astype(np.float32)
                    # Carve dramatic black ring gap around the molten gold Sun Halo
                    ring_gap = np.abs(gr - 0.35) < 0.065
                    ink = np.where(ring_gap, 0.0, ink)
                    if t_ms > 2311.0:
                        ink = 1.0 - ink * 0.94
                    # Crisp warm washi-paper white & deep sumi-e obsidian black
                    frame = np.stack([ink * 1.48, ink * 1.42, ink * 1.30], axis=2)
                    # Pure molten gold Sun Halo ring + incandescent inner edge (zero cyan fringing)
                    halo_ring = np.exp(-(((gr - 0.35) / 0.028) ** 2))
                    inner_sun = np.exp(-((gr / 0.16) ** 2.6))
                    frame[:, :, 0] += halo_ring * 2.45 + inner_sun * 2.6
                    frame[:, :, 1] += halo_ring * 1.52 + inner_sun * 1.85
                    frame[:, :, 2] += halo_ring * 0.12 + inner_sun * 0.45
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.32), 2.5 * scale)
                else:
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.58 + 0.38 * sweep_u)
                    # Blinding solar whiteout peaking at 2380-2400ms
                    white_u = smoothstep(2335.0, 2392.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + np.array([6.5, 6.2, 5.4], dtype=np.float32) * (white_u ** 1.25)
                    rgb = filmic_tonemap(frame, exposure=1.18)
                    ca_shift = (3.0 * sweep_u + 5.5 * det_u) * scale
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 4: CALM MOONLIT DEEP-INDIGO & WARM-AMBER SHRINE HORIZON AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.2)
                shk = 4.8 * math.exp(-dt_after * 12.0) * scale
                sx = shk * math.sin(dt_after * 92.0)
                sy = shk * math.cos(dt_after * 108.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Calm uncluttered darker center (30-42% luminance) with deep-indigo twilight grade
                # so SchoolJudge's AC / ACCEPTED UI pops cleanly over the phoenix-sky sun horizon
                center_calm = 0.28 + 0.56 * np.clip(gr / 0.82, 0.0, 1.0) ** 1.45
                frame *= center_calm[:, :, None]
                # Subtle deep-indigo & warm-amber twilight color grade
                frame[:, :, 0] *= 0.88
                frame[:, :, 1] *= 0.78
                frame[:, :, 2] = frame[:, :, 2] * 0.96 + 0.035 * (1.0 - np.clip(gr / 1.1, 0.0, 1.0))

                # Gentle rising golden embers (attenuated in dead-center UI box)
                ember_layer = np.zeros_like(frame)
                for i in range(n_embers):
                    ex = (em_x0[i] + em_vx[i] * dt_after + 10.0 * math.sin(dt_after * 2.2 + i) * scale) % w
                    ey = (em_y0[i] + em_vy[i] * dt_after) % h
                    nx = (ex / w - 0.5) * 2.0
                    ny = (ey / h - 0.5) * 2.0
                    edge_boost = 0.25 + 0.75 * clamp01(math.hypot(nx, ny) / 0.85)
                    if em_hue[i] < 0.65:
                        col = (1.45 * edge_boost, 0.88 * edge_boost, 0.18 * edge_boost)
                    else:
                        col = (1.50 * edge_boost, 0.42 * edge_boost, 0.10 * edge_boost)
                    cv2.circle(ember_layer, (int(ex), int(ey)), int(em_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(ember_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)

                # Residual solar whiteout tail (first 160ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.16, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.85) + np.array([4.6, 4.3, 3.6], dtype=np.float32) * (tail_white ** 1.6)
                frame = add_multipass_bloom(frame, threshold=0.70, strength=0.36)
                rgb = filmic_tonemap(frame, exposure=1.08)

            proc.stdin.write(rgb.tobytes())
            if f in target_frames:
                captures.append((target_frames[f], rgb.copy()))
    finally:
        proc.stdin.close()
        ret = proc.wait()
        if wav_tmp.exists():
            wav_tmp.unlink()
        if ret != 0:
            sys.exit(ret)

    save_contact_sheet(captures, Path(CONFIG["contact_sheet_png"]))
    size_mb = os.path.getsize(out_mp4) / (1024 * 1024)
    print(f"Rendered {out_mp4} ({w}x{h} @ {fps}fps, {size_mb:.2f} MB) + contact sheet.")


if __name__ == "__main__":
    main()
