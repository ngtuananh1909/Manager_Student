"""
Third Impact: Crimson Horizon (`ac_anime_eva_horizon`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_third_impact_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_third_impact_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "third_impact",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2450,  # Syncs with Celebration3D whiteout veil (2430-2450ms peak -> 2450ms AC reveal)
    "sample_rate": 48000,
    "seed": 202619,
    "plate_opening": "src/assets/anime-scenes/eva-horizon.jpg",
    "plate_aftermath": "src/assets/anime-scenes/gm-crimson-rift.jpg",
    "output_mp4": "public/cutscenes/third_impact.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/third_impact/contact_sheet.png",
    "contact_timestamps_ms": [350, 1280, 2020, 2365, 2455, 3450],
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
    # Procedural crimson sea fallback
    y = np.linspace(0.0, 1.0, oh, dtype=np.float32)[:, None]
    arr = np.zeros((oh, ow, 3), dtype=np.float32)
    arr[:, :, 0] = 0.14 + 0.16 * y
    arr[:, :, 1] = 0.02 + 0.04 * (1.0 - np.abs(y - 0.5) * 2.0)
    arr[:, :, 2] = 0.05 + 0.08 * (1.0 - y)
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


def apply_atmospheric_lensing(
    img: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    cy: float,
    lens_strength: float,
    heat_shimmer: float,
    t_s: float,
) -> np.ndarray:
    """Atmospheric halo lensing around the horizon convergence + crimson sea heat shimmer via cv2.remap."""
    if lens_strength <= 1e-4 and heat_shimmer <= 1e-4:
        return img
    h, w = img.shape[:2]
    aspect = h / float(w)
    dx_c = gx
    dy_c = gy - cy
    r = np.sqrt(dx_c * dx_c + dy_c * dy_c) + 1e-5

    # Atmospheric ring refraction around the cruciform halo
    ring_pull = lens_strength * np.exp(-((r / 0.44) ** 2)) * (1.0 - np.exp(-((r / 0.09) ** 2)))
    ring_wave = lens_strength * 0.16 * np.sin(r * 22.0 - t_s * 11.0) * np.exp(-((r / 0.58) ** 2))
    radial_disp = ring_pull + ring_wave

    nx = gx - (dx_c / r) * radial_disp
    ny = gy - (dy_c / r) * radial_disp

    # Crimson mirror sea shimmer below horizon (gy > 0.0)
    if heat_shimmer > 1e-4:
        sea_mask = np.clip(gy / aspect, 0.0, 1.0)
        nx += heat_shimmer * sea_mask * np.sin(gy * 52.0 - t_s * 8.5)
        ny += heat_shimmer * 0.35 * sea_mask * np.cos(gx * 16.0 + t_s * 6.0)

    map_x = ((nx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ny / aspect + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def add_celestial_beam(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    bx: float,
    tilt: float,
    width: float,
    intensity: float,
    t_s: float,
) -> None:
    """Add a luminous golden-white celestial pillar descending onto the crimson mirror sea with water reflection."""
    if intensity <= 1e-4:
        return
    # Slight tilt above horizon, mirrored shimmer below horizon (y > 0.0)
    above = (gy <= 0.02).astype(np.float32)
    below = (gy > 0.02).astype(np.float32)

    x_line = bx + tilt * np.minimum(gy, 0.02)
    d_above = np.abs(gx - x_line)
    # Shimmering reflection across the crimson sea
    ripple = 0.012 * np.sin(gy * 65.0 - t_s * 12.0) * np.clip(gy / 0.56, 0.0, 1.0)
    d_below = np.abs(gx - (bx + ripple))

    core_a = np.exp(-((d_above / (width * 0.38)) ** 2)) * above
    mid_a = np.exp(-((d_above / (width * 1.35)) ** 2)) * above
    halo_a = np.exp(-((d_above / (width * 4.2)) ** 2)) * above

    # Sea reflection spreads wider with distance from horizon
    w_sea = width * (1.1 + 2.4 * np.clip(gy / 0.56, 0.0, 1.0))
    refl = np.exp(-((d_below / w_sea) ** 2)) * np.exp(-np.clip(gy, 0.0, 1.0) * 2.1) * below

    # Horizon splash flare where beam touches the crimson sea
    r_hit = np.sqrt((gx - bx) ** 2 + ((gy - 0.01) * 2.2) ** 2)
    splash = np.exp(-((r_hit / (width * 4.5)) ** 2)) * 1.15

    e_core = (core_a * 2.2 + splash * 1.4 + refl * 0.85) * intensity
    e_gold = (mid_a * 1.45 + halo_a * 0.55 + splash * 0.95 + refl * 0.75) * intensity
    e_crim = (halo_a * 0.65 + refl * 0.55) * intensity

    buf[:, :, 0] += e_core * 1.05 + e_gold * 1.35 + e_crim * 1.15
    buf[:, :, 1] += e_core * 0.98 + e_gold * 0.88 + e_crim * 0.14
    buf[:, :, 2] += e_core * 0.88 + e_gold * 0.32 + e_crim * 0.18


def add_cruciform_horizon_flare(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    cy: float,
    cross_u: float,
    det_u: float,
    t_s: float,
) -> None:
    """Giant luminous Evangelion-style cruciform light pillar + concentric celestial halo rings."""
    if cross_u <= 1e-4:
        return
    dx = gx
    dy = gy - cy
    r = np.sqrt(dx * dx + dy * dy) + 1e-5
    ang = np.arctan2(dy, dx)

    # Vertical celestial shaft
    v_w = 0.024 + 0.055 * cross_u + 0.14 * (det_u ** 1.8)
    v_core = np.exp(-((dx / (v_w * 0.42)) ** 2))
    v_glow = np.exp(-((dx / (v_w * 2.4)) ** 2))

    # Horizontal cross-arm (classic cruciform proportions, slightly narrower vertically)
    h_w = 0.018 + 0.036 * cross_u + 0.11 * (det_u ** 1.8)
    arm_span = 0.32 + 0.58 * cross_u + 0.40 * det_u
    h_env = np.exp(-((dx / arm_span) ** 4))
    h_core = np.exp(-((dy / (h_w * 0.45)) ** 2)) * h_env
    h_glow = np.exp(-((dy / (h_w * 2.5)) ** 2)) * np.exp(-((dx / (arm_span * 1.45)) ** 2))

    # Central celestial singularity flare
    core_rad = 0.065 + 0.14 * cross_u + 0.48 * (det_u ** 2.0)
    orb_core = np.exp(-((r / (core_rad * 0.52)) ** 2.6)) * 2.4
    orb_halo = np.exp(-((r / (core_rad * 2.1)) ** 2)) * 1.15

    # Concentric celestial halo rings (3 expanding golden-crimson rings with subtle octagonal AT-field harmonic)
    oct_mod = 1.0 + 0.035 * np.cos(8.0 * ang + t_s * 1.8)
    r_oct = r * oct_mod
    rings = np.zeros_like(r)
    for idx, (r0, spd, w_ring) in enumerate([(0.12, 0.48, 0.014), (0.20, 0.72, 0.018), (0.06, 0.30, 0.011)]):
        rr = r0 + spd * (cross_u ** 1.25) + 0.35 * det_u
        rings += np.exp(-(((r_oct - rr) / w_ring) ** 2)) * (1.15 - 0.22 * idx)

    # Wide anamorphic horizon bloom
    anamorphic = np.exp(-((dy / (0.035 + 0.05 * det_u)) ** 2)) * np.exp(-((dx / 1.35) ** 2)) * (0.75 + 1.4 * det_u)

    intensity = cross_u * (0.85 + 1.15 * cross_u + 2.2 * det_u)
    white_hot = (v_core * 1.55 + h_core * 1.35 + orb_core + anamorphic * 0.7) * intensity
    gold_mid = (v_glow * 0.85 + h_glow * 0.78 + orb_halo + rings * 1.25 + anamorphic * 0.85) * intensity
    crimson_outer = (orb_halo * 0.75 + rings * 0.85) * intensity

    buf[:, :, 0] += white_hot * 1.08 + gold_mid * 1.35 + crimson_outer * 1.25
    buf[:, :, 1] += white_hot * 1.00 + gold_mid * 0.82 + crimson_outer * 0.14
    buf[:, :, 2] += white_hot * 0.90 + gold_mid * 0.28 + crimson_outer * 0.20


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


def synthesize_third_impact_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer 48kHz stereo SFX for Third Impact: Crimson Horizon:
    1. Deep apocalyptic sub-organ drone (0.00s -> 2.35s)
    2. Soaring harmonic convergence swell (0.65s -> 2.35s)
    3. 60ms vacuum drop (2.350s -> 2.410s) -> horizon impact boom (2.410s)
    4. Luminous AC resolution chord (2.490s) + 250ms tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 88)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    vacuum_start_s = 2.350
    impact_s = 2.410
    chord_s = 2.490

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < impact_s, 0.04, 0.0)).astype(np.float32)

    # Layer 1: Deep apocalyptic sub-organ drone (A1=55Hz pipe-organ harmonic stack)
    u_pre = np.clip(t / vacuum_start_s, 0.0, 1.0)
    organ_env = np.clip(t / 0.42, 0.0, 1.0) * (0.45 + 0.55 * (u_pre ** 1.4)) * vacuum_gate
    organ_l = (
        0.24 * np.sin(2.0 * np.pi * 55.0 * t)
        + 0.14 * np.sin(2.0 * np.pi * 110.0 * t + 0.3)
        + 0.08 * np.sin(2.0 * np.pi * 164.81 * t + 0.7)
        + 0.05 * np.sin(2.0 * np.pi * 220.0 * t + 1.2)
    ) * organ_env
    organ_r = (
        0.24 * np.sin(2.0 * np.pi * 55.35 * t)
        + 0.14 * np.sin(2.0 * np.pi * 110.55 * t + 0.8)
        + 0.08 * np.sin(2.0 * np.pi * 165.40 * t + 0.2)
        + 0.05 * np.sin(2.0 * np.pi * 220.90 * t + 1.6)
    ) * organ_env
    left += organ_l
    right += organ_r

    # Layer 2: Soaring harmonic convergence swell (twin beams converging stereo -> center)
    u_swell = np.clip((t - 0.55) / (vacuum_start_s - 0.55), 0.0, 1.0)
    swell_on = (t >= 0.55).astype(np.float32) * vacuum_gate
    swell_env = (u_swell ** 1.75) * swell_on

    f_beam_l = 220.0 + 440.0 * (u_swell ** 2.2)
    f_beam_r = 329.63 + 550.0 * (u_swell ** 2.2)
    ph_l = 2.0 * np.pi * np.cumsum(f_beam_l) / sr
    ph_r = 2.0 * np.pi * np.cumsum(f_beam_r) / sr

    sig_l = (0.16 * np.sin(ph_l) + 0.08 * np.sin(2.0 * ph_l) + 0.04 * np.sin(3.0 * ph_l)) * swell_env
    sig_r = (0.16 * np.sin(ph_r) + 0.08 * np.sin(2.0 * ph_r) + 0.04 * np.sin(3.0 * ph_r)) * swell_env

    # Stereo beams start wide and converge smoothly to center
    pan_w = 0.58 * (1.0 - u_swell ** 1.5)
    left += sig_l * (0.5 + pan_w) + sig_r * (0.5 - pan_w)
    right += sig_l * (0.5 - pan_w) + sig_r * (0.5 + pan_w)

    # Shimmering celestial air rush during cruciform bloom
    sos_air = signal.butter(3, [1400, 7800], btype="bandpass", fs=sr, output="sos")
    air_rush = signal.sosfilt(sos_air, noise).astype(np.float32) * 0.16 * (u_swell ** 2.1) * swell_on
    left += air_rush * 0.96
    right += air_rush * 1.04

    # Layer 3: Colossal horizon impact boom at 2.410s (after 60ms vacuum drop 2.350..2.410s)
    dt_b = np.clip(t - impact_s, 0.0, None)
    b_on = (t >= impact_s).astype(np.float32)
    b_freq = 32.0 + 130.0 * np.exp(-dt_b * 9.5)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.88 * np.tanh(1.9 * np.sin(b_phase)) * np.exp(-dt_b * 2.4) * b_on

    sos_roar = signal.butter(3, [320, 5600], btype="bandpass", fs=sr, output="sos")
    horizon_roar = signal.sosfilt(sos_roar, noise).astype(np.float32) * 0.32 * np.exp(-dt_b * 4.5) * b_on
    # Celestial bell transient at impact
    bell = (
        0.11 * np.sin(2.0 * np.pi * 880.0 * dt_b)
        + 0.07 * np.sin(2.0 * np.pi * 1760.0 * dt_b)
    ) * np.exp(-dt_b * 6.5) * b_on

    left += sub_boom + horizon_roar * 0.97 + bell * 1.04
    right += sub_boom + horizon_roar * 1.03 + bell * 0.96

    # Layer 4: Luminous AC resolution chord blooming at 2.490s (radiant A-major9 celestial resolution)
    dt_c = np.clip(t - chord_s, 0.0, None)
    c_on = (t >= chord_s).astype(np.float32)
    attack = np.clip(dt_c / 0.04, 0.0, 1.0)
    chord_l = (
        0.13 * np.sin(2.0 * np.pi * 440.00 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 659.25 * dt_c)
        + 0.09 * np.sin(2.0 * np.pi * 830.61 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 987.77 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1318.51 * dt_c)
    ) * attack * np.exp(-dt_c * 1.65) * c_on
    chord_r = (
        0.13 * np.sin(2.0 * np.pi * 440.90 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 660.50 * dt_c)
        + 0.09 * np.sin(2.0 * np.pi * 832.10 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 989.60 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1320.80 * dt_c)
    ) * attack * np.exp(-dt_c * 1.65) * c_on

    left += chord_l
    right += chord_r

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
    sheet = Image.new("RGB", (cols * tw, rows * th), (12, 6, 8))
    draw = ImageDraw.Draw(sheet)
    labels = [
        "Crimson Sea",
        "Twin Beams",
        "Cruciform Halo",
        "Shougeki-e",
        "Whiteout/Reveal",
        "Aftermath (AC)",
    ]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 225, r * th + 30], fill=(14, 6, 10))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(255, 244, 232))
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
    # Ascending red-gold light motes during convergence (Beat 1-3)
    n_asc = 155
    asc_x0 = rng.uniform(0.0, w, n_asc)
    asc_y0 = rng.uniform(0.0, h, n_asc)
    asc_vy = rng.uniform(-95.0, -32.0, n_asc)
    asc_vx = rng.uniform(-10.0, 10.0, n_asc)
    asc_sz = rng.integers(1, 3, n_asc)
    asc_gold = rng.random(n_asc) < 0.55

    # Calm aftermath ascending red-gold motes (Beat 5)
    n_motes = 90
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-8.0, 8.0, n_motes)
    mote_vy = rng.uniform(-24.0, -7.0, n_motes)
    mote_sz = rng.integers(1, 4, n_motes)
    mote_hue = rng.random(n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_third_impact_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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
                # ── BEATS 1–4: CRIMSON SEA -> TWIN BEAMS -> CRUCIFORM HALO -> SHOUGEKI-E -> WHITEOUT ──
                u_build = clamp01(t_ms / 2350.0)
                beam_conv = smoothstep(700.0, 1950.0, t_ms)
                cross_u = smoothstep(1450.0, 2345.0, t_ms)
                det_u = smoothstep(2388.0, 2448.0, t_ms)

                zoom = 1.00 + 0.06 * smoothstep(0.0, 1100.0, t_ms) + 0.19 * (smoothstep(1100.0, 2350.0, t_ms) ** 2.0)
                roll_deg = 1.1 * math.sin(t_s * 1.4) * (1.0 - 0.6 * u_build)

                shake_amp = (0.7 + 7.2 * (smoothstep(1200.0, 2350.0, t_ms) ** 2.0)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 112.0)
                shake_y = shake_amp * math.cos(t_s * 131.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Atmospheric lensing intensifies as twin beams merge into cruciform halo
                lens_u = smoothstep(1150.0, 2350.0, t_ms)
                frame = apply_atmospheric_lensing(
                    frame,
                    gx,
                    gy,
                    cy=-0.05,
                    lens_strength=0.36 * lens_u,
                    heat_shimmer=0.007 + 0.014 * u_build,
                    t_s=t_s,
                )

                # Subtle outer vignette to keep golden-white beams glowing against deep crimson
                vig = 1.0 - 0.28 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Horizon golden-crimson glow ramp
                hor_glow = np.exp(-(((gy - 0.01) / (0.06 + 0.08 * u_build)) ** 2)) * (0.28 + 0.72 * u_build)
                frame[:, :, 0] += hor_glow * 1.25
                frame[:, :, 1] += hor_glow * 0.42
                frame[:, :, 2] += hor_glow * 0.16

                # Twin golden-white celestial light beams converging from ±0.56 -> 0.0
                beam_intro = smoothstep(420.0, 920.0, t_ms)
                beam_fade = 1.0 - smoothstep(1920.0, 2240.0, t_ms)
                if beam_intro * beam_fade > 0.01:
                    sep = 0.56 * (1.0 - (beam_conv ** 2.1))
                    tilt = 0.16 * (1.0 - beam_conv)
                    b_w = 0.022 + 0.022 * beam_conv
                    b_int = beam_intro * beam_fade * (0.95 + 0.65 * beam_conv)
                    add_celestial_beam(frame, gx, gy, -sep, -tilt, b_w, b_int, t_s)
                    add_celestial_beam(frame, gx, gy, +sep, +tilt, b_w, b_int, t_s)

                # Giant luminous cruciform + concentric halo horizon flare (1450ms..2448ms)
                if cross_u > 0.01:
                    add_cruciform_horizon_flare(frame, gx, gy, cy=-0.05, cross_u=cross_u, det_u=det_u, t_s=t_s)

                # Ascending red-gold light motes + rising light streaks + radial speed lines
                fx_layer = np.zeros_like(frame)
                for i in range(n_asc):
                    accel = 1.0 + 3.2 * (u_build ** 1.6)
                    mx = (asc_x0[i] + asc_vx[i] * t_s) % w
                    my = (asc_y0[i] + asc_vy[i] * t_s * accel) % h
                    streak_len = (4.0 + 28.0 * (u_build ** 1.8)) * (h / 720.0)
                    col = (2.15, 1.55, 0.55) if asc_gold[i] else (2.10, 0.28, 0.34)
                    cv2.line(
                        fx_layer,
                        (int(mx), int(my)),
                        (int(mx), int(my + streak_len)),
                        col,
                        int(asc_sz[i]),
                        cv2.LINE_AA,
                    )

                # Peripheral celestial radial speed lines (1580ms..2350ms)
                sl_u = smoothstep(1580.0, 2340.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 19)
                    cx_px, cy_px = w * 0.5, h * (0.5 - 0.05 / (2.0 * aspect))
                    for _ in range(int(38 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.30, 0.48) * w
                        r2 = 0.80 * w
                        p1 = (int(cx_px + math.cos(a_s) * r1), int(cy_px + math.sin(a_s) * r1))
                        p2 = (int(cx_px + math.cos(a_s) * r2), int(cy_px + math.sin(a_s) * r2))
                        cv2.line(
                            fx_layer,
                            p1,
                            p2,
                            (1.65 * sl_u, 1.15 * sl_u, 0.48 * sl_u),
                            1,
                            cv2.LINE_AA,
                        )

                frame += fx_layer

                # ── 2-FRAME STARK CRIMSON/GOLD/WHITE SHOUGEKI-E IMPACT (2350ms..2388ms) ──
                if 2350.0 <= t_ms <= 2388.0:
                    dx_i = gx
                    dy_i = gy + 0.05
                    r_i = np.sqrt(dx_i * dx_i + dy_i * dy_i)
                    cross_imp = ((np.abs(dx_i) < 0.075) | ((np.abs(dy_i) < 0.055) & (np.abs(dx_i) < 0.72))).astype(np.float32)
                    halo_imp = (np.abs(r_i - 0.34) < 0.025).astype(np.float32)
                    rays = (np.sin(gtheta * 30.0 + 0.3) > 0.38).astype(np.float32)

                    if t_ms <= 2369.0:
                        # Frame 1: Deep crimson-obsidian ink with blazing white cruciform & golden burst rays
                        frame = np.stack(
                            [
                                np.clip(0.18 + rays * 1.45 + cross_imp * 2.5 + halo_imp * 2.2, 0.0, 3.0),
                                np.clip(rays * 0.95 + cross_imp * 2.4 + halo_imp * 1.4, 0.0, 3.0),
                                np.clip(rays * 0.25 + cross_imp * 2.3 + halo_imp * 0.4, 0.0, 3.0),
                            ],
                            axis=2,
                        )
                    else:
                        # Frame 2: Inverted incandescent gold-white sky with stark blood-crimson cruciform & halo
                        inv = 1.0 - np.clip(cross_imp + halo_imp, 0.0, 1.0) * 0.92
                        frame = np.stack(
                            [
                                inv * 2.25 + (cross_imp + halo_imp) * 1.85,
                                inv * 1.95 + cross_imp * 0.14,
                                inv * 1.45 + cross_imp * 0.18,
                            ],
                            axis=2,
                        )
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.35), 7.5 * (w / 1280.0))
                else:
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.60 + 0.36 * cross_u)
                    # Seamless whiteout ramp peaking at 2430-2450ms
                    white_u = smoothstep(2382.0, 2442.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 6.5 * (white_u ** 1.25)
                    rgb = filmic_tonemap(frame, exposure=1.18)
                    ca_shift = (3.4 * cross_u + 5.2 * det_u) * (w / 1280.0)
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 5: SERENE DEEP CRIMSON-TWILIGHT HORIZON AFTERMATH (t >= 2450ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.2)
                shk = 4.8 * math.exp(-dt_after * 12.0) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 92.0)
                sy = shk * math.cos(dt_after * 108.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Calm darker center zone (30-42% luminance) so SchoolJudge's ACCEPTED/AC UI pops cleanly
                center_calm = 0.44 + 0.56 * (np.clip(gr / 0.80, 0.0, 1.0) ** 1.45)
                frame *= center_calm[:, :, None]

                # Gently ascending red-gold light motes around outer edges
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.28 + 0.72 * clamp01(math.hypot(nx, ny) / 0.85)
                    if mote_hue[i] < 0.58:
                        col = (1.55 * edge_boost, 1.05 * edge_boost, 0.35 * edge_boost)
                    else:
                        col = (1.50 * edge_boost, 0.22 * edge_boost, 0.28 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)

                # Residual whiteout tail (first 160ms after 2450ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.16, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.86) + 4.4 * (tail_white ** 1.55)
                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.34)
                rgb = filmic_tonemap(frame, exposure=1.06)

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
