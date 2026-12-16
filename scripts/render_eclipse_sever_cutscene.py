"""
Nhật Thực Trảm Không — Eclipse Sever (`ac_anime_eclipse_sever`)
Offline 60 FPS Cinema Cutscene Renderer for SchoolJudge Celebration3D
(Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Specs:
  - 1280x720 @ 60 fps, 4400 ms, revealAtMs = 2450 ms, endFlashMode = 'whiteout'
  - ZERO embedded text or UI
  - H.264 High@L4.1, yuv420p, +faststart, AAC 48 kHz stereo, <= 2.5 MB

Usage:
  python scripts/render_eclipse_sever_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_eclipse_sever_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "eclipse_sever",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2450,  # Syncs with Celebration3D whiteout veil (2430-2450ms whiteout -> 2450ms AC reveal)
    "sample_rate": 48000,
    "seed": 202609,
    "plate_opening": "scripts/cutscene_assets/eclipse_sever/bg_opening.jpg",
    "plate_aftermath": "scripts/cutscene_assets/eclipse_sever/bg_aftermath.jpg",
    "output_mp4": "public/cutscenes/eclipse_sever.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/eclipse_sever/contact_sheet.png",
    "contact_timestamps_ms": [400, 1480, 2120, 2295, 2445, 3450],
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
        return np.power(arr, 1.32)
    # Procedural fallback dark obsidian-crimson gradient
    y = np.linspace(0.0, 1.0, oh, dtype=np.float32)[:, None]
    arr = np.zeros((oh, ow, 3), dtype=np.float32)
    arr[:, :, 0] = 0.06 + 0.12 * y
    arr[:, :, 1] = 0.02 + 0.03 * y
    arr[:, :, 2] = 0.08 + 0.03 * (1.0 - y)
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


def enhance_eclipse_corona(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    ecx: float,
    ecy: float,
    radius: float,
    t_s: float,
    charge_u: float,
) -> None:
    """Add live pulsing crimson-gold solar corona streamers & diamond-ring flare aligned to the plate's eclipse."""
    dx = gx - ecx
    dy = gy - ecy
    r = np.sqrt(dx * dx + dy * dy) + 1e-6
    theta = np.arctan2(dy, dx)

    # Animated solar corona streamers radiating outward from the painted eclipse rim
    streamers = (
        0.55
        + 0.25 * np.sin(theta * 6.0 + t_s * 1.4)
        + 0.14 * np.cos(theta * 13.0 - t_s * 2.2)
        + 0.06 * np.sin(theta * 21.0 + t_s * 3.4)
    )
    dr = np.clip(r - radius * 0.98, 0.0, None)
    outside = np.clip((r - radius * 0.90) / (radius * 0.12), 0.0, 1.0)

    corona_outer = np.exp(-((dr / (radius * (0.95 + 0.35 * charge_u))) ** 1.4)) * streamers * outside
    corona_outer *= (0.28 + 0.62 * charge_u)

    # Pulsing molten-gold rim intensify along the painted corona ring
    ring_gold = np.exp(-(((r - radius * 1.02) / (radius * 0.095)) ** 2)) * (0.35 + 0.95 * charge_u)

    # Diamond-ring Baily's bead flare at upper-right limb aligned with the diagonal slash (-28 deg)
    bead_ang = math.radians(-28.0)
    bx = ecx + math.cos(bead_ang) * radius * 1.01
    by = ecy + math.sin(bead_ang) * radius * 1.01
    db = np.sqrt((gx - bx) ** 2 + (gy - by) ** 2)
    bead = np.exp(-((db / (radius * 0.18)) ** 1.6)) * (0.65 + 1.55 * charge_u)
    bead_flare = (
        np.exp(-((np.abs(gy - by) / (radius * 0.038)) ** 1.6))
        * np.exp(-((np.abs(gx - bx) / (radius * 1.55)) ** 1.4))
        * (0.45 + 0.95 * charge_u)
    )

    buf[:, :, 0] += corona_outer * 1.15 + ring_gold * 1.38 + (bead + bead_flare) * 1.45
    buf[:, :, 1] += corona_outer * 0.26 + ring_gold * 0.78 + (bead + bead_flare) * 1.02
    buf[:, :, 2] += corona_outer * 0.12 + ring_gold * 0.18 + (bead + bead_flare) * 0.52


def apply_meridian_space_shear(
    img: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    ecx: float,
    ecy: float,
    angle_rad: float,
    shear_px: float,
    split_gap_px: float,
) -> np.ndarray:
    """Space-splitting cv2.remap shear along the diagonal meridian plane."""
    if shear_px < 0.25 and split_gap_px < 0.25:
        return img
    h, w = img.shape[:2]
    tx = math.cos(angle_rad)
    ty = math.sin(angle_rad)
    nx = -ty
    ny = tx

    d_perp = (gx - ecx) * nx + (gy - ecy) * ny
    # Crisp hyperbolic-tangent sign transition right along the blade plane
    side = np.tanh(d_perp / 0.018)
    # Decay slightly toward far corners so borders stay rock-solid
    band = np.exp(-((d_perp / 0.58) ** 2)) * 0.72 + 0.28

    dx_px = (side * tx * shear_px + side * nx * split_gap_px) * band
    dy_px = (side * ty * shear_px + side * ny * split_gap_px) * band

    ys_px, xs_px = np.mgrid[0:h, 0:w].astype(np.float32)
    map_x = np.clip(xs_px - dx_px, 0, w - 1).astype(np.float32)
    map_y = np.clip(ys_px - dy_px, 0, h - 1).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def add_meridian_blade(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    ecx: float,
    ecy: float,
    angle_rad: float,
    progress: float,
    intensity: float,
    width_scale: float = 1.0,
) -> None:
    """Incandescent diagonal golden-crimson meridian slash blade with white-hot core & crimson aura."""
    if intensity <= 1e-4 or progress <= 1e-4:
        return
    tx = math.cos(angle_rad)
    ty = math.sin(angle_rad)
    nx = -ty
    ny = tx

    d_perp = (gx - ecx) * nx + (gy - ecy) * ny
    d_para = (gx - ecx) * tx + (gy - ecy) * ty

    # Blade sweeps smoothly across the entire frame from upper-right to lower-left
    half_len = 1.38 * progress
    tip_mask = np.clip((half_len - np.abs(d_para)) / 0.14, 0.0, 1.0)
    tip_mask = tip_mask * tip_mask * (3.0 - 2.0 * tip_mask)

    # Slight taper thicker at center eclipse
    center_bulge = 1.0 + 0.55 * np.exp(-((d_para / 0.34) ** 2))
    w_eff = width_scale * center_bulge

    ad_perp = np.abs(d_perp)
    core = np.exp(-((ad_perp / (0.0055 * w_eff)) ** 2)) * 3.2 * intensity * tip_mask
    gold = np.exp(-((ad_perp / (0.018 * w_eff)) ** 1.6)) * 1.55 * intensity * tip_mask
    crimson = np.exp(-((ad_perp / (0.072 * w_eff)) ** 1.35)) * 0.92 * intensity * tip_mask

    buf[:, :, 0] += core * 1.15 + gold * 1.48 + crimson * 1.25
    buf[:, :, 1] += core * 1.05 + gold * 0.88 + crimson * 0.14
    buf[:, :, 2] += core * 0.95 + gold * 0.24 + crimson * 0.18


def draw_lightning_bolt(
    layer: np.ndarray,
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    color_rgb: Tuple[float, float, float],
    rng: np.random.Generator,
    displacement: float,
    thickness: int,
    depth: int = 4,
) -> None:
    """Recursive midpoint-displacement anime lightning polyline on float32 additive layer."""
    pts = [p0, p1]
    disp = displacement
    for _ in range(depth):
        nxt = [pts[0]]
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            mx = 0.5 * (x0 + x1)
            my = 0.5 * (y0 + y1)
            dx = x1 - x0
            dy = y1 - y0
            ln = math.hypot(dx, dy) + 1e-5
            nx, ny = -dy / ln, dx / ln
            offset = rng.uniform(-disp, disp)
            nxt.append((mx + nx * offset, my + ny * offset))
            nxt.append((x1, y1))
        pts = nxt
        disp *= 0.55

    arr = np.array([(int(round(x)), int(round(y))) for x, y in pts], dtype=np.int32)
    cv2.polylines(layer, [arr], False, color_rgb, thickness=max(2, thickness * 2), lineType=cv2.LINE_AA)
    cv2.polylines(layer, [arr], False, (2.3, 2.1, 1.75), thickness=max(1, thickness), lineType=cv2.LINE_AA)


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


def synthesize_eclipse_sever_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer sample-accurate 48kHz stereo SFX for Eclipse Sever:
      1. Rain/wind tension + deep eclipse sub-drone
      2. Metallic katana unsheathe (shing! @ 1.12s) & escalating meridian slash + lightning crackle
      3. 60ms pre-impact vacuum drop (2350-2410ms) -> sub-bass boom at 2410ms + spatial tear
      4. Crystalline victory chord at 2490ms + clean 250ms tail fade-out
    """
    rng = np.random.default_rng(CONFIG["seed"] + 77)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    detonate_s = 2.410  # Exact 2410ms sub-bass boom
    vacuum_start_s = detonate_s - 0.060  # Exact 60ms pre-impact vacuum drop (2350ms -> 2410ms)
    chord_s = 2.490  # Exact 2490ms crystalline victory chord

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    noise_l = rng.normal(0.0, 1.0, n).astype(np.float32)
    noise_r = rng.normal(0.0, 1.0, n).astype(np.float32)

    # Vacuum gate drops tension to near-silence during 2350-2410ms
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)

    # ── Layer 1: Midnight rain / wind tension + deep eclipse sub-drone ──
    u_build = np.clip(t / max(0.1, vacuum_start_s), 0.0, 1.0)
    sos_rain = signal.butter(3, [1400, 7600], btype="bandpass", fs=sr, output="sos")
    rain_l = signal.sosfilt(sos_rain, noise_l).astype(np.float32)
    rain_r = signal.sosfilt(sos_rain, noise_r).astype(np.float32)
    rain_env = np.clip(t / 0.28, 0.0, 1.0) * (0.14 + 0.10 * (1.0 - 0.5 * u_build)) * vacuum_gate
    left += rain_l * rain_env
    right += rain_r * rain_env

    # Low storm wind swell + ominous eclipse sub-drone (46Hz -> 72Hz)
    sos_wind = signal.butter(2, [110, 480], btype="bandpass", fs=sr, output="sos")
    wind_l = signal.sosfilt(sos_wind, noise_l).astype(np.float32) * 0.16 * (0.4 + 0.6 * u_build) * vacuum_gate
    wind_r = signal.sosfilt(sos_wind, noise_r).astype(np.float32) * 0.16 * (0.4 + 0.6 * u_build) * vacuum_gate
    drone_f = 46.0 + 26.0 * (u_build ** 1.7)
    drone_ph = 2.0 * np.pi * np.cumsum(drone_f) / sr
    drone = (0.22 * np.sin(drone_ph) + 0.06 * np.sin(2.0 * drone_ph)) * np.clip(t / 0.35, 0.0, 1.0) * vacuum_gate
    left += wind_l + drone
    right += wind_r + drone

    # ── Layer 2: Metallic katana unsheathe (1.12s) & meridian blade slash charge ──
    dt_shing = np.clip(t - 1.12, 0.0, None)
    shing_on = (t >= 1.12).astype(np.float32) * vacuum_gate
    # Resonant steel blade partials (inharmonic metallic ring)
    shing_env = np.clip(dt_shing / 0.012, 0.0, 1.0) * np.exp(-dt_shing * 5.2) * shing_on
    steel_ring = (
        0.16 * np.sin(2.0 * np.pi * 2420.0 * dt_shing)
        + 0.13 * np.sin(2.0 * np.pi * 4180.0 * dt_shing)
        + 0.09 * np.sin(2.0 * np.pi * 6640.0 * dt_shing)
        + 0.06 * np.sin(2.0 * np.pi * 8920.0 * dt_shing)
    ) * shing_env
    # Pan unsheathe slightly left -> right
    left += steel_ring * 1.12
    right += steel_ring * 0.88

    # Escalating meridian blade plasma hum + razor whoosh (1.18s -> 2.35s)
    u_blade = np.clip((t - 1.18) / (vacuum_start_s - 1.18), 0.0, 1.0)
    blade_on = ((t >= 1.18) & (t < vacuum_start_s)).astype(np.float32)
    blade_f = 180.0 + 540.0 * (u_blade ** 2.2)
    blade_ph = 2.0 * np.pi * np.cumsum(blade_f * blade_on) / sr
    blade_hum = (
        0.17 * np.sin(blade_ph)
        + 0.09 * np.sin(2.0 * blade_ph + 0.5)
        + 0.05 * np.sin(3.0 * blade_ph + 1.2)
    ) * (0.25 + 0.75 * u_blade) * blade_on
    left += blade_hum * (0.85 + 0.30 * u_blade)
    right += blade_hum * (1.15 - 0.30 * u_blade)

    # Crimson-gold lightning crackle transients during meridian charge
    sos_crackle = signal.butter(3, [2400, 9800], btype="bandpass", fs=sr, output="sos")
    crackle_band = signal.sosfilt(sos_crackle, noise_l).astype(np.float32)
    crackle_env = np.zeros(n, dtype=np.float32)
    for pulse_s in np.linspace(1.22, 2.31, 13):
        crackle_env += np.exp(-np.abs(t - pulse_s) * 115.0) * rng.uniform(0.45, 1.0)
    crackle = crackle_band * np.clip(crackle_env, 0.0, 1.2) * 0.16 * vacuum_gate
    left += crackle * 0.92
    right += crackle * 1.08

    # ── Layer 3: Sub-bass boom at 2410ms + spatial-sever air tear + steel resonance ──
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 34.0 + 148.0 * np.exp(-dt_b * 11.0)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.90 * np.tanh(1.9 * np.sin(b_phase)) * np.exp(-dt_b * 2.6) * b_on

    sos_tear = signal.butter(3, [380, 6800], btype="bandpass", fs=sr, output="sos")
    tear_l = signal.sosfilt(sos_tear, noise_l).astype(np.float32) * 0.34 * np.exp(-dt_b * 4.8) * b_on
    tear_r = signal.sosfilt(sos_tear, noise_r).astype(np.float32) * 0.34 * np.exp(-dt_b * 4.8) * b_on

    # Post-sever steel shimmer tail
    sever_ring = (
        0.10 * np.sin(2.0 * np.pi * 3120.0 * dt_b)
        + 0.07 * np.sin(2.0 * np.pi * 5240.0 * dt_b)
    ) * np.exp(-dt_b * 4.2) * b_on

    left += sub_boom + tear_l + sever_ring * 0.95
    right += sub_boom + tear_r + sever_ring * 1.05

    # ── Layer 4: Crystalline AC Victory Chord at 2490ms (E-major-9 golden shimmer) ──
    dt_c = np.clip(t - chord_s, 0.0, None)
    c_on = (t >= chord_s).astype(np.float32)
    c_attack = np.clip(dt_c / 0.032, 0.0, 1.0)
    # E5 (659.25), B5 (987.77), D#6 (1244.51), F#6 (1479.98)
    chord_l = (
        0.13 * np.sin(2.0 * np.pi * 659.25 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 987.77 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 1244.51 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1479.98 * dt_c)
    ) * c_attack * np.exp(-dt_c * 1.68) * c_on
    chord_r = (
        0.13 * np.sin(2.0 * np.pi * 660.55 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 989.20 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 1246.10 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1481.80 * dt_c)
    ) * c_attack * np.exp(-dt_c * 1.68) * c_on

    # Soft calm twilight aftermath wind pad (very gentle)
    after_pad = signal.sosfilt(sos_wind, noise_l).astype(np.float32) * 0.04 * np.exp(-dt_c * 0.85) * c_on
    left += chord_l + after_pad
    right += chord_r + after_pad

    # Clean 250 ms tail fade-out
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
    sheet = Image.new("RGB", (cols * tw, rows * th), (8, 8, 14))
    draw = ImageDraw.Draw(sheet)
    labels = [
        "Eclipse & Rain",
        "Meridian Charge",
        "Space Shear",
        "Impact Frame",
        "Whiteout/Reveal",
        "Aftermath (AC)",
    ]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 220, r * th + 30], fill=(8, 8, 14))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(252, 244, 236))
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
    plate_open = load_overscanned_plate(Path(CONFIG["plate_opening"]), w, h, overscan=1.30)
    plate_after = load_overscanned_plate(Path(CONFIG["plate_aftermath"]), w, h, overscan=1.18)

    # Precompute normalized aspect-corrected coordinate grids: gx in [-1, 1], gy in [-h/w, h/w]
    aspect = h / float(w)
    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)
    ys = np.linspace(-aspect, aspect, h, dtype=np.float32)
    gx, gy = np.meshgrid(xs, ys)
    gr = np.sqrt(gx * gx + gy * gy)

    # Eclipse center (aligned to bg_opening.jpg's painted eclipse) & diagonal meridian angle (-28 degrees)
    ecx, ecy = 0.0, -0.155
    slash_ang = math.radians(-28.0)
    stx, sty = math.cos(slash_ang), math.sin(slash_ang)
    snx, sny = -sty, stx
    d_perp_e = (gx - ecx) * snx + (gy - ecy) * sny
    d_para_e = (gx - ecx) * stx + (gy - ecy) * sty
    gr_e = np.sqrt((gx - ecx) ** 2 + (gy - ecy) ** 2)
    gtheta_e = np.arctan2(gy - ecy, gx - ecx)

    # Deterministic particle banks
    rng = np.random.default_rng(CONFIG["seed"])
    # Midnight rain streaks
    n_rain = 210
    rain_x0 = rng.uniform(-0.15 * w, 1.15 * w, n_rain)
    rain_y0 = rng.uniform(0.0, h, n_rain)
    rain_spd = rng.uniform(620.0, 1180.0, n_rain) * (h / 720.0)
    rain_len = rng.uniform(16.0, 44.0, n_rain) * (h / 720.0)
    rain_glow_pick = rng.random(n_rain)

    # Water rain ripples (below horizon)
    n_ripples = 18
    rip_x = rng.uniform(0.08 * w, 0.92 * w, n_ripples)
    rip_y = rng.uniform(0.68 * h, 0.96 * h, n_ripples)
    rip_phase = rng.uniform(0.0, 1.0, n_ripples)
    rip_rate = rng.uniform(0.65, 1.25, n_ripples)

    # Aftermath golden-red embers
    n_embers = 105
    emb_x0 = rng.uniform(0.0, w, n_embers)
    emb_y0 = rng.uniform(0.0, h, n_embers)
    emb_vx = rng.uniform(-18.0, 22.0, n_embers) * (w / 1280.0)
    emb_vy = rng.uniform(-32.0, -9.0, n_embers) * (h / 720.0)
    emb_sz = rng.integers(1, 4, n_embers)
    emb_hue = rng.random(n_embers)
    emb_phase = rng.uniform(0.0, 2.0 * math.pi, n_embers)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_eclipse_sever_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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

            if t_ms < reveal_ms:
                # ── BEATS 1–3: ECLIPSE -> MERIDIAN CHARGE & SHEAR -> SHOUGEKI-E -> WHITEOUT ──
                charge_u = smoothstep(1150.0, 2260.0, t_ms)
                det_u = smoothstep(2320.0, 2445.0, t_ms)

                zoom = (
                    1.00
                    + 0.07 * smoothstep(0.0, 1150.0, t_ms)
                    + 0.17 * (charge_u ** 2.1)
                )
                roll_deg = 1.4 * math.sin(t_s * 1.4) * (1.0 - 0.65 * charge_u) - 2.2 * (charge_u ** 1.8)

                # Rising tension micro-shake during meridian charge
                shake_amp = (0.8 + 8.5 * (charge_u ** 2.2)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 122.0)
                shake_y = shake_amp * math.cos(t_s * 147.0)

                frame = sample_camera_plate(plate_open, w, h, zoom, roll_deg, shake_x, shake_y)

                # Subtle dark edge vignette to boost crimson-gold luminescence
                vig = 1.0 - 0.30 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Enhance the painted Total Solar Eclipse with live pulsing crimson-gold corona & diamond-ring flare
                ecy_cur = ecy * zoom
                e_rad = (0.228 * zoom) + 0.008 * math.sin(t_s * 4.5) * (0.4 + 0.6 * charge_u)
                enhance_eclipse_corona(frame, gx, gy, ecx, ecy_cur, e_rad, t_s, charge_u)

                # Space-splitting cv2.remap shear along diagonal meridian (1.28s -> 2.28s)
                shear_u = smoothstep(1280.0, 2260.0, t_ms)
                if shear_u > 0.01:
                    shear_px = (34.0 * (shear_u ** 1.85) + 18.0 * det_u) * (w / 1280.0)
                    gap_px = (12.0 * (shear_u ** 2.3) + 16.0 * det_u) * (w / 1280.0)
                    frame = apply_meridian_space_shear(
                        frame, gx, gy, ecx, ecy_cur, slash_ang, shear_px=shear_px, split_gap_px=gap_px
                    )

                # Diagonal golden-crimson meridian blade (1.15s -> 2.45s)
                if t_ms >= 1140.0:
                    blade_prog = smoothstep(1150.0, 1420.0, t_ms)
                    blade_int = 0.55 + 1.45 * charge_u + 3.2 * (det_u ** 1.6)
                    blade_w = 0.75 + 1.25 * (charge_u ** 1.7) + 9.5 * (det_u ** 2.0)
                    add_meridian_blade(
                        frame, gx, gy, ecx, ecy_cur, slash_ang,
                        progress=blade_prog,
                        intensity=blade_int,
                        width_scale=blade_w,
                    )

                    # Expanding crimson-gold meridian shockwave ring (1.75s -> 2.43s)
                    ring_u = smoothstep(1750.0, 2420.0, t_ms)
                    if ring_u > 0.01:
                        ring_r = 0.12 + 0.76 * (ring_u ** 1.25)
                        ring = np.exp(-(((gr_e - ring_r) / 0.020) ** 2)) * 1.25 * charge_u
                        frame[:, :, 0] += ring * 1.45
                        frame[:, :, 1] += ring * 0.68
                        frame[:, :, 2] += ring * 0.22

                # Additive FX layer: Midnight rain streaks, water ripples, crimson/gold lightning, speed lines
                fx_layer = np.zeros_like(frame)

                # Time-dilated midnight rain streaks (slow slightly & ignite gold-crimson in Beat 2)
                rain_time_scale = 1.0 - 0.42 * smoothstep(1550.0, 2220.0, t_ms)
                rain_slant_x = -0.25  # ~14 deg rain slant
                for i in range(n_rain):
                    ry = (rain_y0[i] + t_s * rain_spd[i] * rain_time_scale) % h
                    rx = (rain_x0[i] + t_s * rain_spd[i] * rain_time_scale * rain_slant_x) % w
                    l_cur = rain_len[i] * (0.75 + 0.55 * charge_u)
                    rx2 = rx - l_cur * rain_slant_x
                    ry2 = ry - l_cur
                    # Glow brighter in crimson/gold during meridian charge
                    if charge_u > 0.15 and rain_glow_pick[i] < (0.25 + 0.65 * charge_u):
                        if rain_glow_pick[i] < 0.45:
                            r_col = (1.35 * (0.4 + 0.6 * charge_u), 0.78 * (0.4 + 0.6 * charge_u), 0.24)
                        else:
                            r_col = (1.35 * (0.4 + 0.6 * charge_u), 0.20, 0.22)
                    else:
                        r_col = (0.42, 0.30, 0.34)
                    cv2.line(
                        fx_layer,
                        (int(rx), int(ry)),
                        (int(rx2), int(ry2)),
                        r_col,
                        1,
                        cv2.LINE_AA,
                    )

                # Water surface rain ripples in Beat 1 (fade out as shear intensifies)
                rip_vis = 1.0 - smoothstep(1400.0, 2000.0, t_ms)
                if rip_vis > 0.05:
                    for i in range(n_ripples):
                        u_rip = (t_s * rip_rate[i] + rip_phase[i]) % 1.0
                        rad_x = int(round((4.0 + 26.0 * u_rip) * (w / 1280.0)))
                        rad_y = max(1, int(round(rad_x * 0.22)))
                        alpha_r = (1.0 - u_rip) * 0.42 * rip_vis
                        cv2.ellipse(
                            fx_layer,
                            (int(rip_x[i]), int(rip_y[i])),
                            (rad_x, rad_y),
                            0.0,
                            0.0,
                            360.0,
                            (alpha_r * 1.15, alpha_r * 0.58, alpha_r * 0.32),
                            1,
                            cv2.LINE_AA,
                        )

                # Branching crimson & molten-gold lightning on twos (1.18s -> 2.27s)
                if 1180.0 <= t_ms <= 2275.0:
                    step_seed = CONFIG["seed"] + (f // 2) * 37
                    bolt_rng = np.random.default_rng(step_seed)
                    n_bolts = 3 if t_ms < 1780.0 else 7
                    cx_px = (0.5 + 0.5 * ecx) * w
                    cy_px = (0.5 + 0.5 * (ecy / aspect)) * h
                    for b_i in range(n_bolts):
                        # Anchor along the diagonal meridian slash
                        para_off = bolt_rng.uniform(-0.42, 0.42) * w
                        ax = cx_px + stx * para_off
                        ay = cy_px + sty * para_off
                        a_b = bolt_rng.uniform(0.0, 2.0 * math.pi)
                        r_end = bolt_rng.uniform(0.18, 0.48) * w
                        p_end = (ax + math.cos(a_b) * r_end, ay + math.sin(a_b) * r_end)
                        b_col = (1.55, 0.92, 0.22) if (b_i % 2 == 0) else (1.55, 0.16, 0.22)
                        draw_lightning_bolt(
                            fx_layer,
                            (ax, ay),
                            p_end,
                            b_col,
                            bolt_rng,
                            displacement=24.0 * (w / 1280.0),
                            thickness=max(1, int(round(1.6 * w / 1280.0))),
                            depth=4,
                        )

                # Peripheral anime speed lines (1.55s -> 2.27s)
                sl_u = smoothstep(1550.0, 2260.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 19)
                    cx_px = (0.5 + 0.5 * ecx) * w
                    cy_px = (0.5 + 0.5 * (ecy / aspect)) * h
                    for _ in range(int(38 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.30, 0.50) * w
                        r2 = 0.78 * w
                        p1 = (int(cx_px + math.cos(a_s) * r1), int(cy_px + math.sin(a_s) * r1))
                        p2 = (int(cx_px + math.cos(a_s) * r2), int(cy_px + math.sin(a_s) * r2))
                        cv2.line(fx_layer, p1, p2, (1.25 * sl_u, 0.65 * sl_u, 0.28 * sl_u), 1, cv2.LINE_AA)

                frame += fx_layer

                # ── BEAT 3a: 2-FRAME STARK RED/BLACK/WHITE SHOUGEKI-E IMPACT FRAME (2280-2322ms) ──
                if 2280.0 <= t_ms <= 2322.0:
                    # Bisected total solar eclipse silhouette split along the diagonal meridian!
                    shift_t = 0.068
                    shift_n = 0.032
                    # Upper-left semicircle center & lower-right semicircle center
                    dx1 = gx - (ecx + stx * shift_t + snx * shift_n)
                    dy1 = gy - (ecy + sty * shift_t + sny * shift_n)
                    r1 = np.sqrt(dx1 * dx1 + dy1 * dy1)
                    half1 = (r1 < 0.21) & (d_perp_e > 0.022)

                    dx2 = gx - (ecx - stx * shift_t - snx * shift_n)
                    dy2 = gy - (ecy - sty * shift_t - sny * shift_n)
                    r2 = np.sqrt(dx2 * dx2 + dy2 * dy2)
                    half2 = (r2 < 0.21) & (d_perp_e < -0.022)

                    bisected_moon = half1 | half2
                    slash_void = np.abs(d_perp_e) <= 0.028
                    slash_crimson_rim = (np.abs(d_perp_e) > 0.024) & (np.abs(d_perp_e) <= 0.048)

                    # Organic manga ink speed needles (uneven high-frequency burst, not geometric stripes)
                    ray_sig = (
                        np.sin(gtheta_e * 47.0 + 0.35) * 0.45
                        + np.sin(gtheta_e * 83.0 - 1.10) * 0.35
                        + np.cos(gtheta_e * 131.0 + 0.70) * 0.20
                    )
                    outer_rays = (ray_sig > 0.48) & (gr_e > 0.34)

                    # Frame 1 (2280-2302ms): Stark white flash + pitch-black bisected eclipse + crimson slash edge
                    if t_ms <= 2302.0:
                        imp = np.full((h, w, 3), 1.65, dtype=np.float32)
                        # Razor ink-black outer manga speed needles
                        imp[outer_rays] = np.array([0.03, 0.015, 0.02], dtype=np.float32)
                        # Pitch-black bisected eclipse halves + crisp crimson crescent corona rim
                        rim1 = (np.abs(r1 - 0.215) < 0.014) & (d_perp_e > 0.022)
                        rim2 = (np.abs(r2 - 0.215) < 0.014) & (d_perp_e < -0.022)
                        imp[rim1 | rim2] = np.array([1.75, 0.10, 0.14], dtype=np.float32)
                        imp[bisected_moon] = np.array([0.015, 0.008, 0.015], dtype=np.float32)
                        # Crimson border along the sever plane
                        imp[slash_crimson_rim] = np.array([1.85, 0.08, 0.12], dtype=np.float32)
                        # Blinding white diagonal sever core
                        imp[slash_void] = np.array([2.45, 2.40, 2.30], dtype=np.float32)
                    else:
                        # Frame 2 (2302-2322ms): Inverted pitch-black sky + crimson-white sever eruption
                        imp = np.full((h, w, 3), 0.025, dtype=np.float32)
                        imp[outer_rays] = np.array([1.65, 0.12, 0.15], dtype=np.float32)
                        # Burning crimson-white crescent outline around bisected eclipse
                        rim1 = (np.abs(r1 - 0.215) < 0.018) & (d_perp_e > 0.020)
                        rim2 = (np.abs(r2 - 0.215) < 0.018) & (d_perp_e < -0.020)
                        imp[rim1 | rim2] = np.array([2.15, 0.28, 0.14], dtype=np.float32)
                        imp[slash_crimson_rim] = np.array([1.95, 0.10, 0.14], dtype=np.float32)
                        imp[slash_void] = np.array([2.55, 2.50, 2.42], dtype=np.float32)

                    rgb = apply_chromatic_aberration(filmic_tonemap(imp, exposure=1.35), 4.5 * (w / 1280.0))
                else:
                    # Bloom + seamless whiteout ramp into 2430-2450ms
                    frame = add_multipass_bloom(frame, threshold=0.62, strength=0.58 + 0.38 * charge_u)
                    white_u = smoothstep(2330.0, 2430.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 7.5 * (white_u ** 1.25)
                    rgb = filmic_tonemap(frame, exposure=1.18)
                    ca_shift = (3.0 * charge_u + 5.5 * det_u) * (w / 1280.0)
                    if ca_shift >= 0.8 and white_u < 0.85:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 4: CALM DEEP OBSIDIAN-CRIMSON TWILIGHT AFTERMATH (t >= 2450ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                # Damped spring settle from 1.07x -> 1.00x
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.2)
                # Gentle damped aftershock decay over first 240ms
                shk = 4.5 * math.exp(-dt_after * 12.5) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 92.0)
                sy = shk * math.cos(dt_after * 108.0)

                frame = sample_camera_plate(plate_after, w, h, zoom, 0.0, sx, sy)

                # Calm deep obsidian-crimson twilight grade & uncluttered center (30-42% luminance)
                # so SchoolJudge's ACCEPTED/AC UI pops cleanly!
                center_calm = 0.36 + 0.48 * np.clip(gr / 0.82, 0.0, 1.0) ** 1.45
                frame *= center_calm[:, :, None]
                # Deep obsidian-crimson twilight color balance (tame excessive bright cyan/yellow horizon glare)
                frame[:, :, 0] *= 0.88
                frame[:, :, 1] *= 0.62
                frame[:, :, 2] *= 0.72

                # Gentle drifting golden-red embers (softer inside dead-center UI box)
                ember_layer = np.zeros_like(frame)
                for i in range(n_embers):
                    ex = (emb_x0[i] + emb_vx[i] * dt_after + 6.0 * math.sin(dt_after * 2.2 + emb_phase[i])) % w
                    ey = (emb_y0[i] + emb_vy[i] * dt_after) % h
                    nx = (ex / w - 0.5) * 2.0
                    ny = (ey / h - 0.5) * 2.0
                    edge_boost = 0.32 + 0.68 * clamp01(math.hypot(nx, ny) / 0.85)
                    twinkle = 0.72 + 0.28 * math.sin(dt_after * 5.0 + emb_phase[i])
                    b = edge_boost * twinkle
                    if emb_hue[i] < 0.55:
                        # Warm molten gold ember
                        col = (1.38 * b, 0.82 * b, 0.22 * b)
                    else:
                        # Glowing crimson ember
                        col = (1.35 * b, 0.24 * b, 0.20 * b)
                    cv2.circle(ember_layer, (int(ex), int(ey)), int(emb_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(ember_layer, (0, 0), sigmaX=1.4, sigmaY=1.4)

                # Residual whiteout tail (first 160ms after 2450ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.16, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.85) + 4.5 * (tail_white ** 1.55)

                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.35)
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
