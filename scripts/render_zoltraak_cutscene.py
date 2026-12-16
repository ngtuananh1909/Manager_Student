"""
Zoltraak: Starlight Finale (`ac_anime_frieren_zoltraak`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_zoltraak_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_zoltraak_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "zoltraak",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,
    "sample_rate": 48000,
    "seed": 202611,
    "plate_opening": "src/assets/anime-scenes/frieren-sky.jpg",
    "plate_aftermath": "src/assets/anime-scenes/specialist-dawn-horizon.jpg",
    "output_mp4": "public/cutscenes/zoltraak.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/zoltraak/contact_sheet.png",
    "contact_timestamps_ms": [350, 1350, 2080, 2333, 2395, 3500],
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


def load_overscanned_plate(path: Path, w: int, h: int, overscan: float = 1.28) -> np.ndarray:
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
        return np.power(arr, 1.35)
    y = np.linspace(0.0, 1.0, oh, dtype=np.float32)[:, None]
    arr = np.zeros((oh, ow, 3), dtype=np.float32)
    arr[:, :, 0] = 0.03 + 0.04 * y
    arr[:, :, 1] = 0.06 + 0.08 * (1.0 - y)
    arr[:, :, 2] = 0.14 + 0.12 * (1.0 - y)
    return arr


def sample_camera_plate(
    plate: np.ndarray,
    w: int,
    h: int,
    zoom: float,
    roll_deg: float,
    shake_x: float,
    shake_y: float,
) -> np.ndarray:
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


def apply_radial_beam_distortion(
    img: np.ndarray,
    grid_x: np.ndarray,
    grid_y: np.ndarray,
    strength: float,
    swirl: float,
    radius: float,
) -> np.ndarray:
    """Radial space-warp & mana-refraction distortion around (0, 0) via cv2.remap."""
    if abs(strength) <= 1e-4 and abs(swirl) <= 1e-4:
        return img
    h, w = img.shape[:2]
    r = np.sqrt(grid_x * grid_x + grid_y * grid_y) + 1e-5
    falloff = np.exp(-((r / radius) ** 2))
    # Pinch + ring wave distortion from high-energy Zoltraak mana beam
    ring_wave = np.sin(r * 16.0 - strength * 8.0) * 0.18 * falloff
    disp = (strength * falloff + ring_wave * abs(strength)) * (1.0 - np.exp(-((r / (0.14 * radius)) ** 2)))
    nx = grid_x * (1.0 - disp)
    ny = grid_y * (1.0 - disp)
    if abs(swirl) > 1e-4:
        ang = swirl * falloff
        ca = np.cos(ang)
        sa = np.sin(ang)
        rx = nx * ca - ny * sa
        ry = nx * sa + ny * ca
        nx, ny = rx, ry
    map_x = ((nx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ny * (w / float(h)) + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def project_3d_ring(
    pts_xy: np.ndarray,
    z_offset: float,
    tilt_x: float,
    tilt_y: float,
    rot_z: float,
    scale: float,
    w: int,
    h: int,
) -> np.ndarray:
    """Project 2D magic-circle points on XY plane into 3D perspective screen coordinates."""
    cz, sz = math.cos(rot_z), math.sin(rot_z)
    x0 = (pts_xy[:, 0] * cz - pts_xy[:, 1] * sz) * scale
    y0 = (pts_xy[:, 0] * sz + pts_xy[:, 1] * cz) * scale
    z0 = np.zeros_like(x0)

    # Rotate around X (pitch)
    cx, sx = math.cos(tilt_x), math.sin(tilt_x)
    y1 = y0 * cx - z0 * sx
    z1 = y0 * sx + z0 * cx

    # Rotate around Y (yaw)
    cy, sy = math.cos(tilt_y), math.sin(tilt_y)
    x2 = x0 * cy + z1 * sy
    z2 = -x0 * sy + z1 * cy + z_offset

    # Perspective divide
    fov = 1.65
    inv_z = fov / np.maximum(0.25, z2)
    px = (0.5 + 0.5 * x2 * inv_z) * w
    py = (0.5 + 0.5 * y1 * inv_z * (w / float(h))) * h
    return np.stack([px, py], axis=1).astype(np.int32)


def draw_arcane_magic_circle(
    layer: np.ndarray,
    radius: float,
    z_offset: float,
    tilt_x: float,
    tilt_y: float,
    rot_z: float,
    primary_rgb: Tuple[float, float, float],
    accent_rgb: Tuple[float, float, float],
    intensity: float,
    w: int,
    h: int,
) -> None:
    """Draw a multi-layered hexagonal golden-cyan arcane magic circle in 3D perspective (zero text)."""
    if intensity <= 1e-3:
        return
    scale_px = w / 1280.0
    col_p = tuple(c * intensity for c in primary_rgb)
    col_a = tuple(c * intensity for c in accent_rgb)
    col_core = (1.6 * intensity, 1.85 * intensity, 2.0 * intensity)

    # 1. Outer & inner smooth circles
    ang_c = np.linspace(0.0, 2.0 * math.pi, 72, endpoint=False, dtype=np.float32)
    for r_mul, col, thick in [
        (1.00, col_p, max(2, int(round(3.0 * scale_px)))),
        (0.92, col_a, max(1, int(round(1.6 * scale_px)))),
        (0.62, col_a, max(1, int(round(2.0 * scale_px)))),
        (0.32, col_p, max(1, int(round(1.5 * scale_px)))),
    ]:
        pts = np.stack([np.cos(ang_c) * radius * r_mul, np.sin(ang_c) * radius * r_mul], axis=1)
        proj = project_3d_ring(pts, z_offset, tilt_x, tilt_y, rot_z, 1.0, w, h)
        cv2.polylines(layer, [proj], True, col, thickness=thick, lineType=cv2.LINE_AA)

    # 2. Primary hexagon + counter-rotated inscribed hexagram (two equilateral triangles)
    hex_ang = np.linspace(0.0, 2.0 * math.pi, 6, endpoint=False, dtype=np.float32)
    hex_pts = np.stack([np.cos(hex_ang) * radius * 0.92, np.sin(hex_ang) * radius * 0.92], axis=1)
    hex_proj = project_3d_ring(hex_pts, z_offset, tilt_x, tilt_y, rot_z, 1.0, w, h)
    cv2.polylines(layer, [hex_proj], True, col_p, thickness=max(2, int(round(2.4 * scale_px))), lineType=cv2.LINE_AA)
    cv2.polylines(layer, [hex_proj], True, col_core, thickness=max(1, int(round(1.0 * scale_px))), lineType=cv2.LINE_AA)

    tri1_idx = [0, 2, 4]
    tri2_idx = [1, 3, 5]
    cv2.polylines(layer, [hex_proj[tri1_idx]], True, col_a, thickness=max(1, int(round(1.8 * scale_px))), lineType=cv2.LINE_AA)
    cv2.polylines(layer, [hex_proj[tri2_idx]], True, col_p, thickness=max(1, int(round(1.8 * scale_px))), lineType=cv2.LINE_AA)

    # 3. Inner diamond/hexagon spokes + geometric arcane ticks between r=0.92 and r=1.00 (no letters)
    inner_hex = np.stack([np.cos(hex_ang + math.pi / 6.0) * radius * 0.62, np.sin(hex_ang + math.pi / 6.0) * radius * 0.62], axis=1)
    inner_proj = project_3d_ring(inner_hex, z_offset, tilt_x, tilt_y, -rot_z * 1.4, 1.0, w, h)
    cv2.polylines(layer, [inner_proj], True, col_a, thickness=max(1, int(round(1.8 * scale_px))), lineType=cv2.LINE_AA)

    # Glowing nodes at hexagon vertices
    node_r = max(2, int(round(4.5 * scale_px)))
    for pt in hex_proj:
        cv2.circle(layer, (int(pt[0]), int(pt[1])), node_r, col_p, -1, cv2.LINE_AA)
        cv2.circle(layer, (int(pt[0]), int(pt[1])), max(1, node_r // 2), col_core, -1, cv2.LINE_AA)

    # Radial arcane geometric tick marks (24 ticks)
    tick_ang = np.linspace(0.0, 2.0 * math.pi, 24, endpoint=False, dtype=np.float32)
    t_in = np.stack([np.cos(tick_ang) * radius * 0.92, np.sin(tick_ang) * radius * 0.92], axis=1)
    t_out = np.stack([np.cos(tick_ang) * radius * 1.00, np.sin(tick_ang) * radius * 1.00], axis=1)
    p_in = project_3d_ring(t_in, z_offset, tilt_x, tilt_y, rot_z, 1.0, w, h)
    p_out = project_3d_ring(t_out, z_offset, tilt_x, tilt_y, rot_z, 1.0, w, h)
    for i in range(24):
        c_t = col_p if (i % 2 == 0) else col_a
        cv2.line(layer, tuple(p_in[i]), tuple(p_out[i]), c_t, max(1, int(round(1.3 * scale_px))), cv2.LINE_AA)


def add_zoltraak_beam(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    gr: np.ndarray,
    gtheta: np.ndarray,
    beam_u: float,
    det_u: float,
    t_s: float,
) -> None:
    """Blinding white-cyan Zoltraak mana beam piercing center with volumetric rays + core singularity."""
    if beam_u <= 1e-4:
        return
    core_r = 0.045 + 0.17 * (beam_u ** 1.2) + 0.62 * (det_u ** 2.0)
    # 1. Outer cyan-azure mana aura
    corona = np.exp(-((gr / (core_r * 2.8)) ** 2)) * (1.1 * beam_u + 1.6 * det_u)
    # 2. Crisp cel cyan-white plasma sheath + luminous rim
    mid = np.exp(-((gr / (core_r * 1.15)) ** 3.5)) * (1.8 * beam_u + 2.2 * det_u)
    rim = np.exp(-(((gr - core_r * 0.95) / max(0.012, core_r * 0.16)) ** 2)) * 1.25 * beam_u
    # 3. Blinding pure-white piercing core
    core = np.exp(-((gr / (core_r * 0.52)) ** 2.8)) * (3.2 * beam_u + 4.0 * det_u)

    # Radial volumetric starlight shafts bursting from beam center
    rays = (
        0.5 + 0.5 * np.sin(gtheta * 12.0 + t_s * 5.5) * np.cos(gtheta * 6.0 - t_s * 3.2)
    ) ** 3.0
    shaft_mask = rays * np.exp(-((gr / (0.65 + 0.35 * beam_u)) ** 1.4)) * (0.85 * beam_u + 1.2 * det_u)

    # Horizontal & diagonal golden-cyan anamorphic lens flare
    h_flare = np.exp(-((gy / max(0.015, core_r * 0.22)) ** 2)) * np.exp(-((gx / 1.15) ** 2)) * (1.25 * beam_u + 2.2 * det_u)
    v_flare = np.exp(-((gx / max(0.018, core_r * 0.26)) ** 2)) * np.exp(-((gy / 0.72) ** 2)) * (0.55 * beam_u)

    # Cyan-white beam palette with golden outer fringe
    buf[:, :, 0] += corona * 0.22 + (mid + rim) * 0.45 + core * 1.05 + shaft_mask * 0.55 + h_flare * 0.65 + v_flare * 0.95
    buf[:, :, 1] += corona * 0.85 + (mid + rim) * 1.15 + core * 1.10 + shaft_mask * 0.95 + h_flare * 1.15 + v_flare * 1.05
    buf[:, :, 2] += corona * 1.45 + (mid + rim) * 1.55 + core * 1.15 + shaft_mask * 1.35 + h_flare * 1.45 + v_flare * 0.65


def draw_mana_arc(
    layer: np.ndarray,
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    color_rgb: Tuple[float, float, float],
    rng: np.random.Generator,
    displacement: float,
    thickness: int,
    depth: int = 4,
) -> None:
    pts = [p0, p1]
    disp = displacement
    for _ in range(depth):
        nxt = [pts[0]]
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            mx, my = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
            dx, dy = x1 - x0, y1 - y0
            ln = math.hypot(dx, dy) + 1e-5
            nx, ny = -dy / ln, dx / ln
            offset = rng.uniform(-disp, disp)
            nxt.append((mx + nx * offset, my + ny * offset))
            nxt.append((x1, y1))
        pts = nxt
        disp *= 0.54
    arr = np.array([(int(round(x)), int(round(y))) for x, y in pts], dtype=np.int32)
    cv2.polylines(layer, [arr], False, color_rgb, thickness=max(2, thickness * 2), lineType=cv2.LINE_AA)
    cv2.polylines(layer, [arr], False, (2.2, 2.35, 2.5), thickness=max(1, thickness), lineType=cv2.LINE_AA)


def add_multipass_bloom(linear_rgb: np.ndarray, threshold: float = 0.64, strength: float = 0.58) -> np.ndarray:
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


def synthesize_zoltraak_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer 48kHz stereo SFX for Zoltraak: Starlight Finale:
      1) Ethereal harp arpeggio & warm mana hum (0..2300ms)
      2) Harmonic magic circle charge sweep (350..2300ms)
      3) 60ms vacuum drop (2300-2360ms) -> Laser mana detonation (2360ms)
      4) Crystalline AC chime (2440ms) + 250ms tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 77)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    vacuum_start_s = 2.300
    detonate_s = 2.360
    chime_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    # Vacuum gate: 1.0 before 2.30s, 0.04 during 2.30..2.36s, 0.0 after 2.36s
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)
    # Smooth 6ms transition into vacuum to avoid click
    vac_edge = np.clip((vacuum_start_s - t) / 0.008, 0.0, 1.0)
    pre_gate = np.where(t < vacuum_start_s, 0.04 + 0.96 * vac_edge, vacuum_gate).astype(np.float32)

    # Layer 1: Ethereal harp plucks + warm mana hum
    harp_notes = [
        (0.06, 587.33, -0.35),   # D5
        (0.24, 739.99, 0.35),    # F#5
        (0.42, 880.00, -0.25),   # A5
        (0.60, 1108.73, 0.25),   # C#6
        (0.80, 1174.66, -0.40),  # D6
        (1.00, 1318.51, 0.40),   # E6
        (1.22, 1479.98, -0.20),  # F#6
        (1.45, 1760.00, 0.20),   # A6
    ]
    for onset, freq, pan in harp_notes:
        dt = np.clip(t - onset, 0.0, None)
        on = (t >= onset).astype(np.float32)
        env = np.clip(dt / 0.008, 0.0, 1.0) * np.exp(-dt * 2.8) * on * pre_gate
        pluck = (0.11 * np.sin(2.0 * np.pi * freq * dt) + 0.045 * np.sin(2.0 * np.pi * freq * 2.0 * dt) * np.exp(-dt * 6.0)) * env
        left += pluck * (0.5 - 0.4 * pan)
        right += pluck * (0.5 + 0.4 * pan)

    # Warm ethereal mana hum
    hum_env = np.clip(t / 0.35, 0.0, 1.0) * pre_gate
    hum_l = (0.14 * np.sin(2.0 * np.pi * 146.83 * t) + 0.09 * np.sin(2.0 * np.pi * 220.00 * t)) * hum_env
    hum_r = (0.14 * np.sin(2.0 * np.pi * 147.40 * t) + 0.09 * np.sin(2.0 * np.pi * 220.70 * t)) * hum_env
    left += hum_l
    right += hum_r

    # Layer 2: Harmonic magic circle charge (rising crystalline sweep + shimmer)
    u_ch = np.clip((t - 0.35) / (vacuum_start_s - 0.35), 0.0, 1.0)
    ch_env = np.clip((t - 0.35) / 0.25, 0.0, 1.0) * (0.25 + 0.75 * (u_ch ** 1.9)) * pre_gate
    f_sweep1 = 293.66 + 880.0 * (u_ch ** 2.4)
    f_sweep2 = 440.00 + 1320.0 * (u_ch ** 2.4)
    ph1 = 2.0 * np.pi * np.cumsum(f_sweep1) / sr
    ph2 = 2.0 * np.pi * np.cumsum(f_sweep2) / sr
    charge_l = (0.15 * np.sin(ph1) + 0.10 * np.sin(ph2 + 0.4)) * ch_env
    charge_r = (0.15 * np.sin(ph1 + 0.25) + 0.10 * np.sin(ph2 * 1.003)) * ch_env
    left += charge_l
    right += charge_r

    # High-frequency arcane sparkle hiss building toward 2.30s
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    sos_spark = signal.butter(3, [3200, 10500], btype="bandpass", fs=sr, output="sos")
    spark_band = signal.sosfilt(sos_spark, noise).astype(np.float32)
    spark_env = (u_ch ** 2.6) * 0.12 * pre_gate
    left += spark_band * spark_env * 0.92
    right += spark_band * spark_env * 1.08

    # Layer 3: Laser mana detonation at 2360ms (after 60ms vacuum drop 2300-2360ms)
    dt_d = np.clip(t - detonate_s, 0.0, None)
    d_on = (t >= detonate_s).astype(np.float32)
    # Deep impact sub-punch
    sub_f = 38.0 + 150.0 * np.exp(-dt_d * 11.5)
    sub_ph = 2.0 * np.pi * np.cumsum(sub_f * d_on) / sr
    sub_hit = 0.78 * np.tanh(1.6 * np.sin(sub_ph)) * np.exp(-dt_d * 3.1) * d_on

    # Piercing Zoltraak laser beam sweep (descending high-energy harmonic laser)
    beam_f = 220.0 + 1650.0 * np.exp(-dt_d * 7.5)
    beam_ph = 2.0 * np.pi * np.cumsum(beam_f * d_on) / sr
    beam_sig = (0.28 * np.sin(beam_ph) + 0.14 * np.sin(2.0 * beam_ph)) * np.exp(-dt_d * 4.2) * d_on

    # White-hot mana plasma roar
    sos_roar = signal.butter(3, [550, 7200], btype="bandpass", fs=sr, output="sos")
    roar = signal.sosfilt(sos_roar, noise).astype(np.float32) * 0.36 * np.exp(-dt_d * 5.0) * d_on

    left += sub_hit + beam_sig * 0.96 + roar * 0.94
    right += sub_hit + beam_sig * 1.04 + roar * 1.06

    # Layer 4: Crystalline AC chime blooming at 2440ms
    dt_c = np.clip(t - chime_s, 0.0, None)
    c_on = (t >= chime_s).astype(np.float32)
    c_atk = np.clip(dt_c / 0.025, 0.0, 1.0)
    # Shimmering D-major-9th starlight bell chord (D5, A5, C#6, E6, F#6)
    chime_l = (
        0.13 * np.sin(2.0 * np.pi * 587.33 * dt_c)
        + 0.12 * np.sin(2.0 * np.pi * 880.00 * dt_c)
        + 0.09 * np.sin(2.0 * np.pi * 1108.73 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 1318.51 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1479.98 * dt_c)
    ) * c_atk * np.exp(-dt_c * 1.65) * c_on
    chime_r = (
        0.13 * np.sin(2.0 * np.pi * 588.45 * dt_c)
        + 0.12 * np.sin(2.0 * np.pi * 881.30 * dt_c)
        + 0.09 * np.sin(2.0 * np.pi * 1110.10 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 1320.20 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1481.80 * dt_c)
    ) * c_atk * np.exp(-dt_c * 1.65) * c_on

    left += chime_l
    right += chime_r

    # Clean 250ms tail fade-out
    fade_n = min(n, int(sr * 0.25))
    fade_curve = np.linspace(1.0, 0.0, fade_n, dtype=np.float32)
    left[-fade_n:] *= fade_curve
    right[-fade_n:] *= fade_curve

    peak = max(float(np.max(np.abs(left))), float(np.max(np.abs(right))), 1e-6)
    scale = 0.84 / peak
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
    labels = ["Magic Circles", "Mana Charge", "Zoltraak Beam", "Impact Frame", "Whiteout/Reveal", "Aftermath (AC)"]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 225, r * th + 30], fill=(8, 10, 18))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(245, 247, 255))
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
    plate_a = load_overscanned_plate(Path(CONFIG["plate_opening"]), w, h, overscan=1.30)
    plate_b = load_overscanned_plate(Path(CONFIG["plate_aftermath"]), w, h, overscan=1.18)

    aspect = h / float(w)
    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)
    ys = np.linspace(-aspect, aspect, h, dtype=np.float32)
    gx, gy = np.meshgrid(xs, ys)
    gr = np.sqrt(gx * gx + gy * gy)
    gtheta = np.arctan2(gy, gx)

    rng = np.random.default_rng(CONFIG["seed"])
    # Inward starlight mana motes + outward shards
    n_shards = 160
    sh_ang = rng.uniform(0.0, 2.0 * math.pi, n_shards)
    sh_rad0 = rng.uniform(0.28, 1.15, n_shards)
    sh_spd = rng.uniform(0.45, 1.35, n_shards)
    sh_gold = rng.random(n_shards) < 0.42

    n_motes = 110
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-12.0, 12.0, n_motes)
    mote_vy = rng.uniform(-22.0, -5.0, n_motes)
    mote_sz = rng.integers(1, 4, n_motes)
    mote_hue = rng.random(n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_zoltraak_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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
    aftermath_center_luma_sample: float | None = None

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    try:
        for f in range(total_frames):
            t_ms = (f / float(fps)) * 1000.0
            t_s = t_ms / 1000.0

            if t_ms < reveal_ms:
                u_charge = smoothstep(0.0, 1850.0, t_ms)
                beam_u = smoothstep(1550.0, 2240.0, t_ms)
                det_u = smoothstep(2340.0, 2398.0, t_ms)

                zoom = 1.00 + 0.08 * smoothstep(0.0, 1300.0, t_ms) + 0.20 * (smoothstep(1300.0, 2340.0, t_ms) ** 2.1)
                roll_deg = 1.4 * math.sin(t_s * 1.6) * (1.0 - 0.55 * beam_u)

                shake_amp = (0.8 + 8.5 * (smoothstep(1350.0, 2330.0, t_ms) ** 2.0)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 124.0)
                shake_y = shake_amp * math.cos(t_s * 149.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Radial mana beam distortion via cv2.remap
                dist_u = smoothstep(1250.0, 2310.0, t_ms)
                if dist_u > 0.01:
                    frame = apply_radial_beam_distortion(
                        frame,
                        gx,
                        gy,
                        strength=0.38 * dist_u,
                        swirl=0.75 * dist_u * (1.0 - 0.5 * beam_u),
                        radius=0.52 - 0.08 * beam_u,
                    )

                # Subtle outer vignette to make golden-cyan magic circles pop
                vig = 1.0 - 0.30 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Additive arcane layer: 3 stacked perspective hexagonal magic circles
                fx_layer = np.zeros_like(frame)
                circle_intro = smoothstep(60.0, 520.0, t_ms)
                tilt_x = 0.52 * (1.0 - 0.45 * beam_u) + 0.08 * math.sin(t_s * 2.0)
                tilt_y = -0.22 * (1.0 - 0.55 * beam_u) + 0.06 * math.cos(t_s * 1.7)
                rot_base = t_s * (0.65 + 1.85 * u_charge)

                # Outer large golden-cyan circle
                draw_arcane_magic_circle(
                    fx_layer,
                    radius=0.56 * (0.75 + 0.25 * circle_intro) * (1.0 + 0.14 * beam_u),
                    z_offset=1.75 - 0.18 * beam_u,
                    tilt_x=tilt_x,
                    tilt_y=tilt_y,
                    rot_z=rot_base,
                    primary_rgb=(1.45, 1.12, 0.38),
                    accent_rgb=(0.28, 0.96, 1.55),
                    intensity=circle_intro * (0.95 + 0.55 * beam_u),
                    w=w,
                    h=h,
                )
                # Mid counter-rotating cyan-gold circle (appears at 350ms)
                mid_intro = smoothstep(320.0, 820.0, t_ms)
                if mid_intro > 0.01:
                    draw_arcane_magic_circle(
                        fx_layer,
                        radius=0.38 * (0.8 + 0.2 * mid_intro) * (1.0 + 0.18 * beam_u),
                        z_offset=1.42 - 0.22 * beam_u,
                        tilt_x=tilt_x * 0.85,
                        tilt_y=tilt_y * 0.85,
                        rot_z=-rot_base * 1.45 + 0.5,
                        primary_rgb=(0.25, 1.05, 1.65),
                        accent_rgb=(1.50, 1.22, 0.45),
                        intensity=mid_intro * (1.05 + 0.65 * beam_u),
                        w=w,
                        h=h,
                    )
                # Near focal ring (appears at 780ms, aligns beam muzzle)
                near_intro = smoothstep(780.0, 1300.0, t_ms)
                if near_intro > 0.01:
                    draw_arcane_magic_circle(
                        fx_layer,
                        radius=0.22 * (1.0 + 0.25 * beam_u),
                        z_offset=1.12 - 0.20 * beam_u,
                        tilt_x=tilt_x * 0.65,
                        tilt_y=tilt_y * 0.65,
                        rot_z=rot_base * 2.1 + 1.1,
                        primary_rgb=(0.75, 1.35, 1.85),
                        accent_rgb=(1.55, 1.32, 0.65),
                        intensity=near_intro * (1.15 + 0.85 * beam_u),
                        w=w,
                        h=h,
                    )

                # Soft glow halo on magic circles
                fx_glow = cv2.GaussianBlur(fx_layer, (0, 0), sigmaX=4.5, sigmaY=4.5) * 0.55
                frame += fx_layer + fx_glow

                # Blinding white-cyan Zoltraak mana beam piercing center
                if beam_u > 0.01:
                    add_zoltraak_beam(frame, gx, gy, gr, gtheta, beam_u, det_u, t_s)
                    # Expanding mana shockwave rings
                    for k, delay in enumerate([0.0, 0.18]):
                        ru = smoothstep(1680.0 + delay * 1000.0, 2340.0, t_ms)
                        if ru > 0.01:
                            rr = 0.08 + 0.88 * (ru ** 1.15)
                            ring = np.exp(-(((gr - rr) / 0.020) ** 2)) * (1.35 - 0.25 * k) * beam_u
                            frame[:, :, 0] += ring * 0.55
                            frame[:, :, 1] += ring * 1.15
                            frame[:, :, 2] += ring * 1.65

                # Starlight shards (inward during charge -> explosive outward starlight streaks during beam)
                spark_layer = np.zeros_like(frame)
                for i in range(n_shards):
                    if beam_u < 0.35:
                        rad = (sh_rad0[i] - t_s * sh_spd[i] * (0.28 + 0.72 * u_charge)) % 1.08
                        a_p = sh_ang[i] + t_s * (0.9 + 1.8 * u_charge)
                        dr = 0.032
                    else:
                        rad = (0.06 + (t_s - 1.55) * sh_spd[i] * (1.45 + 1.2 * beam_u) + sh_rad0[i] * 0.45) % 1.15
                        a_p = sh_ang[i]
                        dr = 0.055 + 0.06 * beam_u
                    if rad < 0.04:
                        continue
                    px = int(round((0.5 + 0.5 * rad * math.cos(a_p)) * w))
                    py = int(round((0.5 + 0.5 * (rad * math.sin(a_p) / aspect)) * h))
                    px2 = int(round((0.5 + 0.5 * (rad + dr) * math.cos(a_p)) * w))
                    py2 = int(round((0.5 + 0.5 * ((rad + dr) * math.sin(a_p) / aspect)) * h))
                    if 0 <= px < w and 0 <= py < h:
                        col = (1.55, 1.25, 0.45) if sh_gold[i] else (0.45, 1.25, 1.75)
                        cv2.line(spark_layer, (px, py), (px2, py2), col, max(1, int(round(1.5 * w / 1280.0))), cv2.LINE_AA)

                # Arcane cyan-gold arcs on twos (1250ms..2310ms)
                if 1250.0 <= t_ms <= 2310.0:
                    bolt_rng = np.random.default_rng(CONFIG["seed"] + (f // 2) * 37)
                    n_bolts = 3 if t_ms < 1800.0 else 6
                    cx_px, cy_px = w * 0.5, h * 0.5
                    for b_i in range(n_bolts):
                        a_b = bolt_rng.uniform(0.0, 2.0 * math.pi)
                        r_end = bolt_rng.uniform(0.24, 0.56) * w
                        p_end = (cx_px + math.cos(a_b) * r_end, cy_px + math.sin(a_b) * r_end)
                        b_col = (1.45, 1.15, 0.35) if (b_i % 3 == 0) else (0.30, 1.10, 1.75)
                        draw_mana_arc(
                            spark_layer,
                            (cx_px, cy_px),
                            p_end,
                            b_col,
                            bolt_rng,
                            displacement=22.0 * (w / 1280.0),
                            thickness=max(1, int(round(1.5 * w / 1280.0))),
                            depth=4,
                        )

                # Peripheral anime speed lines (1600ms..2315ms)
                sl_u = smoothstep(1600.0, 2280.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 19)
                    for _ in range(int(40 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.28, 0.48) * w
                        r2 = 0.78 * w
                        p1 = (int(w * 0.5 + math.cos(a_s) * r1), int(h * 0.5 + math.sin(a_s) * r1))
                        p2 = (int(w * 0.5 + math.cos(a_s) * r2), int(h * 0.5 + math.sin(a_s) * r2))
                        cv2.line(spark_layer, p1, p2, (0.65 * sl_u, 1.15 * sl_u, 1.45 * sl_u), 1, cv2.LINE_AA)

                frame += spark_layer

                # ── 2-FRAME SHOUGEKI-E IMPACT FRAME (2315ms..2350ms) ──
                if 2315.0 <= t_ms <= 2350.0:
                    luma = 0.2126 * frame[:, :, 0] + 0.7152 * frame[:, :, 1] + 0.0722 * frame[:, :, 2]
                    rays = np.sin(gtheta * 30.0 + 0.3) * 0.5 + 0.5
                    ink = ((luma > 0.60) | ((gr < 0.30) & (rays > 0.35))).astype(np.float32)
                    if t_ms > 2332.0:
                        ink = 1.0 - ink * 0.92
                    # Stark cyan / white / black shougeki-e impact
                    frame = np.stack([ink * 1.15, ink * 1.55, ink * 1.75], axis=2)
                    rim_mask = np.exp(-(((gr - 0.32) / 0.028) ** 2))
                    frame[:, :, 0] += rim_mask * 0.35
                    frame[:, :, 1] += rim_mask * 1.65
                    frame[:, :, 2] += rim_mask * 2.10
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.38), 7.5 * (w / 1280.0))
                else:
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.60 + 0.35 * beam_u)
                    # Seamless whiteout peaking at 2380-2400ms
                    white_u = smoothstep(2348.0, 2386.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 6.5 * (white_u ** 1.2)
                    rgb = filmic_tonemap(frame, exposure=1.18)
                    ca_shift = (3.2 * beam_u + 5.2 * det_u) * (w / 1280.0)
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 5: CALM STARRY DAWN AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.065 * math.exp(-dt_after * 3.3)
                shk = 4.5 * math.exp(-dt_after * 12.5) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 92.0)
                sy = shk * math.cos(dt_after * 108.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Twilight starry-dawn grade + dark calm center (30-42% luminance) so AC UI pops cleanly
                twilight_tint = np.array([0.76, 0.84, 0.98], dtype=np.float32)[None, None, :]
                frame *= twilight_tint
                center_calm = 0.56 + 0.40 * (np.clip(gr / 0.78, 0.0, 1.0) ** 1.65)
                frame *= center_calm[:, :, None]

                # Gentle drifting golden & cyan mana motes around outer edges
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.28 + 0.72 * clamp01(math.hypot(nx, ny) / 0.85)
                    if mote_hue[i] < 0.55:
                        col = (0.35 * edge_boost, 1.05 * edge_boost, 1.45 * edge_boost)
                    else:
                        col = (1.35 * edge_boost, 1.08 * edge_boost, 0.42 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)

                # Residual whiteout tail (first 150ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.15, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.86) + 4.4 * (tail_white ** 1.6)
                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.32)
                rgb = filmic_tonemap(frame, exposure=1.06)

                if aftermath_center_luma_sample is None and t_ms >= 3400.0:
                    cy0, cy1 = int(h * 0.30), int(h * 0.70)
                    cx0, cx1 = int(w * 0.30), int(w * 0.70)
                    patch = rgb[cy0:cy1, cx0:cx1].astype(np.float32) / 255.0
                    aftermath_center_luma_sample = float(
                        np.mean(0.2126 * patch[:, :, 0] + 0.7152 * patch[:, :, 1] + 0.0722 * patch[:, :, 2])
                    )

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
    luma_pct = (aftermath_center_luma_sample or 0.0) * 100.0
    print(f"Rendered {out_mp4} ({w}x{h} @ {fps}fps, {size_mb:.2f} MB, aftermath center luma={luma_pct:.1f}%) + contact sheet.")


if __name__ == "__main__":
    main()
