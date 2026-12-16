"""
Getsuga: Lunar Eclipse (`ac_anime_bleach_tensa`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_getsuga_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_getsuga_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "getsuga",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,  # Syncs with Celebration3D whiteout veil (2380-2400ms peak -> 2400ms AC reveal)
    "sample_rate": 48000,
    "seed": 202611,
    "plate_opening": "src/assets/anime-scenes/bleach-moon.jpg",
    "plate_aftermath": "src/assets/anime-scenes/eclipse-sever-after.jpg",
    "output_mp4": "public/cutscenes/getsuga.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/getsuga/contact_sheet.png",
    "contact_timestamps_ms": [350, 1250, 1980, 2320, 2405, 3450],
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
    # Procedural midnight crimson fallback
    y = np.linspace(0.0, 1.0, oh, dtype=np.float32)[:, None]
    arr = np.zeros((oh, ow, 3), dtype=np.float32)
    arr[:, :, 0] = 0.05 + 0.08 * (1.0 - y)
    arr[:, :, 1] = 0.02 + 0.02 * y
    arr[:, :, 2] = 0.06 + 0.05 * y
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


def apply_diagonal_slash_shear(
    img: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    slash_pos: float,
    slash_angle_rad: float,
    shear_strength: float,
    water_ripple: float,
    t_s: float,
) -> np.ndarray:
    """Apply anime space-rending diagonal shear along the Getsuga crescent wave + subtle water ripple via cv2.remap."""
    if shear_strength <= 1e-4 and water_ripple <= 1e-4:
        return img
    h, w = img.shape[:2]
    aspect = h / float(w)
    ca = math.cos(slash_angle_rad)
    sa = math.sin(slash_angle_rad)

    # Rotate coordinates into slash frame: u along sweep, v across blade
    u = gx * ca + gy * sa
    v = -gx * sa + gy * ca

    dx = np.zeros_like(gx)
    dy = np.zeros_like(gy)

    if shear_strength > 1e-4:
        du = u - slash_pos
        # Curved crescent front offset
        front = du + 0.34 * (v * v)
        band = np.exp(-((front / 0.14) ** 2))
        # Opposite tangential shear across the slash plane + slight outward shock push
        side_sign = np.tanh(v * 6.5)
        shear_u = shear_strength * band * (0.65 * side_sign + 0.35 * np.tanh(front * 8.0))
        shear_v = shear_strength * band * 0.28 * np.sin(v * 14.0 - t_s * 18.0)
        dx += shear_u * ca - shear_v * sa
        dy += shear_u * sa + shear_v * ca

    if water_ripple > 1e-4:
        # Subtle horizontal ripple on lower midnight mirror reflection (gy > 0.08)
        water_mask = np.clip((gy - 0.08) / (aspect - 0.08), 0.0, 1.0)
        dx += water_ripple * water_mask * np.sin(gy * 48.0 - t_s * 7.5)

    nx = gx - dx
    ny = gy - dy
    map_x = ((nx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ny / aspect + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def composite_getsuga_crescent(
    frame: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    slash_pos: float,
    slash_angle_rad: float,
    scale: float,
    intensity: float,
    t_s: float,
) -> np.ndarray:
    """
    Composite razor-sharp pitch-black core with blazing crimson-red reiatsu rim Getsuga Tenshou crescent wave.
    Modifies `frame` in-place and returns the crescent mask for auxiliary effects.
    """
    if intensity <= 1e-4:
        return np.zeros_like(gx)

    ca = math.cos(slash_angle_rad)
    sa = math.sin(slash_angle_rad)

    # Local coordinates centered at the advancing crescent tip
    u = (gx * ca + gy * sa - slash_pos) / max(0.15, scale)
    v = (-gx * sa + gy * ca) / max(0.15, scale)

    # Organic turbulent flame displacement along the trailing reiatsu wake
    turb = (
        0.022 * np.sin(v * 17.0 + t_s * 24.0)
        + 0.014 * np.cos(v * 29.0 - t_s * 34.0 + u * 8.0)
    )

    # Crescent geometry: difference between leading parabolic arc and trailing arc
    # Leading edge at u = -0.52 * v^2, trailing edge at u = -0.22 - 0.34 * v^2
    lead_curve = -0.46 * (v * v)
    thickness = 0.23 * np.exp(-((v / 0.88) ** 2))
    trail_curve = lead_curve - thickness

    # Smooth signed distances for the crescent blade body
    u_w = u + turb * np.clip(-u * 2.2, 0.0, 1.0)
    in_lead = 1.0 / (1.0 + np.exp((u_w - lead_curve) * 65.0))
    in_trail = 1.0 / (1.0 + np.exp((trail_curve - u_w) * 32.0))
    tip_env = np.exp(-((v / 1.05) ** 6))

    blade_body = in_lead * in_trail * tip_env

    # Pitch-black Bankai Getsuga core (strictly inside the crescent)
    core_in_lead = 1.0 / (1.0 + np.exp((u_w - (lead_curve - 0.015)) * 85.0))
    core_in_trail = 1.0 / (1.0 + np.exp(((trail_curve + 0.025) - u_w) * 45.0))
    black_core = np.clip(core_in_lead * core_in_trail * tip_env * 1.25, 0.0, 1.0)

    # Blazing crimson-red reiatsu rim hugging the leading and trailing crescent edges
    lead_edge = np.exp(-(((u_w - lead_curve) / 0.022) ** 2)) * tip_env
    trail_edge = np.exp(-(((u_w - trail_curve) / 0.042) ** 2)) * tip_env
    # Trailing flame wake behind the crescent (never washes out the pitch-black core)
    wake_dist = np.clip(trail_curve - u_w, 0.0, None)
    wake_flames = (
        np.exp(-(wake_dist / 0.22))
        * (u_w < trail_curve + 0.01).astype(np.float32)
        * tip_env
        * (0.55 + 0.45 * np.sin(v * 22.0 + wake_dist * 18.0 - t_s * 28.0))
    )

    # Razor-sharp hot-white/crimson leading glint right on the outer leading edge
    razor_glint = np.exp(-(((u_w - (lead_curve + 0.008)) / 0.009) ** 2)) * np.exp(-((v / 0.78) ** 4))

    # Wide atmospheric crimson glow halo around the wave (masked out of pitch-black core)
    halo = np.exp(-(((u + 0.12 + 0.42 * v * v) / 0.34) ** 2)) * np.exp(-((v / 1.15) ** 2))

    # 1. Add blazing crimson reiatsu aura, rim, wake, and razor glint first
    outside_core = 1.0 - black_core * 0.92
    crimson_energy = (
        (lead_edge * 1.75 + trail_edge * 1.15 + wake_flames * 0.85 + halo * 0.48)
        * outside_core
        * intensity
    )
    frame[:, :, 0] += crimson_energy * 2.15 + razor_glint * 2.30 * intensity
    frame[:, :, 1] += crimson_energy * 0.09 + razor_glint * 0.55 * intensity
    frame[:, :, 2] += crimson_energy * 0.15 + razor_glint * 0.65 * intensity

    # 2. Carve out the unmistakable pitch-black Bankai Getsuga core on top so it stays deep obsidian black
    darken = 1.0 - black_core * clamp01(intensity) * 0.97
    frame *= darken[:, :, None]

    return black_core


def draw_black_red_lightning(
    layer: np.ndarray,
    dark_layer: np.ndarray,
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    rng: np.random.Generator,
    displacement: float,
    thickness: int,
    depth: int = 4,
) -> None:
    """Recursive midpoint-displacement black-red Bankai lightning (dark obsidian outer + blazing crimson + hot core)."""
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
    # Dark obsidian outline mask
    cv2.polylines(dark_layer, [arr], False, 0.88, thickness=max(4, thickness * 4), lineType=cv2.LINE_AA)
    # Blazing crimson outer stroke
    cv2.polylines(layer, [arr], False, (2.25, 0.12, 0.20), thickness=max(2, thickness * 2), lineType=cv2.LINE_AA)
    # Hot pale-crimson core stroke
    cv2.polylines(layer, [arr], False, (2.45, 1.35, 1.45), thickness=max(1, thickness), lineType=cv2.LINE_AA)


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


def synthesize_getsuga_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer 48kHz stereo SFX for Getsuga: Lunar Eclipse:
    1. Eerie spiritual pressure sub-hum (0.00s -> 2.30s)
    2. Metallic blade draw (0.72s) & sweeping reiatsu crescent roar (1.15s -> 2.30s)
    3. 60ms vacuum drop (2.300s -> 2.360s) -> crimson impact boom (2.360s)
    4. Crisp AC chord (2.440s) + 250ms tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 77)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    vacuum_start_s = 2.300
    impact_s = 2.360
    chord_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < impact_s, 0.04, 0.0)).astype(np.float32)

    # Layer 1: Eerie spiritual pressure sub-hum (dissonant dark sub + eerie hollow resonance)
    u_pre = np.clip(t / vacuum_start_s, 0.0, 1.0)
    hum_env = np.clip(t / 0.35, 0.0, 1.0) * (0.48 + 0.52 * (u_pre ** 1.5))
    sub_l = (
        0.22 * np.sin(2.0 * np.pi * (44.0 + 14.0 * u_pre) * t)
        + 0.09 * np.sin(2.0 * np.pi * (91.5 + 22.0 * u_pre) * t + 0.4)
    ) * hum_env * vacuum_gate
    sub_r = (
        0.22 * np.sin(2.0 * np.pi * (45.8 + 14.0 * u_pre) * t)
        + 0.09 * np.sin(2.0 * np.pi * (93.2 + 22.0 * u_pre) * t + 1.1)
    ) * hum_env * vacuum_gate

    sos_pressure = signal.butter(3, [90, 420], btype="bandpass", fs=sr, output="sos")
    pressure_wind = signal.sosfilt(sos_pressure, noise).astype(np.float32) * 0.14 * hum_env * vacuum_gate
    left += sub_l + pressure_wind * 0.95
    right += sub_r + pressure_wind * 1.05

    # Layer 2A: Metallic katana blade draw (0.72s -> 1.35s)
    dt_draw = np.clip(t - 0.72, 0.0, None)
    draw_on = (t >= 0.72).astype(np.float32) * vacuum_gate
    draw_env = np.clip(dt_draw / 0.04, 0.0, 1.0) * np.exp(-dt_draw * 4.2) * draw_on
    f_sweep = 1.0 + 0.35 * np.clip(dt_draw / 0.45, 0.0, 1.0)
    ring_phase1 = 2.0 * np.pi * np.cumsum(2180.0 * f_sweep) / sr
    ring_phase2 = 2.0 * np.pi * np.cumsum(3640.0 * f_sweep) / sr
    ring_phase3 = 2.0 * np.pi * np.cumsum(5890.0 * f_sweep) / sr
    blade_metal = (
        0.10 * np.sin(ring_phase1)
        + 0.07 * np.sin(ring_phase2)
        + 0.04 * np.sin(ring_phase3)
    ) * draw_env
    sos_scrape = signal.butter(3, [3200, 9600], btype="bandpass", fs=sr, output="sos")
    blade_scrape = signal.sosfilt(sos_scrape, noise).astype(np.float32) * 0.14 * draw_env
    left += (blade_metal + blade_scrape) * 1.15
    right += (blade_metal + blade_scrape) * 0.85

    # Layer 2B: Sweeping Getsuga reiatsu crescent roar (1.12s -> 2.30s, stereo left -> right)
    dt_roar = np.clip(t - 1.12, 0.0, None)
    roar_u = np.clip((t - 1.12) / (vacuum_start_s - 1.12), 0.0, 1.0)
    roar_on = (t >= 1.12).astype(np.float32) * vacuum_gate
    roar_env = np.clip(dt_roar / 0.14, 0.0, 1.0) * (0.45 + 0.85 * (roar_u ** 1.4)) * roar_on

    sos_roar = signal.butter(3, [260, 3800], btype="bandpass", fs=sr, output="sos")
    roar_noise = signal.sosfilt(sos_roar, noise).astype(np.float32)
    # Dark plasma growl tone sweeping upward with the crescent
    growl_f = 115.0 + 340.0 * (roar_u ** 2.1)
    growl_ph = 2.0 * np.pi * np.cumsum(growl_f) / sr
    roar_sig = (0.28 * roar_noise + 0.18 * np.tanh(1.6 * np.sin(growl_ph))) * roar_env

    # Stereo sweep from left (-0.55) to right (+0.55) as slash crosses screen
    pan_r = 0.25 + 0.60 * roar_u
    pan_l = 1.0 - pan_r
    left += roar_sig * pan_l * 1.35
    right += roar_sig * pan_r * 1.35

    # High-voltage black-red lightning snaps (1.35s -> 2.28s)
    sos_zap = signal.butter(3, [2800, 10500], btype="bandpass", fs=sr, output="sos")
    zap_band = signal.sosfilt(sos_zap, noise).astype(np.float32)
    zap_env = np.zeros(n, dtype=np.float32)
    for pulse_s in np.linspace(1.36, 2.26, 12):
        zap_env += np.exp(-np.abs(t - pulse_s) * 125.0) * rng.uniform(0.5, 1.0)
    zap_sig = zap_band * np.clip(zap_env, 0.0, 1.2) * 0.15 * vacuum_gate
    left += zap_sig * 0.92
    right += zap_sig * 1.08

    # Layer 3: Crimson impact boom at 2.360s (after 60ms vacuum drop 2.300..2.360s)
    dt_b = np.clip(t - impact_s, 0.0, None)
    b_on = (t >= impact_s).astype(np.float32)
    b_freq = 34.0 + 148.0 * np.exp(-dt_b * 11.5)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.90 * np.tanh(2.0 * np.sin(b_phase)) * np.exp(-dt_b * 2.7) * b_on

    sos_slash_tear = signal.butter(3, [520, 7400], btype="bandpass", fs=sr, output="sos")
    slash_tear = signal.sosfilt(sos_slash_tear, noise).astype(np.float32) * 0.36 * np.exp(-dt_b * 5.6) * b_on
    # Crisp metallic sever ping at impact
    sever_ping = (
        0.14 * np.sin(2.0 * np.pi * 1975.53 * dt_b)
        + 0.08 * np.sin(2.0 * np.pi * 3951.07 * dt_b)
    ) * np.exp(-dt_b * 9.0) * b_on

    left += sub_boom + slash_tear * 0.96 + sever_ping * 1.05
    right += sub_boom + slash_tear * 1.04 + sever_ping * 0.95

    # Layer 4: Crisp AC Chord blooming at 2.440s (luminous E-major9 crystalline chime)
    dt_c = np.clip(t - chord_s, 0.0, None)
    c_on = (t >= chord_s).astype(np.float32)
    attack = np.clip(dt_c / 0.028, 0.0, 1.0)
    chord_l = (
        0.13 * np.sin(2.0 * np.pi * 659.25 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 987.77 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 1244.51 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1479.98 * dt_c)
    ) * attack * np.exp(-dt_c * 1.85) * c_on
    chord_r = (
        0.13 * np.sin(2.0 * np.pi * 660.60 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 989.30 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 1246.20 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1482.10 * dt_c)
    ) * attack * np.exp(-dt_c * 1.85) * c_on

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
    sheet = Image.new("RGB", (cols * tw, rows * th), (8, 8, 12))
    draw = ImageDraw.Draw(sheet)
    labels = [
        "Lunar Eclipse",
        "Blade Draw",
        "Getsuga Sweep",
        "Shougeki-e",
        "Whiteout/Reveal",
        "Aftermath (AC)",
    ]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 225, r * th + 30], fill=(10, 8, 14))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(250, 238, 240))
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

    # Diagonal slash angle (-28 deg: sweeps from bottom-left toward top-right)
    slash_angle_rad = math.radians(-28.0)
    ca_s = math.cos(slash_angle_rad)
    sa_s = math.sin(slash_angle_rad)

    rng = np.random.default_rng(CONFIG["seed"])
    # Rising spiritual pressure sparks (Beat 1-3)
    n_sparks = 140
    sp_x0 = rng.uniform(0.0, w, n_sparks)
    sp_y0 = rng.uniform(0.0, h, n_sparks)
    sp_vy = rng.uniform(-75.0, -25.0, n_sparks)
    sp_vx = rng.uniform(-18.0, 42.0, n_sparks)
    sp_sz = rng.integers(1, 3, n_sparks)
    sp_crimson = rng.random(n_sparks) < 0.78

    # Calm aftermath embers (Beat 5)
    n_motes = 85
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-10.0, 12.0, n_motes)
    mote_vy = rng.uniform(-22.0, -6.0, n_motes)
    mote_sz = rng.integers(1, 4, n_motes)
    mote_hue = rng.random(n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_getsuga_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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
                # ── BEATS 1–4: LUNAR ECLIPSE -> BLADE DRAW -> GETSUGA CRESCENT -> SHOUGEKI-E -> WHITEOUT ──
                u_build = clamp01(t_ms / 2300.0)
                sweep_u = smoothstep(1120.0, 2305.0, t_ms)
                det_u = smoothstep(2340.0, 2398.0, t_ms)

                zoom = 1.00 + 0.06 * smoothstep(0.0, 1120.0, t_ms) + 0.18 * (sweep_u ** 1.9)
                roll_deg = -1.4 * smoothstep(0.0, 1150.0, t_ms) + 3.2 * (sweep_u ** 1.5)

                shake_amp = (0.8 + 8.5 * (smoothstep(1050.0, 2305.0, t_ms) ** 1.8)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 124.0)
                shake_y = shake_amp * math.cos(t_s * 149.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Getsuga wave sweep progress along slash axis
                slash_pos = -0.95 + 1.55 * (sweep_u ** 1.35)
                shear_amt = 0.24 * smoothstep(1150.0, 1950.0, t_ms) * (1.0 + 0.45 * sweep_u)
                ripple_amt = 0.008 + 0.014 * u_build

                frame = apply_diagonal_slash_shear(
                    frame, gx, gy, slash_pos, slash_angle_rad, shear_amt, ripple_amt, t_s
                )

                # Darken outer vignette to heighten crimson-black contrast
                vig = 1.0 - 0.34 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Pulsing crimson lunar eclipse aura around upper-center moon (0, -0.26)
                moon_r = np.sqrt(gx * gx + (gy + 0.26) ** 2)
                moon_pulse = 0.55 + 0.45 * math.sin(t_s * 5.2)
                eclipse_glow = np.exp(-(((moon_r - 0.15) / 0.07) ** 2)) * (0.35 + 0.45 * u_build) * (0.75 + 0.25 * moon_pulse)
                frame[:, :, 0] += eclipse_glow * 1.35
                frame[:, :, 1] += eclipse_glow * 0.08
                frame[:, :, 2] += eclipse_glow * 0.16

                # Blade draw crimson flash line (720ms..1350ms)
                draw_u = smoothstep(720.0, 960.0, t_ms) * (1.0 - smoothstep(1080.0, 1380.0, t_ms))
                if draw_u > 0.01:
                    u_loc = gx * ca_s + gy * sa_s
                    v_loc = -gx * sa_s + gy * ca_s
                    line_glow = np.exp(-((v_loc / (0.014 + 0.018 * draw_u)) ** 2)) * np.exp(-(((u_loc + 0.35) / 0.85) ** 2))
                    frame[:, :, 0] += line_glow * 2.1 * draw_u
                    frame[:, :, 1] += line_glow * 0.28 * draw_u
                    frame[:, :, 2] += line_glow * 0.36 * draw_u

                # Main Getsuga Tenshou Crescent Wave (1080ms..2398ms)
                crescent_intro = smoothstep(1080.0, 1320.0, t_ms)
                crescent_scale = 0.52 + 0.68 * (sweep_u ** 1.15) + 0.55 * (det_u ** 1.8)
                crescent_intensity = crescent_intro * (1.05 + 0.95 * sweep_u + 1.8 * det_u)
                getsuga_core_mask = None
                if crescent_intensity > 0.01:
                    getsuga_core_mask = composite_getsuga_crescent(
                        frame,
                        gx,
                        gy,
                        slash_pos=slash_pos,
                        slash_angle_rad=slash_angle_rad,
                        scale=crescent_scale,
                        intensity=crescent_intensity,
                        t_s=t_s,
                    )

                # Additive FX layer + obsidian dark lightning outline layer
                fx_layer = np.zeros_like(frame)
                dark_layer = np.zeros((h, w), dtype=np.float32)

                # Rising crimson spiritual pressure sparks
                for i in range(n_sparks):
                    sx = (sp_x0[i] + sp_vx[i] * t_s * (1.0 + 3.2 * sweep_u)) % w
                    sy = (sp_y0[i] + sp_vy[i] * t_s * (1.0 + 2.4 * sweep_u)) % h
                    sx2 = sx - sp_vx[i] * (0.025 + 0.055 * sweep_u)
                    sy2 = sy - sp_vy[i] * (0.025 + 0.055 * sweep_u)
                    col = (1.85, 0.14, 0.22) if sp_crimson[i] else (1.55, 1.35, 1.45)
                    cv2.line(fx_layer, (int(sx), int(sy)), (int(sx2), int(sy2)), col, int(sp_sz[i]), cv2.LINE_AA)

                # Black-red Bankai lightning on twos (950ms..2305ms)
                if 950.0 <= t_ms <= 2305.0:
                    step_seed = CONFIG["seed"] + (f // 2) * 43
                    bolt_rng = np.random.default_rng(step_seed)
                    n_bolts = 3 if t_ms < 1550.0 else 6
                    # Anchor bolts along the advancing crescent center
                    c_gx = slash_pos * ca_s
                    c_gy = slash_pos * sa_s
                    anchor_x = (0.5 + 0.5 * c_gx) * w
                    anchor_y = (0.5 + 0.5 * (c_gy / aspect)) * h
                    for _ in range(n_bolts):
                        ang_b = slash_angle_rad + bolt_rng.uniform(-1.45, 1.45)
                        r_end = bolt_rng.uniform(0.18, 0.52) * w
                        p0 = (
                            anchor_x + bolt_rng.uniform(-0.08, 0.08) * w,
                            anchor_y + bolt_rng.uniform(-0.14, 0.14) * h,
                        )
                        p1 = (p0[0] + math.cos(ang_b) * r_end, p0[1] + math.sin(ang_b) * r_end)
                        draw_black_red_lightning(
                            fx_layer,
                            dark_layer,
                            p0,
                            p1,
                            bolt_rng,
                            displacement=26.0 * (w / 1280.0),
                            thickness=max(1, int(round(1.6 * w / 1280.0))),
                            depth=4,
                        )

                # Diagonal crimson anime speed lines (1420ms..2305ms)
                sl_u = smoothstep(1420.0, 2280.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 23)
                    for _ in range(int(42 * sl_u)):
                        # Lines parallel to slash direction, concentrated near top/bottom edges
                        edge_band = sl_rng.choice([-1.0, 1.0]) * sl_rng.uniform(0.24, 0.56) * h
                        cx_l = sl_rng.uniform(-0.2, 1.2) * w
                        cy_l = h * 0.5 + edge_band
                        ln = sl_rng.uniform(0.18, 0.45) * w
                        p1 = (int(cx_l - ca_s * ln), int(cy_l - sa_s * ln))
                        p2 = (int(cx_l + ca_s * ln), int(cy_l + sa_s * ln))
                        cv2.line(
                            fx_layer,
                            p1,
                            p2,
                            (1.65 * sl_u, 0.16 * sl_u, 0.24 * sl_u),
                            1,
                            cv2.LINE_AA,
                        )

                # Composite obsidian lightning outline then additive crimson/white FX
                if np.any(dark_layer > 0.01):
                    frame *= (1.0 - np.clip(dark_layer, 0.0, 0.90))[:, :, None]
                frame += fx_layer

                # ── 2-FRAME STARK RED/BLACK/WHITE SHOUGEKI-E CRESCENT IMPACT (2305ms..2342ms) ──
                if 2305.0 <= t_ms <= 2342.0:
                    u_imp = (gx * ca_s + gy * sa_s - 0.18) / 0.92
                    v_imp = (-gx * sa_s + gy * ca_s) / 0.92
                    lead_c = -0.42 * (v_imp * v_imp)
                    trail_c = lead_c - 0.28 * np.exp(-((v_imp / 0.95) ** 2))
                    crescent_imp = ((u_imp < lead_c) & (u_imp > trail_c) & (np.abs(v_imp) < 1.05)).astype(np.float32)
                    rim_imp = np.exp(-(((u_imp - lead_c) / 0.025) ** 2)) * (np.abs(v_imp) < 1.10)
                    rays = (np.sin(np.arctan2(gy, gx) * 32.0 + 0.5) > 0.42).astype(np.float32)
                    slash_crack = (np.abs(v_imp) < 0.045).astype(np.float32)

                    if t_ms <= 2323.0:
                        # Frame 1: Stark obsidian black with blazing white crescent & crimson shock rays
                        bg_r = rays * 1.45 * np.clip(gr / 0.45, 0.0, 1.0)
                        frame = np.stack(
                            [
                                np.clip(bg_r + crescent_imp * 2.4 + rim_imp * 2.5, 0.0, 3.0),
                                np.clip(crescent_imp * 2.3 + rim_imp * 0.25, 0.0, 3.0),
                                np.clip(crescent_imp * 2.4 + rim_imp * 0.30, 0.0, 3.0),
                            ],
                            axis=2,
                        )
                    else:
                        # Frame 2: Inverted stark white with pitch-black crescent cutout & blood-crimson slash
                        inv = 1.0 - crescent_imp * 0.96
                        frame = np.stack(
                            [
                                inv * 2.15 + slash_crack * 2.4 + rim_imp * 2.2,
                                inv * 2.05 * (1.0 - slash_crack * 0.85),
                                inv * 2.10 * (1.0 - slash_crack * 0.85),
                            ],
                            axis=2,
                        )
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.35), 8.0 * (w / 1280.0))
                else:
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.58 + 0.35 * sweep_u)
                    # Keep pitch-black Bankai Getsuga core crisp even under crimson bloom (until whiteout)
                    if getsuga_core_mask is not None and t_ms < 2335.0:
                        frame *= (1.0 - getsuga_core_mask * 0.90)[:, :, None]
                    # Seamless whiteout ramp peaking at 2380-2400ms
                    white_u = smoothstep(2335.0, 2392.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 6.5 * (white_u ** 1.25)
                    rgb = filmic_tonemap(frame, exposure=1.18)
                    ca_shift = (3.8 * sweep_u + 5.5 * det_u) * (w / 1280.0)
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 5: CALM MOONLIT OBSIDIAN-CRIMSON AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.2)
                shk = 5.2 * math.exp(-dt_after * 12.5) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 98.0)
                sy = shk * math.cos(dt_after * 114.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Grade eclipse-sever-after toward moonlit obsidian-crimson palette
                r_ch = frame[:, :, 0]
                g_ch = frame[:, :, 1]
                b_ch = frame[:, :, 2]
                frame = np.stack(
                    [
                        r_ch * 0.92 + 0.06 * b_ch,
                        g_ch * 0.56,
                        b_ch * 0.84 + 0.05 * r_ch,
                    ],
                    axis=2,
                )

                # Calm darker center zone (30-42% luminance) so SchoolJudge's ACCEPTED/AC UI pops cleanly
                center_calm = 0.42 + 0.58 * (np.clip(gr / 0.82, 0.0, 1.0) ** 1.45)
                frame *= center_calm[:, :, None]

                # Gentle drifting crimson & moonlight-silver embers around outer frame
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.28 + 0.72 * clamp01(math.hypot(nx, ny) / 0.85)
                    if mote_hue[i] < 0.65:
                        col = (1.45 * edge_boost, 0.16 * edge_boost, 0.24 * edge_boost)
                    else:
                        col = (1.15 * edge_boost, 1.12 * edge_boost, 1.32 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)

                # Residual whiteout tail (first 160ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.16, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.86) + 4.4 * (tail_white ** 1.55)
                frame = add_multipass_bloom(frame, threshold=0.70, strength=0.34)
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
