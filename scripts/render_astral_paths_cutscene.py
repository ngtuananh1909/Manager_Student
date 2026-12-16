"""
Coordinate: Astral Paths (`ac_anime_aot_paths`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_astral_paths_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_astral_paths_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "astral_paths",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,  # Syncs with Celebration3D whiteout veil (2380-2400ms whiteout -> 2400ms AC reveal)
    "sample_rate": 48000,
    "seed": 202611,
    "plate_opening": "src/assets/anime-scenes/aot-paths.jpg",
    "plate_aftermath": "src/assets/anime-scenes/lgm-celestial-prism.jpg",
    "output_mp4": "public/cutscenes/astral_paths.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/astral_paths/contact_sheet.png",
    "contact_timestamps_ms": [350, 1350, 2050, 2320, 2390, 3450],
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
    x = np.linspace(0.0, 1.0, ow, dtype=np.float32)[None, :]
    arr = np.zeros((oh, ow, 3), dtype=np.float32)
    arr[:, :, 0] = 0.03 + 0.05 * y
    arr[:, :, 1] = 0.04 + 0.05 * y
    arr[:, :, 2] = 0.12 + 0.09 * np.sin(x * math.pi)
    return arr


def sample_camera_plate(
    plate: np.ndarray,
    w: int,
    h: int,
    zoom: float,
    roll_deg: float,
    shake_x: float,
    shake_y: float,
    pan_x: float = 0.0,
    pan_y: float = 0.0,
) -> np.ndarray:
    """Extract a camera-transformed 16:9 frame from an overscanned plate with zero black corners."""
    oh, ow = plate.shape[:2]
    center = (ow * 0.5 + shake_x + pan_x, oh * 0.5 + shake_y + pan_y)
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


def apply_vertical_convergence_warp(
    img: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    strength: float,
    lift: float,
    pillar_x: float = 0.0,
) -> np.ndarray:
    """Warp starry cosmos inward toward the vertical Coordinate axis & upward via cv2.remap."""
    if strength <= 1e-4 and abs(lift) <= 1e-4:
        return img
    h, w = img.shape[:2]
    aspect = h / float(w)
    dx = gx - pillar_x
    dist_x = np.abs(dx)
    # Pinch horizontally toward the vertical Coordinate axis while sweeping upward
    horiz_env = np.exp(-((dist_x / 0.52) ** 2))
    pinch = strength * horiz_env * (1.0 - np.exp(-((dist_x / 0.09) ** 2)))
    nx = pillar_x + dx * (1.0 - pinch)
    # Gentle vertical upward convergence pull strongest near the pillar
    ny = gy + lift * horiz_env * (0.35 + 0.65 * (1.0 - (gy / max(aspect, 1e-5)) * 0.5))

    map_x = ((nx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ny / max(aspect, 1e-5) + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def add_coordinate_pillar(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    pillar_x: float,
    width_scale: float,
    intensity: float,
    t_s: float,
    flare_boost: float = 0.0,
) -> None:
    """Additive towering vertical golden-white Coordinate light pillar with helical shimmer."""
    if intensity <= 1e-4:
        return
    dx = gx - pillar_x
    # Slight upward widening as it branches into the cosmos
    y_norm = np.clip((0.56 - gy) / 1.12, 0.0, 1.0)  # 0 at bottom, 1 at top
    base_w = width_scale * (0.048 + 0.032 * (y_norm ** 1.4))
    # Subtle helical wave modulation along the pillar
    wave_shift = 0.012 * width_scale * np.sin(gy * 11.0 - t_s * 7.5) * (0.4 + 0.6 * y_norm)
    d_eff = np.abs(dx - wave_shift)

    # 3-pass cel glow: focused warm gold aura + crisp golden plasma + blinding white core
    outer = np.exp(-((d_eff / (base_w * 2.8)) ** 2)) * 0.48 * intensity
    mid = np.exp(-((d_eff / (base_w * 1.15)) ** 2.6)) * 1.10 * intensity
    core = np.exp(-((d_eff / (base_w * 0.38)) ** 2.2)) * 2.10 * intensity

    # Ground/horizon radiant base nexus where the pillar anchors into the astral desert
    r_base = np.sqrt((dx * 0.85) ** 2 + ((gy - 0.18) * 2.4) ** 2)
    base_glow = np.exp(-((r_base / (0.20 + 0.12 * width_scale)) ** 2)) * 0.72 * intensity

    # Outer gold (1.15, 0.80, 0.25), mid bright gold (1.45, 1.18, 0.58), hot white core
    buf[:, :, 0] += outer * 1.18 + mid * 1.48 + core * 1.08 + base_glow * 1.35
    buf[:, :, 1] += outer * 0.84 + mid * 1.22 + core * 1.02 + base_glow * 1.05
    buf[:, :, 2] += outer * 0.30 + mid * 0.64 + core * 0.96 + base_glow * 0.52

    if flare_boost > 1e-4:
        # Anamorphic horizontal celestial flare at upper-center Coordinate nexus
        flare = np.exp(-(((gy + 0.02) / (0.022 + 0.02 * flare_boost)) ** 2)) * np.exp(-((dx / 0.85) ** 2))
        flare *= 1.05 * flare_boost
        buf[:, :, 0] += flare * 1.35
        buf[:, :, 1] += flare * 1.12
        buf[:, :, 2] += flare * 0.72


def draw_celestial_filaments(
    layer: np.ndarray,
    w: int,
    h: int,
    pillar_px: float,
    branch_u: float,
    t_s: float,
    filament_specs: List[Tuple[float, float, float, float, float]],
) -> None:
    """Draw glowing branching golden-white Coordinate filaments curving upward across the cosmos."""
    if branch_u <= 0.01:
        return
    scale = w / 1280.0
    anchor_y = h * 0.62
    for side, spread_x, ctrl_y, wave_freq, phase in filament_specs:
        # Grow from anchor upward as branch_u increases
        n_pts = 28
        pts = []
        max_s = clamp01(branch_u * 1.25 - phase * 0.12)
        if max_s <= 0.05:
            continue
        for k in range(n_pts):
            u = (k / float(n_pts - 1)) * max_s
            # Cubic-like graceful branching from vertical pillar outward into sky
            bend = (u ** 1.85) * side * spread_x * w
            flutter = math.sin(u * wave_freq - t_s * 6.0 + phase * 6.28) * (10.0 * scale * u)
            px = pillar_px + bend + flutter
            py = anchor_y - (u * (h * (0.72 + ctrl_y * 0.18)))
            pts.append((int(round(px)), int(round(py))))

        arr = np.array(pts, dtype=np.int32)
        alpha = clamp01(branch_u * 1.15)
        # Outer warm golden halo stroke
        cv2.polylines(
            layer,
            [arr],
            False,
            (1.35 * alpha, 0.94 * alpha, 0.34 * alpha),
            thickness=max(3, int(round(6.5 * scale))),
            lineType=cv2.LINE_AA,
        )
        # Crisp bright white-gold filament core
        cv2.polylines(
            layer,
            [arr],
            False,
            (2.35 * alpha, 2.15 * alpha, 1.60 * alpha),
            thickness=max(1, int(round(2.4 * scale))),
            lineType=cv2.LINE_AA,
        )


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
    """Recursive midpoint-displacement golden anime lightning polyline."""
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
        disp *= 0.56

    arr = np.array([(int(round(x)), int(round(y))) for x, y in pts], dtype=np.int32)
    cv2.polylines(layer, [arr], False, color_rgb, thickness=max(2, thickness * 2), lineType=cv2.LINE_AA)
    cv2.polylines(layer, [arr], False, (2.3, 2.2, 1.95), thickness=max(1, thickness), lineType=cv2.LINE_AA)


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


def synthesize_astral_paths_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """4-layer 48kHz stereo SFX: ethereal cosmic choir -> golden resonance & thunder -> 60ms vacuum (2300-2360ms) -> coordinate pillar boom (2360ms) -> majestic AC chord (2440ms) + 250ms tail fade."""
    rng = np.random.default_rng(CONFIG["seed"] + 77)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    vacuum_start_s = 2.300
    detonate_s = 2.360
    chord_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    # Vacuum gate: 1.0 before 2.30s, dips to 0.04 during 2.30-2.36s, 0.0 after
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)
    u_build = np.clip(t / vacuum_start_s, 0.0, 1.0)

    # Layer 1: Ethereal cosmic choir drone (layered detuned open fifth + octave + airy vocal-formant pad)
    choir_env = np.clip(t / 0.40, 0.0, 1.0) * (0.55 + 0.45 * (u_build ** 1.5)) * vacuum_gate
    vib = 1.0 + 0.0035 * np.sin(2.0 * np.pi * 4.8 * t)
    # Warm D-minor/D-add9 ethereal voices (D3=146.83, A3=220, E4=329.63, F#4->A4 shimmer)
    choir_l = (
        0.18 * np.sin(2.0 * np.pi * 146.83 * vib * t)
        + 0.14 * np.sin(2.0 * np.pi * 220.00 * vib * t + 0.4)
        + 0.10 * np.sin(2.0 * np.pi * 329.63 * t + 1.1)
        + 0.07 * np.sin(2.0 * np.pi * 440.00 * t + 0.2)
    ) * choir_env
    choir_r = (
        0.18 * np.sin(2.0 * np.pi * 147.45 * vib * t + 0.3)
        + 0.14 * np.sin(2.0 * np.pi * 220.85 * vib * t + 0.9)
        + 0.10 * np.sin(2.0 * np.pi * 330.90 * t + 0.5)
        + 0.07 * np.sin(2.0 * np.pi * 441.50 * t + 1.4)
    ) * choir_env

    # Subtle cosmic wind/air behind choir
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    sos_air = signal.butter(3, [420, 1800], btype="bandpass", fs=sr, output="sos")
    air_pad = signal.sosfilt(sos_air, noise).astype(np.float32) * 0.09 * choir_env

    left += choir_l + air_pad * 0.95
    right += choir_r + air_pad * 1.05

    # Layer 2: Rising golden resonance sweep & thunder crackle (0.85s -> 2.30s)
    f_res_l = 190.0 + 620.0 * (u_build ** 2.6)
    f_res_r = 193.0 + 626.0 * (u_build ** 2.6)
    ph_l = 2.0 * np.pi * np.cumsum(f_res_l) / sr
    ph_r = 2.0 * np.pi * np.cumsum(f_res_r) / sr
    res_env = smoothstep_vec(0.60, 2.28, t) * vacuum_gate
    left += (0.14 * np.sin(ph_l) + 0.06 * np.sin(2.0 * ph_l)) * res_env
    right += (0.14 * np.sin(ph_r) + 0.06 * np.sin(2.0 * ph_r)) * res_env

    # Deep sub-drone swell
    sub_drone = 0.20 * np.sin(2.0 * np.pi * (46.0 + 18.0 * u_build) * t) * choir_env
    left += sub_drone
    right += sub_drone

    # Thunder & golden lightning crackle pulses
    sos_crackle = signal.butter(3, [1800, 8800], btype="bandpass", fs=sr, output="sos")
    crackle_band = signal.sosfilt(sos_crackle, noise).astype(np.float32)
    sos_rumble = signal.butter(2, [55, 220], btype="bandpass", fs=sr, output="sos")
    rumble_band = signal.sosfilt(sos_rumble, noise).astype(np.float32)

    crackle_env = np.zeros(n, dtype=np.float32)
    for pulse_s in np.linspace(0.95, 2.26, 13):
        dt_p = np.abs(t - pulse_s)
        crackle_env += np.exp(-dt_p * 85.0) * rng.uniform(0.45, 1.0)
    crackle = crackle_band * np.clip(crackle_env, 0.0, 1.25) * 0.14 * vacuum_gate
    rumble = rumble_band * smoothstep_vec(0.90, 2.28, t) * 0.26 * vacuum_gate
    left += crackle * 0.88 + rumble
    right += crackle * 1.12 + rumble

    # Layer 3: Coordinate Pillar Boom at 2.360s (deep celestial impact + thunderous light roar)
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 34.0 + 145.0 * np.exp(-dt_b * 9.5)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.88 * np.tanh(1.9 * np.sin(b_phase)) * np.exp(-dt_b * 2.4) * b_on

    sos_roar = signal.butter(3, [280, 5600], btype="bandpass", fs=sr, output="sos")
    pillar_roar = signal.sosfilt(sos_roar, noise).astype(np.float32) * 0.36 * np.exp(-dt_b * 4.5) * b_on
    # Golden resonant bell transient on impact
    bell_hit = 0.22 * np.sin(2.0 * np.pi * 293.66 * dt_b) * np.exp(-dt_b * 3.8) * b_on
    left += sub_boom + pillar_roar * 0.94 + bell_hit
    right += sub_boom + pillar_roar * 1.06 + bell_hit

    # Layer 4: Majestic AC Chord blooming at 2.440s (warm celestial D major 9th + octave shimmer)
    dt_c = np.clip(t - chord_s, 0.0, None)
    c_on = (t >= chord_s).astype(np.float32)
    c_attack = np.clip(dt_c / 0.045, 0.0, 1.0)
    c_decay = np.exp(-dt_c * 1.45)
    chord_l = (
        0.14 * np.sin(2.0 * np.pi * 293.66 * dt_c)
        + 0.12 * np.sin(2.0 * np.pi * 440.00 * dt_c)
        + 0.10 * np.sin(2.0 * np.pi * 587.33 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 739.99 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1174.66 * dt_c)
    ) * c_attack * c_decay * c_on
    chord_r = (
        0.14 * np.sin(2.0 * np.pi * 294.40 * dt_c)
        + 0.12 * np.sin(2.0 * np.pi * 441.10 * dt_c)
        + 0.10 * np.sin(2.0 * np.pi * 588.80 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 741.80 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1177.20 * dt_c)
    ) * c_attack * c_decay * c_on

    left += chord_l
    right += chord_r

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


def smoothstep_vec(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    u = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return (u * u * (3.0 - 2.0 * u)).astype(np.float32)


def save_contact_sheet(captures: List[Tuple[int, np.ndarray]], out_path: Path) -> None:
    if not captures:
        return
    cols, rows = 3, 2
    tw, th = 426, 240
    sheet = Image.new("RGB", (cols * tw, rows * th), (8, 10, 18))
    draw = ImageDraw.Draw(sheet)
    labels = ["Anticipation", "Coordinate Pillar", "Astral Branching", "Impact Frame", "Whiteout", "Aftermath (AC)"]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 225, r * th + 30], fill=(8, 10, 18))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(248, 245, 230))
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

    # Branching celestial filaments (side, spread_x, height_jitter, wave_freq, phase)
    filament_specs: List[Tuple[float, float, float, float, float]] = [
        (-1.0, 0.42, 0.15, 7.5, 0.00),
        (1.0, 0.44, 0.10, 8.0, 0.08),
        (-1.0, 0.28, 0.25, 9.2, 0.16),
        (1.0, 0.30, 0.22, 8.8, 0.22),
        (-1.0, 0.52, -0.05, 6.5, 0.30),
        (1.0, 0.50, -0.08, 6.8, 0.36),
        (-1.0, 0.16, 0.30, 10.5, 0.42),
        (1.0, 0.18, 0.28, 10.2, 0.48),
        (-1.0, 0.36, 0.05, 7.8, 0.55),
        (1.0, 0.38, 0.02, 8.3, 0.62),
    ]

    # Ascending golden stardust particles during opening/climax
    n_sparks = 145
    sp_x0 = rng.uniform(-0.85, 0.85, n_sparks)
    sp_y0 = rng.uniform(-0.55, 0.55, n_sparks)
    sp_vy = rng.uniform(0.25, 0.95, n_sparks)
    sp_pull = rng.uniform(0.35, 0.95, n_sparks)
    sp_sz = rng.integers(1, 3, n_sparks)

    # Calm golden stardust motes for aftermath
    n_motes = 95
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-11.0, 11.0, n_motes)
    mote_vy = rng.uniform(-22.0, -5.0, n_motes)
    mote_sz = rng.integers(1, 4, n_motes)
    mote_tone = rng.random(n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_astral_paths_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

    cmd = [
        ffmpeg_exe, "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
        "-i", str(wav_tmp),
        "-c:v", "libx264", "-preset", "fast" if args.preview else "slow",
        "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p",
        "-crf", "23" if args.preview else "22", "-maxrate", "4200k", "-bufsize", "8400k",
        "-c:a", "aac", "-b:a", "128k", "-ar", str(CONFIG["sample_rate"]), "-ac", "2",
        "-movflags", "+faststart", "-shortest",
        str(out_mp4),
    ]

    target_frames: Dict[int, int] = {
        int(round((ms / 1000.0) * fps)): ms for ms in CONFIG["contact_timestamps_ms"]
    }
    captures: List[Tuple[int, np.ndarray]] = []
    aftermath_center_lumas: List[float] = []

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    try:
        for f in range(total_frames):
            t_ms = (f / float(fps)) * 1000.0
            t_s = t_ms / 1000.0

            if t_ms < reveal_ms:
                # ── BEATS 1-4: ASTRAL DESERT -> COORDINATE PILLAR & FILAMENTS -> SHOUGEKI-E -> WHITEOUT ──
                u_build = smoothstep(0.0, 2300.0, t_ms)
                pillar_u = smoothstep(650.0, 2260.0, t_ms)
                climax_u = smoothstep(1550.0, 2300.0, t_ms)
                det_u = smoothstep(2335.0, 2395.0, t_ms)

                # Smooth push-in and pan gently toward the Coordinate pillar axis
                zoom = 1.04 + 0.07 * smoothstep(0.0, 1000.0, t_ms) + 0.17 * (smoothstep(1000.0, 2340.0, t_ms) ** 2.0)
                pan_x = -0.09 * w * smoothstep(200.0, 1800.0, t_ms)
                pan_y = -0.03 * h * smoothstep(300.0, 2100.0, t_ms)
                roll_deg = 1.1 * math.sin(t_s * 1.6) * (1.0 - 0.55 * u_build)

                shake_amp = (0.8 + 7.2 * (smoothstep(1050.0, 2320.0, t_ms) ** 2.1)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 112.0)
                shake_y = shake_amp * math.cos(t_s * 134.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y, pan_x, pan_y)

                # Pillar center starts aligned with plate's natural Coordinate pillar (x=-0.44) and sweeps into center (x=0.0)
                pillar_x = -0.44 * (1.0 - smoothstep(350.0, 1550.0, t_ms))
                pillar_px = (0.5 + 0.5 * pillar_x) * w

                # Vertical convergence warp intensifies as the Coordinate awakens
                warp_u = smoothstep(850.0, 2290.0, t_ms)
                if warp_u > 0.01:
                    frame = apply_vertical_convergence_warp(
                        frame,
                        gx,
                        gy,
                        strength=0.42 * warp_u,
                        lift=0.14 * warp_u,
                        pillar_x=pillar_x,
                    )

                # Subtle cosmic edge vignette to heighten golden pillar contrast
                vig = 1.0 - 0.32 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Towering Coordinate light pillar (crisp and legible against starry sky until det_u whiteout)
                pillar_w = 0.52 + 0.62 * pillar_u + 2.0 * (det_u ** 1.8)
                pillar_int = 0.14 + 0.72 * pillar_u + 0.58 * climax_u + 2.4 * det_u
                add_coordinate_pillar(
                    frame,
                    gx,
                    gy,
                    pillar_x=pillar_x,
                    width_scale=pillar_w,
                    intensity=pillar_int,
                    t_s=t_s,
                    flare_boost=0.65 * climax_u + 1.5 * det_u,
                )

                # Expanding golden horizon shockwave ring during climax
                if climax_u > 0.02:
                    ring_r = 0.08 + 0.78 * (smoothstep(1600.0, 2360.0, t_ms) ** 1.35)
                    ring = np.exp(-(((gr - ring_r) / 0.024) ** 2)) * 1.15 * climax_u
                    frame[:, :, 0] += ring * 1.45
                    frame[:, :, 1] += ring * 1.12
                    frame[:, :, 2] += ring * 0.52

                # Additive FX layer: branching filaments, ascending golden stardust, golden lightning, speed lines
                fx_layer = np.zeros_like(frame)

                # Branching celestial filaments
                branch_u = smoothstep(750.0, 2220.0, t_ms)
                draw_celestial_filaments(fx_layer, w, h, pillar_px, branch_u, t_s, filament_specs)

                # Rising golden stardust pulling inward toward the Coordinate axis
                for i in range(n_sparks):
                    y_pos = ((sp_y0[i] + 0.55 - t_s * sp_vy[i] * (0.28 + 0.85 * pillar_u)) % 1.10) - 0.55
                    pull_factor = 1.0 - clamp01(pillar_u * sp_pull[i] * 0.72)
                    x_pos = pillar_x + (sp_x0[i] - pillar_x) * pull_factor
                    px = int(round((0.5 + 0.5 * x_pos) * w))
                    py = int(round((0.5 + 0.5 * (y_pos / aspect)) * h))
                    py2 = int(round(py + (8 + 20 * pillar_u) * (h / 720.0)))
                    if 0 <= px < w and 0 <= py < h:
                        col = (1.45, 1.18, 0.58)
                        cv2.line(fx_layer, (px, py), (px, min(h - 1, py2)), col, int(sp_sz[i]), cv2.LINE_AA)

                # Golden lightning crackling around the Coordinate pillar on twos (1000ms..2295ms)
                if 1000.0 <= t_ms <= 2295.0:
                    bolt_rng = np.random.default_rng(CONFIG["seed"] + (f // 2) * 37)
                    n_bolts = 3 if t_ms < 1680.0 else 6
                    for _ in range(n_bolts):
                        y0 = bolt_rng.uniform(0.10, 0.78) * h
                        p0 = (pillar_px + bolt_rng.uniform(-18, 18) * (w / 1280.0), y0)
                        side = -1.0 if bolt_rng.random() < 0.5 else 1.0
                        dx_b = side * bolt_rng.uniform(0.14, 0.44) * w
                        dy_b = bolt_rng.uniform(-0.34, 0.14) * h
                        p1 = (p0[0] + dx_b, p0[1] + dy_b)
                        draw_lightning_bolt(
                            fx_layer,
                            p0,
                            p1,
                            (1.55, 1.12, 0.34),
                            bolt_rng,
                            displacement=24.0 * (w / 1280.0),
                            thickness=max(1, int(round(1.6 * w / 1280.0))),
                            depth=4,
                        )

                # Peripheral anime speed lines converging on the Coordinate (1550ms..2295ms)
                sl_u = smoothstep(1550.0, 2280.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 19)
                    for _ in range(int(34 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.30, 0.48) * w
                        r2 = 0.78 * w
                        p1 = (int(pillar_px + math.cos(a_s) * r1), int(h * 0.48 + math.sin(a_s) * r1))
                        p2 = (int(pillar_px + math.cos(a_s) * r2), int(h * 0.48 + math.sin(a_s) * r2))
                        cv2.line(fx_layer, p1, p2, (1.25 * sl_u, 1.05 * sl_u, 0.62 * sl_u), 1, cv2.LINE_AA)

                frame += fx_layer

                # ── 2-FRAME STARK GOLD/WHITE/BLACK SHOUGEKI-E IMPACT (2300ms..2338ms) ──
                if 2300.0 <= t_ms <= 2338.0:
                    # Crisp 50/50 stark black, blazing white, and molten gold anime impact frame
                    rays = np.sin(gtheta * 36.0 + 0.3) * 0.5 + 0.5
                    fine_rays = np.sin(gtheta * 72.0 - 0.7) * 0.5 + 0.5
                    vert_beam = np.abs(gx) < 0.085
                    burst_mask = (rays > 0.52) & (gr > 0.14)
                    inner_star = (gr < 0.24) & (fine_rays > 0.38)
                    ink = (vert_beam | burst_mask | inner_star).astype(np.float32)
                    if t_ms > 2319.0:
                        ink = 1.0 - ink * 0.96
                    gold_band = np.exp(-(((np.abs(gx) - 0.10) / 0.032) ** 2)) + np.exp(-(((gr - 0.32) / 0.025) ** 2))
                    frame = np.stack([ink * 2.2, ink * 2.15, ink * 2.0], axis=2)
                    frame[:, :, 0] += gold_band * 2.2
                    frame[:, :, 1] += gold_band * 1.45
                    frame[:, :, 2] += gold_band * 0.22
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.35), 7.0 * (w / 1280.0))
                else:
                    frame = add_multipass_bloom(frame, threshold=0.66, strength=0.45 + 0.25 * climax_u)
                    # Seamless whiteout peaking at 2380-2400ms
                    white_u = smoothstep(2338.0, 2384.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 6.5 * (white_u ** 1.25)
                    rgb = filmic_tonemap(frame, exposure=1.14)
                    ca_shift = (3.2 * climax_u + 5.0 * det_u) * (w / 1280.0)
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 5: CALM STARRY ASTRAL HORIZON AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.2)
                shk = 4.5 * math.exp(-dt_after * 12.5) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 92.0)
                sy = shk * math.cos(dt_after * 108.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Calm darker center zone (30-42% luminance) so SchoolJudge's ACCEPTED/AC UI pops cleanly!
                center_calm = 0.48 + 0.44 * (np.clip(gr / 0.78, 0.0, 1.0) ** 1.45)
                frame *= center_calm[:, :, None]
                # Subtle cool-indigo + warm-gold astral harmony grade
                frame[:, :, 0] *= 0.96
                frame[:, :, 1] *= 0.94
                frame[:, :, 2] *= 1.04

                # Drifting golden stardust motes around outer periphery
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.22 + 0.78 * clamp01(math.hypot(nx, ny) / 0.85)
                    if mote_tone[i] < 0.72:
                        col = (1.42 * edge_boost, 1.12 * edge_boost, 0.45 * edge_boost)
                    else:
                        col = (1.15 * edge_boost, 1.25 * edge_boost, 1.45 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)

                # Residual whiteout tail (first 160ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.16, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.88) + 4.5 * (tail_white ** 1.55)
                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.30)
                rgb = filmic_tonemap(frame, exposure=1.02)

                if dt_after > 0.6:
                    c_patch = rgb[int(h * 0.30):int(h * 0.70), int(w * 0.28):int(w * 0.72), :].astype(np.float32) / 255.0
                    c_luma = float(np.mean(0.2126 * c_patch[:, :, 0] + 0.7152 * c_patch[:, :, 1] + 0.0722 * c_patch[:, :, 2]))
                    aftermath_center_lumas.append(c_luma)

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
    avg_luma = (sum(aftermath_center_lumas) / len(aftermath_center_lumas)) * 100.0 if aftermath_center_lumas else 0.0
    print(f"Rendered {out_mp4} ({w}x{h} @ {fps}fps, {size_mb:.2f} MB, aftermath center luma={avg_luma:.1f}%) + contact sheet.")


if __name__ == "__main__":
    main()
