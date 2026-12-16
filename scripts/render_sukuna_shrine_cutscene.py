"""
Malevolent Shrine: Dismantle (`ac_anime_sukuna_shrine`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_sukuna_shrine_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_sukuna_shrine_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
"""

from __future__ import annotations

import argparse
import math
import os
import shutil
import subprocess
import sys
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import signal

CONFIG = {
    "slug": "sukuna_shrine",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,  # Syncs with Celebration3D whiteout veil (2380-2400ms peak -> 2400ms AC reveal)
    "sample_rate": 48000,
    "seed": 202609,
    "plate_opening": "scripts/cutscene_assets/sukuna_shrine/bg_opening.jpg",
    "plate_aftermath": "scripts/cutscene_assets/sukuna_shrine/bg_aftermath.jpg",
    "output_mp4": "public/cutscenes/sukuna_shrine.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/sukuna_shrine/contact_sheet.png",
    "contact_timestamps_ms": [350, 1450, 2050, 2345, 2392, 3450],
}


@dataclass(frozen=True)
class SlashEvent:
    t_start_ms: float
    duration_ms: float
    x0: float  # normalized [-1, 1]
    y0: float  # normalized [-aspect, aspect]
    angle_rad: float
    length: float  # normalized
    shear_px: float  # shear offset at 1280w
    width_scale: float
    is_cleave: bool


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
        return np.power(arr, 1.30)
    # Procedural dark crimson fallback if plate missing
    y = np.linspace(0.0, 1.0, oh, dtype=np.float32)[:, None]
    arr = np.zeros((oh, ow, 3), dtype=np.float32)
    arr[:, :, 0] = 0.04 + 0.16 * y
    arr[:, :, 1] = 0.01 + 0.02 * y
    arr[:, :, 2] = 0.02 + 0.03 * y
    return arr


def make_tileable_mist(w: int, h: int, seed: int) -> np.ndarray:
    """Create a horizontally tileable low-frequency FBM mist strip for smooth scrolling fog."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 0.55
    tot = 0.0
    for oct_i in range(4):
        gh = max(4, 6 * (2 ** oct_i))
        gw = max(6, 10 * (2 ** oct_i))
        grid = rng.uniform(0.0, 1.0, (gh, gw)).astype(np.float32)
        # Wrap horizontally for seamless rolling
        grid_wrap = np.concatenate([grid, grid[:, :2]], axis=1)
        up = cv2.resize(grid_wrap, (w + 4, h), interpolation=cv2.INTER_CUBIC)[:, :w]
        acc += up * amp
        tot += amp
        amp *= 0.5
    acc = np.clip((acc / max(1e-6, tot) - 0.36) * 2.2, 0.0, 1.0)
    return acc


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


def build_slash_schedule(seed: int) -> List[SlashEvent]:
    """Build deterministic escalating Dismantle / Cleave slash lattice schedule (1.08s -> 2.32s)."""
    rng = np.random.default_rng(seed + 71)
    events: List[SlashEvent] = []

    # Wave 1 (1080ms - 1520ms): 5 dramatic sweeping Dismantle diagonal cuts
    wave1_specs = [
        (1080.0, -0.10, -0.05, -0.42, 1.95, 16.0, 1.15),
        (1200.0,  0.14,  0.08,  0.48, 1.90, 18.0, 1.20),
        (1310.0, -0.05,  0.12, -0.18, 2.05, 15.0, 1.10),
        (1415.0,  0.06, -0.14,  0.82, 1.85, 20.0, 1.25),
        (1510.0,  0.00,  0.00, -0.78, 2.10, 22.0, 1.30),
    ]
    for t0, x0, y0, ang, ln, sh, ws in wave1_specs:
        events.append(SlashEvent(t0, 360.0, x0, y0, ang, ln, sh, ws, False))

    # Wave 2 (1580ms - 2160ms): 17 rapidly accelerating crisscross Cleave spatial lattice slashes
    wave2_times = np.geomspace(1.0, 4.2, 17)
    wave2_times = 1580.0 + (wave2_times - 1.0) / (4.2 - 1.0) * (2165.0 - 1580.0)
    # Invert spacing so it accelerates toward 2165ms
    wave2_times = 2165.0 - (wave2_times[::-1] - 1580.0)
    for idx, t0 in enumerate(wave2_times):
        # Alternate criss-cross angles so a true spatial lattice builds
        base_angles = [-0.55, 0.55, -1.18, 1.18, 0.08, -0.14, 1.48]
        ang = base_angles[idx % len(base_angles)] + float(rng.uniform(-0.14, 0.14))
        x0 = float(rng.uniform(-0.52, 0.52))
        y0 = float(rng.uniform(-0.30, 0.30))
        ln = float(rng.uniform(1.65, 2.30))
        sh = float(rng.uniform(14.0, 26.0)) * (1.0 + 0.35 * (idx / 17.0))
        ws = float(rng.uniform(0.95, 1.45))
        events.append(SlashEvent(float(t0), 320.0, x0, y0, ang, ln, sh, ws, idx >= 8))

    # Wave 3 (2185ms - 2245ms): Supreme Center X-Cross Cleave Lock-On
    events.append(SlashEvent(2185.0, 220.0, 0.0, 0.0, -0.54, 2.50, 34.0, 1.85, True))
    events.append(SlashEvent(2225.0, 200.0, 0.0, 0.0,  0.54, 2.50, 34.0, 1.85, True))
    events.append(SlashEvent(2258.0, 180.0, 0.0, 0.0,  0.00, 2.50, 28.0, 1.60, True))
    return events


def draw_tapered_slash(
    add_layer: np.ndarray,
    frame_base: np.ndarray,
    ev: SlashEvent,
    env: float,
    prog: float,
    w: int,
    h: int,
    aspect: float,
) -> None:
    """Draw a razor-sharp anime Dismantle/Cleave slash arc with crimson bloom, ink edge, and white-hot core."""
    tx = math.cos(ev.angle_rad)
    ty = math.sin(ev.angle_rad)
    nx = -ty
    ny = tx

    # Animate slash tip whipping rapidly across the screen over first 55ms
    sweep = clamp01(prog / 0.16)
    half_len = ev.length * 0.5
    s_start = -half_len
    s_end = -half_len + ev.length * (0.25 + 0.75 * sweep)

    def to_px(ux: float, uy: float) -> Tuple[int, int]:
        px = int(round((ux + 1.0) * 0.5 * (w - 1)))
        py = int(round((uy / aspect + 1.0) * 0.5 * (h - 1)))
        return (px, py)

    p0 = to_px(ev.x0 + tx * s_start, ev.y0 + ty * s_start)
    p1 = to_px(ev.x0 + tx * s_end, ev.y0 + ty * s_end)
    pm = to_px(ev.x0 + tx * (0.5 * (s_start + s_end)), ev.y0 + ty * (0.5 * (s_start + s_end)))

    scale = w / 1280.0
    thick_outer = max(2, int(round((7.5 * ev.width_scale * env) * scale)))
    thick_core = max(1, int(round((2.6 * ev.width_scale * env) * scale)))

    # 1. Subtle dark ink seam on base frame for crisp manga/anime contrast
    if env > 0.25:
        cv2.line(frame_base, p0, p1, (0.01, 0.0, 0.01), thickness=max(2, thick_outer + 2), lineType=cv2.LINE_AA)

    # 2. Blazing crimson outer slash aura on additive layer
    crim_col = (1.85 * env, 0.09 * env, 0.18 * env) if ev.is_cleave else (1.45 * env, 0.12 * env, 0.22 * env)
    cv2.line(add_layer, p0, p1, crim_col, thickness=thick_outer, lineType=cv2.LINE_AA)

    # 3. Tapered diamond blade polygon for razor-sharp white-hot core
    mid_w = (3.4 * ev.width_scale * env) * scale / (w * 0.5)
    c_p0 = to_px(ev.x0 + tx * s_start, ev.y0 + ty * s_start)
    c_p1 = to_px(ev.x0 + tx * s_end, ev.y0 + ty * s_end)
    c_top = to_px(ev.x0 + tx * 0.5 * (s_start + s_end) + nx * mid_w, ev.y0 + ty * 0.5 * (s_start + s_end) + ny * mid_w)
    c_bot = to_px(ev.x0 + tx * 0.5 * (s_start + s_end) - nx * mid_w, ev.y0 + ty * 0.5 * (s_start + s_end) - ny * mid_w)
    poly = np.array([c_p0, c_top, c_p1, c_bot], dtype=np.int32)
    core_col = (2.6 * env, 2.25 * env, 2.30 * env)
    cv2.fillConvexPoly(add_layer, poly, core_col, lineType=cv2.LINE_AA)
    cv2.line(add_layer, p0, p1, core_col, thickness=thick_core, lineType=cv2.LINE_AA)

    # 4. Impact glint cross-star at midpoint during initial strike (first 85ms)
    if prog < 0.24:
        glint = (1.0 - prog / 0.24) * env
        glen = int(round(36.0 * ev.width_scale * glint * scale))
        if glen > 2:
            cv2.line(add_layer, (pm[0] - glen, pm[1]), (pm[0] + glen, pm[1]), (2.5 * glint, 1.4 * glint, 1.5 * glint), max(1, int(2 * scale)), cv2.LINE_AA)
            cv2.line(add_layer, (pm[0], pm[1] - glen // 2), (pm[0], pm[1] + glen // 2), (2.5 * glint, 1.4 * glint, 1.5 * glint), max(1, int(2 * scale)), cv2.LINE_AA)


def draw_black_flash_bolt(
    add_layer: np.ndarray,
    frame_base: np.ndarray,
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    rng: np.random.Generator,
    displacement: float,
    thickness: int,
    intensity: float = 1.0,
    depth: int = 4,
) -> None:
    """Draw authentic Black Flash (Hac Thiem) jagged lightning: blazing crimson aura + pitch-black ink core."""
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
        disp *= 0.58

    arr = np.array([(int(round(x)), int(round(y))) for x, y in pts], dtype=np.int32)
    # 1. Blazing crimson outer electric halo on additive layer
    cv2.polylines(
        add_layer,
        [arr],
        False,
        (2.1 * intensity, 0.06 * intensity, 0.14 * intensity),
        thickness=max(4, thickness * 4),
        lineType=cv2.LINE_AA,
    )
    # 2. Inner bright scarlet edge
    cv2.polylines(
        add_layer,
        [arr],
        False,
        (2.8 * intensity, 0.35 * intensity, 0.42 * intensity),
        thickness=max(2, thickness * 2),
        lineType=cv2.LINE_AA,
    )
    # 3. Pitch-black ink lightning core carved directly into base frame (signature Black Flash look)
    cv2.polylines(
        frame_base,
        [arr],
        False,
        (0.0, 0.0, 0.0),
        thickness=max(2, int(round(thickness * 1.6))),
        lineType=cv2.LINE_AA,
    )
    # Also punch a slightly thinner dark channel into add_layer so the black core stays starkly visible
    cv2.polylines(
        add_layer,
        [arr],
        False,
        (0.02, 0.0, 0.01),
        thickness=max(1, thickness),
        lineType=cv2.LINE_AA,
    )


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


def synthesize_sukuna_shrine_audio(
    wav_path: Path,
    duration_ms: int,
    reveal_at_ms: int,
    slashes: List[SlashEvent],
    sr: int = 48000,
) -> None:
    """
    4-layer 48kHz stereo SFX for Malevolent Shrine: Dismantle:
      1. Ominous low brass / sub-drone (0.00s -> 2.30s)
      2. Rapid razor-slash & Black Flash crackle transients (1.05s -> 2.29s)
      3. 60ms pre-impact vacuum drop (2.30s -> 2.36s)
      4. Thunderous cleave detonation at 2360ms + sharp crystalline AC chord at 2440ms + 250ms tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 313)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    reveal_s = reveal_at_ms / 1000.0       # 2.40s
    detonate_s = reveal_s - 0.04           # 2.36s
    vacuum_start_s = detonate_s - 0.06     # 2.30s (60ms pre-impact vacuum drop)

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    u_build = np.clip(t / max(0.1, vacuum_start_s), 0.0, 1.0)
    build_env = np.clip(t / 0.35, 0.0, 1.0) * (0.48 + 0.52 * (u_build ** 1.6))
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)

    # Layer 1: Ominous dark low brass + sub-drone (C2 + minor-2nd tension C#2 + G2)
    f_sub = 41.2 + 20.0 * (u_build ** 1.9)
    ph_sub = 2.0 * np.pi * np.cumsum(f_sub) / sr
    sub_drone = 0.24 * np.tanh(1.5 * np.sin(ph_sub)) * build_env * vacuum_gate

    # Rich low-brass sawtooth-like stack filtered darkly
    brass_raw = (
        0.16 * np.sin(2.0 * np.pi * 65.41 * t)
        + 0.11 * np.sin(2.0 * np.pi * 130.81 * t + 0.4)
        + 0.08 * np.sin(2.0 * np.pi * 69.30 * t + 1.1)  # eerie minor-2nd dissonance
        + 0.07 * np.sin(2.0 * np.pi * 196.00 * t + 0.7)
        + 0.05 * np.sin(2.0 * np.pi * 261.63 * t)
    )
    brass_sat = np.tanh(brass_raw * (1.2 + 1.6 * u_build)).astype(np.float32)
    sos_brass = signal.butter(3, 520, btype="lowpass", fs=sr, output="sos")
    brass_l = signal.sosfilt(sos_brass, brass_sat).astype(np.float32) * 0.28 * build_env * vacuum_gate
    brass_r = signal.sosfilt(sos_brass, np.roll(brass_sat, int(sr * 0.008))).astype(np.float32) * 0.28 * build_env * vacuum_gate
    left += sub_drone + brass_l
    right += sub_drone + brass_r

    # Layer 2: Rapid stereo-panned razor-slash & Black Flash crackle transients
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    sos_blade = signal.butter(3, [1800, 9800], btype="bandpass", fs=sr, output="sos")
    blade_noise = signal.sosfilt(sos_blade, noise).astype(np.float32)

    sos_bf = signal.butter(3, [2600, 12500], btype="bandpass", fs=sr, output="sos")
    bf_noise = signal.sosfilt(sos_bf, rng.normal(0.0, 1.0, n).astype(np.float32)).astype(np.float32)

    for idx, ev in enumerate(slashes):
        ts = ev.t_start_ms / 1000.0
        if ts >= vacuum_start_s:
            continue
        i0 = max(0, int(ts * sr))
        dur_s = 0.095 if not ev.is_cleave else 0.075
        i1 = min(n, i0 + int(dur_s * sr))
        if i1 <= i0:
            continue
        lt = np.arange(i1 - i0, dtype=np.float32) / float(sr)
        # Sharp metallic swipe + resonant ringdown
        env_s = np.clip(lt / 0.004, 0.0, 1.0) * np.exp(-lt * (34.0 if ev.is_cleave else 24.0))
        f_ring = (2400.0 + (idx % 5) * 420.0) * np.exp(-lt * 14.0) + 950.0
        ph_ring = 2.0 * np.pi * np.cumsum(f_ring) / sr
        metallic = (0.14 * np.sin(ph_ring) + 0.08 * np.sin(1.52 * ph_ring)) * env_s
        whoosh = blade_noise[i0:i1] * env_s * (0.28 if ev.is_cleave else 0.22)
        sig_s = (metallic + whoosh) * (0.75 + 0.35 * (ev.width_scale / 1.5))
        pan = clamp01(0.5 + ev.x0 * 0.75)
        left[i0:i1] += sig_s * (1.0 - 0.55 * pan) * vacuum_gate[i0:i1]
        right[i0:i1] += sig_s * (0.45 + 0.55 * pan) * vacuum_gate[i0:i1]

    # Black Flash jagged electric crackle snaps (1.20s -> 2.29s)
    bf_env = np.zeros(n, dtype=np.float32)
    for pulse_s in np.linspace(1.22, 2.27, 16):
        dt_p = np.abs(t - pulse_s)
        bf_env += np.exp(-dt_p * 145.0) * rng.uniform(0.5, 1.05)
    bf_sig = bf_noise * np.clip(bf_env, 0.0, 1.3) * 0.16 * vacuum_gate
    left += bf_sig * 0.92
    right += bf_sig * 1.08

    # Layer 3: Thunderous Cleave Detonation at 2360ms
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 32.0 + 155.0 * np.exp(-dt_b * 11.5)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.92 * np.tanh(2.1 * np.sin(b_phase)) * np.exp(-dt_b * 2.65) * b_on

    sos_cleave = signal.butter(3, [320, 7200], btype="bandpass", fs=sr, output="sos")
    cleave_rip = signal.sosfilt(sos_cleave, noise).astype(np.float32) * 0.38 * np.exp(-dt_b * 5.0) * b_on
    # Sharp metallic gong/blade shatter transient on detonation
    shatter = (
        0.18 * np.sin(2.0 * np.pi * 1480.0 * dt_b)
        + 0.14 * np.sin(2.0 * np.pi * 2217.5 * dt_b)
        + 0.10 * np.sin(2.0 * np.pi * 3135.9 * dt_b)
    ) * np.exp(-dt_b * 8.5) * b_on

    left += sub_boom + cleave_rip * 0.96 + shatter * 0.9
    right += sub_boom + cleave_rip * 1.04 + shatter * 1.1

    # Layer 4: Sharp Crystalline AC Chord at 2440ms (reveal_s + 40ms)
    chord_s = reveal_s + 0.04  # 2.44s
    dt_c = np.clip(t - chord_s, 0.0, None)
    c_on = (t >= chord_s).astype(np.float32)
    attack = np.clip(dt_c / 0.022, 0.0, 1.0)
    # Crisp luminous E-major-9 crystalline bell chord (E5, B5, D#6, F#6)
    chord_l = (
        0.13 * np.sin(2.0 * np.pi * 659.25 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 987.77 * dt_c)
        + 0.085 * np.sin(2.0 * np.pi * 1244.51 * dt_c)
        + 0.065 * np.sin(2.0 * np.pi * 1479.98 * dt_c)
    ) * attack * np.exp(-dt_c * 1.85) * c_on
    chord_r = (
        0.13 * np.sin(2.0 * np.pi * 660.50 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 989.20 * dt_c)
        + 0.085 * np.sin(2.0 * np.pi * 1246.10 * dt_c)
        + 0.065 * np.sin(2.0 * np.pi * 1481.80 * dt_c)
    ) * attack * np.exp(-dt_c * 1.85) * c_on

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


def save_contact_sheet(captures: List[Tuple[int, np.ndarray]], out_path: Path) -> None:
    if not captures:
        return
    cols, rows = 3, 2
    tw, th = 426, 240
    sheet = Image.new("RGB", (cols * tw, rows * th), (12, 4, 8))
    draw = ImageDraw.Draw(sheet)
    labels = [
        "Blood Moon Shrine",
        "Dismantle + Black Flash",
        "Cleave Lattice",
        "Shougeki-e Impact",
        "Whiteout Handoff",
        "Aftermath (AC)",
    ]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 245, r * th + 30], fill=(12, 4, 8))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(255, 240, 242))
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

    # Precompute normalized aspect-corrected coordinate grids
    aspect = h / float(w)
    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)
    ys = np.linspace(-aspect, aspect, h, dtype=np.float32)
    gx, gy = np.meshgrid(xs, ys)
    gr = np.sqrt(gx * gx + gy * gy)
    gtheta = np.arctan2(gy, gx)

    # Base pixel coordinate grids for cv2.remap spatial shear
    base_px_x, base_px_y = np.meshgrid(
        np.arange(w, dtype=np.float32),
        np.arange(h, dtype=np.float32),
    )

    # Precomputed scrolling crimson mist layers
    mist_a = make_tileable_mist(w, h, seed=CONFIG["seed"] + 11)
    mist_b = make_tileable_mist(w, h, seed=CONFIG["seed"] + 23)
    y_norm = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    mist_mask_open = np.exp(-(((y_norm - 0.78) / 0.24) ** 2))
    mist_mask_after = np.exp(-(((y_norm - 0.85) / 0.16) ** 2))

    # Deterministic slash schedule & particle banks
    slashes = build_slash_schedule(CONFIG["seed"])
    rng = np.random.default_rng(CONFIG["seed"])

    # Rising cursed embers for Beat 1-2
    n_embers = 120
    emb_x0 = rng.uniform(0.0, w, n_embers)
    emb_y0 = rng.uniform(0.0, h, n_embers)
    emb_vx = rng.uniform(-22.0, 22.0, n_embers)
    emb_vy = rng.uniform(-65.0, -20.0, n_embers)
    emb_sz = rng.integers(1, 3, n_embers)

    # Slow drifting crimson ash motes for Beat 4 aftermath
    n_ash = 105
    ash_x0 = rng.uniform(0.0, w, n_ash)
    ash_y0 = rng.uniform(0.0, h, n_ash)
    ash_vx = rng.uniform(-16.0, 18.0, n_ash)
    ash_vy = rng.uniform(-20.0, -5.0, n_ash)
    ash_sz = rng.integers(1, 4, n_ash)
    ash_bright = rng.uniform(0.55, 1.0, n_ash)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_sukuna_shrine_audio(wav_tmp, duration_ms, reveal_ms, slashes, CONFIG["sample_rate"])

    cmd = [
        ffmpeg_exe, "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
        "-i", str(wav_tmp),
        "-c:v", "libx264", "-preset", "fast" if args.preview else "slow",
        "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p",
        "-crf", "23" if args.preview else "20", "-maxrate", "4500k", "-bufsize", "9000k",
        "-c:a", "aac", "-b:a", "128k", "-ar", str(CONFIG["sample_rate"]), "-ac", "2",
        "-movflags", "+faststart", "-shortest",
        str(out_mp4),
    ]

    target_frames: Dict[int, int] = {
        int(round((ms / 1000.0) * fps)): ms for ms in CONFIG["contact_timestamps_ms"]
    }
    captures: List[Tuple[int, np.ndarray]] = []
    scale_w = w / 1280.0

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    try:
        for f in range(total_frames):
            t_ms = (f / float(fps)) * 1000.0
            t_s = t_ms / 1000.0

            if t_ms < reveal_ms:
                # ── BEATS 1-3: BLOOD MOON SHRINE -> DISMANTLE/CLEAVE + BLACK FLASH -> SHOUGEKI-E -> WHITEOUT ──
                u_build = clamp01(t_ms / 2250.0)
                zoom = 1.00 + 0.07 * smoothstep(0.0, 1100.0, t_ms) + 0.17 * (smoothstep(1100.0, 2340.0, t_ms) ** 2.0)
                roll_deg = 1.3 * math.sin(t_s * 1.7) * (1.0 - 0.35 * u_build)

                # Escalating razor-tension camera shake
                shake_amp = (0.8 + 9.5 * (smoothstep(1050.0, 2340.0, t_ms) ** 1.9)) * scale_w
                shake_x = shake_amp * math.sin(t_s * 128.0)
                shake_y = shake_amp * math.cos(t_s * 151.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Drifting ominous red mist layers across shrine base
                shift_a = int(round(t_s * 38.0 * scale_w)) % w
                shift_b = int(round(-t_s * 24.0 * scale_w)) % w
                mist_roll = (np.roll(mist_a, shift_a, axis=1) * 0.6 + np.roll(mist_b, shift_b, axis=1) * 0.4) * mist_mask_open
                mist_int = 0.28 + 0.18 * smoothstep(0.0, 1400.0, t_ms)
                frame[:, :, 0] += mist_roll * mist_int * 1.15
                frame[:, :, 1] += mist_roll * mist_int * 0.08
                frame[:, :, 2] += mist_roll * mist_int * 0.12

                # Ominous pulsing crimson blood-moon energy swell
                pulse = 0.5 + 0.5 * math.sin(t_s * 6.5)
                moon_swell = np.exp(-((gr / 0.55) ** 2)) * (0.08 + 0.28 * smoothstep(800.0, 2250.0, t_ms)) * (0.85 + 0.15 * pulse)
                frame[:, :, 0] += moon_swell * 1.2
                frame[:, :, 1] += moon_swell * 0.06
                frame[:, :, 2] += moon_swell * 0.08

                # Collect active Dismantle/Cleave slashes & compute cv2.remap spatial shear offsets
                active_slashes: List[Tuple[SlashEvent, float, float]] = []
                dx_shear = np.zeros((h, w), dtype=np.float32)
                dy_shear = np.zeros((h, w), dtype=np.float32)
                has_shear = False

                for ev in slashes:
                    dt_ev = t_ms - ev.t_start_ms
                    if 0.0 <= dt_ev <= ev.duration_ms:
                        prog = dt_ev / ev.duration_ms
                        attack = clamp01(dt_ev / 18.0)
                        decay = (1.0 - prog) ** 1.45
                        env = attack * decay
                        active_slashes.append((ev, env, prog))

                        if env > 0.04:
                            has_shear = True
                            tx = math.cos(ev.angle_rad)
                            ty = math.sin(ev.angle_rad)
                            nx = -ty
                            ny = tx
                            d = (gx - ev.x0) * nx + (gy - ev.y0) * ny
                            # Sharp spatial discontinuity across slash axis, localized band
                            split = np.tanh(d / 0.011) * np.exp(-((d / 0.20) ** 2))
                            mag = ev.shear_px * scale_w * env
                            dx_shear += split * (tx * mag)
                            dy_shear += split * (ty * mag)

                if has_shear:
                    map_x = np.clip(base_px_x + dx_shear, 0, w - 1).astype(np.float32)
                    map_y = np.clip(base_px_y + dy_shear, 0, h - 1).astype(np.float32)
                    frame = cv2.remap(
                        frame,
                        map_x,
                        map_y,
                        interpolation=cv2.INTER_LINEAR,
                        borderMode=cv2.BORDER_REFLECT_101,
                    )

                # Darken vignette slightly to heighten crimson/black/white cel contrast
                vig = 1.0 - 0.30 * np.clip(gr / 1.12, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Additive VFX layer: rising cursed embers + Dismantle/Cleave slashes + Black Flash + speed lines
                fx_layer = np.zeros_like(frame)

                # Rising crimson cursed embers
                for i in range(n_embers):
                    ex = (emb_x0[i] + emb_vx[i] * t_s) % w
                    ey = (emb_y0[i] + emb_vy[i] * t_s * (1.0 + 1.4 * u_build)) % h
                    col = (1.35, 0.14, 0.18) if (i % 3 != 0) else (1.8, 0.55, 0.35)
                    cv2.circle(fx_layer, (int(ex), int(ey)), int(emb_sz[i]), col, -1, cv2.LINE_AA)

                # Beat 1 late telegraph glints (860ms - 1090ms)
                if 860.0 <= t_ms <= 1090.0:
                    g_u = math.sin(((t_ms - 860.0) / 230.0) * math.pi)
                    cv2.line(
                        fx_layer,
                        (int(w * 0.18), int(h * 0.62)),
                        (int(w * 0.82), int(h * 0.36)),
                        (1.2 * g_u, 0.25 * g_u, 0.30 * g_u),
                        max(1, int(round(1.5 * scale_w))),
                        cv2.LINE_AA,
                    )

                # Draw active Dismantle & Cleave slashes
                for ev, env, prog in active_slashes:
                    draw_tapered_slash(fx_layer, frame, ev, env, prog, w, h, aspect)

                # Black Flash (Hac Thiem) crimson-black jagged lightning on twos (1200ms -> 2330ms)
                if 1200.0 <= t_ms <= 2330.0:
                    bf_u = smoothstep(1200.0, 2240.0, t_ms)
                    step_seed = CONFIG["seed"] + (f // 2) * 43
                    bolt_rng = np.random.default_rng(step_seed)
                    n_bolts = 2 if t_ms < 1650.0 else (4 if t_ms < 2000.0 else 6)
                    cx_px, cy_px = w * 0.5, h * 0.5
                    for _ in range(n_bolts):
                        a_b = bolt_rng.uniform(0.0, 2.0 * math.pi)
                        r0 = bolt_rng.uniform(0.02, 0.14) * w
                        r1 = bolt_rng.uniform(0.28, 0.62) * w
                        p_start = (cx_px + math.cos(a_b) * r0, cy_px + math.sin(a_b) * r0)
                        p_end = (cx_px + math.cos(a_b + bolt_rng.uniform(-0.35, 0.35)) * r1, cy_px + math.sin(a_b + bolt_rng.uniform(-0.35, 0.35)) * r1)
                        draw_black_flash_bolt(
                            fx_layer,
                            frame,
                            p_start,
                            p_end,
                            bolt_rng,
                            displacement=(28.0 + 14.0 * bf_u) * scale_w,
                            thickness=max(1, int(round((1.6 + 0.9 * bf_u) * scale_w))),
                            intensity=0.85 + 0.55 * bf_u,
                            depth=4,
                        )

                # Peripheral anime speed lines (1520ms -> 2330ms)
                sl_u = smoothstep(1520.0, 2280.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 19)
                    for _ in range(int(42 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.30, 0.48) * w
                        r2 = 0.78 * w
                        p1 = (int(w * 0.5 + math.cos(a_s) * r1), int(h * 0.5 + math.sin(a_s) * r1))
                        p2 = (int(w * 0.5 + math.cos(a_s) * r2), int(h * 0.5 + math.sin(a_s) * r2))
                        cv2.line(fx_layer, p1, p2, (1.15 * sl_u, 0.14 * sl_u, 0.22 * sl_u), 1, cv2.LINE_AA)

                frame += fx_layer

                # ── BEAT 3: 2-FRAME INVERTED SHOUGEKI-E CROSS-SLASH IMPACT (2330ms..2366ms) ──
                if 2330.0 <= t_ms <= 2366.0:
                    # Stark high-contrast cross-slash X-pattern + radial ink burst
                    d1 = np.abs(gx * 0.52 + gy * 0.85)
                    d2 = np.abs(gx * 0.52 - gy * 0.85)
                    d3 = np.abs(gy)
                    cross_x = (d1 < 0.045) | (d2 < 0.045) | ((d3 < 0.022) & (np.abs(gx) < 0.85))
                    rays = (np.sin(gtheta * 32.0 + 0.3) > 0.45) & (gr > 0.22)
                    luma = 0.2126 * frame[:, :, 0] + 0.7152 * frame[:, :, 1] + 0.0722 * frame[:, :, 2]

                    ink_white = (cross_x | (luma > 0.78) | (rays & (gr > 0.38))).astype(np.float32)
                    crimson_band = (((d1 < 0.095) & (d1 >= 0.042)) | ((d2 < 0.095) & (d2 >= 0.042))).astype(np.float32)

                    if t_ms <= 2348.0:
                        # Frame 1: Pitch-black void + blazing white X-cross + stark crimson slash borders
                        imp = np.zeros_like(frame)
                        imp[:, :, 0] = ink_white * 2.2 + crimson_band * 1.9
                        imp[:, :, 1] = ink_white * 2.1 + crimson_band * 0.08
                        imp[:, :, 2] = ink_white * 2.15 + crimson_band * 0.14
                    else:
                        # Frame 2: Inverted blinding stark white void + jet-black X-cross + scarlet slash edge
                        inv = 1.0 - ink_white * 0.96
                        imp = np.zeros_like(frame)
                        imp[:, :, 0] = inv * 2.3 + crimson_band * 1.6
                        imp[:, :, 1] = inv * 2.25 * (1.0 - crimson_band * 0.85)
                        imp[:, :, 2] = inv * 2.28 * (1.0 - crimson_band * 0.80)

                    rgb = apply_chromatic_aberration(filmic_tonemap(imp, exposure=1.35), 7.5 * scale_w)
                else:
                    # Multi-pass bloom + blinding whiteout ramp (2365ms -> 2398ms)
                    climax_u = smoothstep(1700.0, 2325.0, t_ms)
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.52 + 0.38 * climax_u)
                    white_u = smoothstep(2364.0, 2396.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 7.5 * (white_u ** 1.15)
                    rgb = filmic_tonemap(frame, exposure=1.18)
                    ca_shift = (3.2 * climax_u + 5.5 * smoothstep(2180.0, 2330.0, t_ms)) * scale_w
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 4: CALM DARK OBSIDIAN-CRIMSON BLOOD-MOON MIST AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                # Damped spring settle from 1.07x -> 1.00x
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.3)
                # Gentle damped aftershock decay over first 240ms
                shk = 4.8 * math.exp(-dt_after * 13.0) * scale_w
                sx = shk * math.sin(dt_after * 98.0)
                sy = shk * math.cos(dt_after * 114.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Subtle slow drifting ground crimson mist
                shift_m = int(round(dt_after * 18.0 * scale_w)) % w
                after_mist = np.roll(mist_b, shift_m, axis=1) * mist_mask_after
                frame[:, :, 0] += after_mist * 0.16
                frame[:, :, 1] += after_mist * 0.015
                frame[:, :, 2] += after_mist * 0.024

                # Keep dead-center calm & dark (~30-40% luminance) so SchoolJudge's ACCEPTED/AC UI pops!
                # Apply slightly stronger dimming over the bright eclipse core & center UI box
                center_calm = 0.34 + 0.56 * np.clip(gr / 0.78, 0.0, 1.0) ** 1.45
                frame *= center_calm[:, :, None]
                # Softly desaturate/cool the hot yellow rim in the upper-center eclipse into deep crimson obsidian
                frame[:, :, 1] *= (0.48 + 0.52 * np.clip(gr / 0.72, 0.0, 1.0))

                # Slow drifting crimson ash motes (softly dimmed in center UI zone)
                mote_layer = np.zeros_like(frame)
                for i in range(n_ash):
                    mx = (ash_x0[i] + ash_vx[i] * dt_after) % w
                    my = (ash_y0[i] + ash_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.28 + 0.72 * clamp01(math.hypot(nx, ny) / 0.82)
                    b = ash_bright[i] * edge_boost
                    col = (1.15 * b, 0.14 * b, 0.18 * b) if (i % 4 != 0) else (1.35 * b, 0.42 * b, 0.30 * b)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(ash_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.4, sigmaY=1.4)

                # Residual whiteout tail (first 160ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.16, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.88) + 4.8 * (tail_white ** 1.5)

                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.32)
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
