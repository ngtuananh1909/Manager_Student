"""
Hollow Purple: Unlimited (`ac_anime_gojo_purple`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_hollow_purple_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_hollow_purple_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "hollow_purple",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2450,  # Syncs with Celebration3D whiteout veil (2310ms peak -> 2450ms AC reveal)
    "sample_rate": 48000,
    "seed": 202607,
    "plate_convergence": "scripts/cutscene_assets/hollow_purple/bg_convergence.jpg",
    "plate_aftermath": "scripts/cutscene_assets/hollow_purple/bg_aftermath.jpg",
    "output_mp4": "public/cutscenes/hollow_purple.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/hollow_purple/contact_sheet.png",
    "contact_timestamps_ms": [350, 1450, 2120, 2345, 2455, 3450],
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
        # Cover-crop to 16:9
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
        # Mild gamma curve to linear working space
        return np.power(arr, 1.35)
    # Procedural fallback dark indigo gradient if plate missing
    y = np.linspace(0.0, 1.0, oh, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, ow, dtype=np.float32)[None, :]
    arr = np.zeros((oh, ow, 3), dtype=np.float32)
    arr[:, :, 0] = 0.04 + 0.06 * y
    arr[:, :, 1] = 0.03 + 0.04 * (1.0 - y)
    arr[:, :, 2] = 0.12 + 0.10 * np.sin(x * math.pi)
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


def apply_gravitational_lensing(
    img: np.ndarray,
    grid_x: np.ndarray,
    grid_y: np.ndarray,
    strength: float,
    swirl: float,
    radius: float,
) -> np.ndarray:
    """Warp background space inward & swirled around (0, 0) via cv2.remap."""
    if strength <= 1e-4 and abs(swirl) <= 1e-4:
        return img
    h, w = img.shape[:2]
    r = np.sqrt(grid_x * grid_x + grid_y * grid_y) + 1e-5
    falloff = np.exp(-((r / radius) ** 2))
    # Radial pull + gentle ring magnification
    pull = strength * falloff * (1.0 - np.exp(-((r / (0.18 * radius)) ** 2)))
    nx = grid_x * (1.0 - pull)
    ny = grid_y * (1.0 - pull)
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


def add_energy_orb(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    cx: float,
    cy: float,
    radius: float,
    outer_rgb: Tuple[float, float, float],
    mid_rgb: Tuple[float, float, float],
    intensity: float = 1.0,
    anamorphic: float = 0.0,
) -> None:
    """Additive 3-pass anime cel-and-specular energy sphere (corona + crisp plasma + hot white core)."""
    if intensity <= 1e-4 or radius <= 1e-4:
        return
    dx = gx - cx
    dy = gy - cy
    r = np.sqrt(dx * dx + dy * dy)

    # 1. Outer atmospheric corona
    corona = np.exp(-((r / (radius * 2.4)) ** 2)) * 0.85 * intensity
    # 2. Crisp cel mid-body + luminous rim
    mid = np.exp(-((r / (radius * 1.05)) ** 4)) * 1.45 * intensity
    rim = np.exp(-(((r - radius * 0.92) / (radius * 0.16)) ** 2)) * 0.9 * intensity
    # 3. White-hot singularity core
    core = np.exp(-((r / (radius * 0.44)) ** 3.2)) * 2.4 * intensity

    for c in range(3):
        buf[:, :, c] += corona * outer_rgb[c] + (mid + rim) * mid_rgb[c] + core

    # Optional horizontal anamorphic lens flare
    if anamorphic > 1e-4:
        flare = np.exp(-((dy / (radius * 0.18)) ** 2)) * np.exp(-((dx / (radius * 6.5)) ** 2))
        flare *= anamorphic * intensity
        for c in range(3):
            buf[:, :, c] += flare * (0.45 + 0.55 * mid_rgb[c])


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
    # Colored outer stroke
    cv2.polylines(layer, [arr], False, color_rgb, thickness=max(2, thickness * 2), lineType=cv2.LINE_AA)
    # Crisp hot-white core stroke
    cv2.polylines(layer, [arr], False, (2.2, 2.2, 2.2), thickness=max(1, thickness), lineType=cv2.LINE_AA)


def add_multipass_bloom(linear_rgb: np.ndarray, threshold: float = 0.68, strength: float = 0.55) -> np.ndarray:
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
    # Mild sRGB output lift
    mapped = np.power(np.clip(mapped, 0.0, 1.0), 1.0 / 1.12)
    return np.clip(mapped * 255.0, 0, 255).astype(np.uint8)


def synthesize_hollow_purple_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """4-layer sample-accurate stereo SFX for Hollow Purple with 60ms pre-impact vacuum drop."""
    rng = np.random.default_rng(CONFIG["seed"] + 99)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    reveal_s = reveal_at_ms / 1000.0
    detonate_s = reveal_s - 0.04  # 2.41s — aligns with whiteout eruption
    vacuum_start_s = detonate_s - 0.065  # 2.345s — aligns with 2-frame shougeki-e impact

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    # 1. Twin stereo-panned energy charges (Blue left, Red right -> converging to center)
    u_charge = np.clip(t / max(0.1, vacuum_start_s), 0.0, 1.0)
    charge_env = np.clip(t / 0.32, 0.0, 1.0) * (0.45 + 0.55 * (u_charge ** 1.8))
    # Vacuum drop right before detonation
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.06, 0.0)).astype(np.float32)

    f_blue = 145.0 + 420.0 * (u_charge ** 2.3)
    f_red = 128.0 + 385.0 * (u_charge ** 2.3)
    ph_blue = 2.0 * np.pi * np.cumsum(f_blue) / sr
    ph_red = 2.0 * np.pi * np.cumsum(f_red) / sr

    sig_blue = (0.18 * np.sin(ph_blue) + 0.07 * np.sin(2.0 * ph_blue + 0.6)) * charge_env * vacuum_gate
    sig_red = (0.18 * np.sin(ph_red) + 0.07 * np.sin(2.0 * ph_red + 1.1)) * charge_env * vacuum_gate

    # Pan gradually from wide stereo to center as orbs converge
    pan_width = 0.65 * (1.0 - u_charge ** 1.6)
    left += sig_blue * (0.5 + pan_width) + sig_red * (0.5 - pan_width)
    right += sig_blue * (0.5 - pan_width) + sig_red * (0.5 + pan_width)

    # Deep sub-drone during buildup
    sub_drone = 0.20 * np.sin(2.0 * np.pi * (48.0 + 22.0 * u_charge) * t) * charge_env * vacuum_gate
    left += sub_drone
    right += sub_drone

    # 2. High-frequency electric crackle during convergence (1.15s -> 2.34s)
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    sos_crackle = signal.butter(3, [2200, 9500], btype="bandpass", fs=sr, output="sos")
    crackle_band = signal.sosfilt(sos_crackle, noise).astype(np.float32)
    crackle_env = np.zeros(n, dtype=np.float32)
    for pulse_s in np.linspace(1.18, 2.30, 14):
        dt_p = np.abs(t - pulse_s)
        crackle_env += np.exp(-dt_p * 110.0) * rng.uniform(0.45, 1.0)
    crackle = crackle_band * np.clip(crackle_env, 0.0, 1.2) * 0.14 * vacuum_gate
    left += crackle * 0.9
    right += crackle * 1.1

    # 3. Massive Hollow Purple Detonation Boom at detonate_s
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 36.0 + 135.0 * np.exp(-dt_b * 10.5)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.85 * np.tanh(1.8 * np.sin(b_phase)) * np.exp(-dt_b * 2.8) * b_on

    sos_tear = signal.butter(3, [400, 6200], btype="bandpass", fs=sr, output="sos")
    air_tear = signal.sosfilt(sos_tear, noise).astype(np.float32) * 0.34 * np.exp(-dt_b * 5.2) * b_on
    left += sub_boom + air_tear * 0.95
    right += sub_boom + air_tear * 1.05

    # 4. Crystalline AC Victory Chord blooming at reveal_s + 40ms
    dt_c = np.clip(t - (reveal_s + 0.04), 0.0, None)
    c_on = (t >= reveal_s + 0.04).astype(np.float32)
    attack = np.clip(dt_c / 0.035, 0.0, 1.0)
    # Lush major-9th crystalline shimmer (D5, A5, C#6, E6)
    chord_l = (
        0.13 * np.sin(2.0 * np.pi * 587.33 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 880.00 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 1108.73 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1318.51 * dt_c)
    ) * attack * np.exp(-dt_c * 1.75) * c_on
    chord_r = (
        0.13 * np.sin(2.0 * np.pi * 588.60 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 881.40 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 1110.20 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1320.40 * dt_c)
    ) * attack * np.exp(-dt_c * 1.75) * c_on

    left += chord_l
    right += chord_r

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
    sheet = Image.new("RGB", (cols * tw, rows * th), (8, 10, 18))
    draw = ImageDraw.Draw(sheet)
    labels = ["Anticipation", "Convergence", "Hollow Purple", "Impact Frame", "Whiteout/Reveal", "Aftermath (AC)"]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 215, r * th + 30], fill=(8, 10, 18))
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
    plate_a = load_overscanned_plate(Path(CONFIG["plate_convergence"]), w, h, overscan=1.30)
    plate_b = load_overscanned_plate(Path(CONFIG["plate_aftermath"]), w, h, overscan=1.18)

    # Precompute normalized aspect-corrected grids: gx in [-1, 1], gy in [-h/w, h/w]
    aspect = h / float(w)
    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)
    ys = np.linspace(-aspect, aspect, h, dtype=np.float32)
    gx, gy = np.meshgrid(xs, ys)
    gr = np.sqrt(gx * gx + gy * gy)
    gtheta = np.arctan2(gy, gx)

    # Deterministic particle banks
    rng = np.random.default_rng(CONFIG["seed"])
    n_inward = 170
    in_ang = rng.uniform(0.0, 2.0 * math.pi, n_inward)
    in_rad0 = rng.uniform(0.32, 1.15, n_inward)
    in_spd = rng.uniform(0.45, 1.25, n_inward)
    in_is_blue = rng.random(n_inward) < 0.5

    n_motes = 95
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-14.0, 14.0, n_motes)
    mote_vy = rng.uniform(-24.0, -6.0, n_motes)
    mote_sz = rng.integers(1, 4, n_motes)
    mote_hue = rng.random(n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_hollow_purple_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    try:
        for f in range(total_frames):
            t_ms = (f / float(fps)) * 1000.0
            t_s = t_ms / 1000.0

            if t_ms < reveal_ms:
                # ── BEATS 1–4: BLUE + RED -> HOLLOW PURPLE -> SHOUGEKI-E -> WHITEOUT ──
                u_conv = clamp01(t_ms / 2250.0)
                zoom = 1.00 + 0.06 * smoothstep(0.0, 1150.0, t_ms) + 0.19 * (smoothstep(1150.0, 2360.0, t_ms) ** 2.2)
                roll_deg = 1.6 * math.sin(t_s * 1.9) * (1.0 - 0.5 * u_conv)

                # Rising charging micro-shake
                shake_amp = (1.2 + 7.5 * (smoothstep(1050.0, 2360.0, t_ms) ** 2.0)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 115.0)
                shake_y = shake_amp * math.cos(t_s * 138.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Gravitational lensing intensifies during convergence
                lens_u = smoothstep(1050.0, 2340.0, t_ms)
                if lens_u > 0.01:
                    frame = apply_gravitational_lensing(
                        frame,
                        gx,
                        gy,
                        strength=0.44 * lens_u,
                        swirl=1.15 * lens_u,
                        radius=0.48 - 0.10 * lens_u,
                    )

                # Darken outer vignette slightly to elevate luminous cel contrast
                vig = 1.0 - 0.32 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Dual orb spiral positions
                orb_intro = smoothstep(40.0, 420.0, t_ms)
                spiral_u = smoothstep(1000.0, 2120.0, t_ms)
                sep = 0.36 * (1.0 - (spiral_u ** 2.3))
                ang = 0.12 + 4.9 * (spiral_u ** 2.1)

                bx = -sep * math.cos(ang)
                by = -sep * math.sin(ang) * 0.62
                rx = sep * math.cos(ang)
                ry = sep * math.sin(ang) * 0.62

                # Lapse Blue & Reversal Red orbs (fade into merged Hollow Purple at t > 2050ms)
                twin_fade = 1.0 - smoothstep(1950.0, 2220.0, t_ms)
                if twin_fade > 0.01:
                    orb_r = (0.085 + 0.025 * smoothstep(200.0, 1900.0, t_ms)) * (0.65 + 0.35 * orb_intro)
                    add_energy_orb(
                        frame, gx, gy, bx, by, orb_r,
                        outer_rgb=(0.06, 0.45, 1.25),
                        mid_rgb=(0.24, 0.80, 1.45),
                        intensity=orb_intro * twin_fade * 1.1,
                        anamorphic=0.35 * spiral_u,
                    )
                    add_energy_orb(
                        frame, gx, gy, rx, ry, orb_r,
                        outer_rgb=(1.15, 0.08, 0.24),
                        mid_rgb=(1.45, 0.24, 0.42),
                        intensity=orb_intro * twin_fade * 1.1,
                        anamorphic=0.35 * spiral_u,
                    )

                # Merged Hollow Purple Singularity (1750ms -> 2450ms)
                purple_u = smoothstep(1720.0, 2320.0, t_ms)
                det_u = smoothstep(2360.0, 2445.0, t_ms)
                if purple_u > 0.01:
                    p_rad = 0.07 + 0.18 * purple_u + 0.65 * (det_u ** 2.0)
                    add_energy_orb(
                        frame, gx, gy, 0.0, 0.0, p_rad,
                        outer_rgb=(0.55, 0.14, 1.35),
                        mid_rgb=(0.95, 0.45, 1.55),
                        intensity=0.65 + 1.45 * purple_u + 2.5 * det_u,
                        anamorphic=0.95 * purple_u + 1.8 * det_u,
                    )
                    # Expanding shockwave ring
                    ring_r = 0.12 + 0.72 * (smoothstep(1920.0, 2430.0, t_ms) ** 1.3)
                    ring = np.exp(-(((gr - ring_r) / 0.022) ** 2)) * 1.35 * purple_u
                    frame[:, :, 0] += ring * 0.85
                    frame[:, :, 1] += ring * 0.45
                    frame[:, :, 2] += ring * 1.45

                # Additive lightning + inward sparks + peripheral speed lines
                fx_layer = np.zeros_like(frame)
                # Inward spiraling particles
                for i in range(n_inward):
                    rad = (in_rad0[i] - t_s * in_spd[i] * (0.32 + 0.85 * spiral_u)) % 1.05
                    if rad < 0.04:
                        continue
                    a_p = in_ang[i] + t_s * (1.2 + 2.6 * spiral_u)
                    px = int(round((0.5 + 0.5 * rad * math.cos(a_p)) * w))
                    py = int(round((0.5 + 0.5 * (rad * math.sin(a_p) / aspect)) * h))
                    px2 = int(round((0.5 + 0.5 * (rad + 0.035) * math.cos(a_p - 0.06)) * w))
                    py2 = int(round((0.5 + 0.5 * ((rad + 0.035) * math.sin(a_p - 0.06) / aspect)) * h))
                    if 0 <= px < w and 0 <= py < h:
                        if purple_u > 0.35:
                            col = (0.95, 0.55, 1.5)
                        elif in_is_blue[i]:
                            col = (0.3, 0.85, 1.5)
                        else:
                            col = (1.5, 0.3, 0.45)
                        cv2.line(fx_layer, (px, py), (px2, py2), col, 1, cv2.LINE_AA)

                # Branching anime lightning on twos (t in 1150ms..2330ms)
                if 1150.0 <= t_ms <= 2335.0:
                    step_seed = CONFIG["seed"] + (f // 2) * 31
                    bolt_rng = np.random.default_rng(step_seed)
                    n_bolts = 3 if t_ms < 1850.0 else 6
                    cx_px, cy_px = w * 0.5, h * 0.5
                    for _ in range(n_bolts):
                        a_b = bolt_rng.uniform(0.0, 2.0 * math.pi)
                        r_end = bolt_rng.uniform(0.24, 0.58) * w
                        p_end = (cx_px + math.cos(a_b) * r_end, cy_px + math.sin(a_b) * r_end)
                        b_col = (0.85, 0.35, 1.55) if purple_u > 0.25 else (0.35, 0.85, 1.55)
                        draw_lightning_bolt(
                            fx_layer,
                            (cx_px, cy_px),
                            p_end,
                            b_col,
                            bolt_rng,
                            displacement=26.0 * (w / 1280.0),
                            thickness=max(1, int(round(1.6 * w / 1280.0))),
                            depth=4,
                        )

                # Peripheral anime speed lines (1550ms..2340ms)
                sl_u = smoothstep(1550.0, 2320.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 17)
                    for _ in range(int(36 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.32, 0.50) * w
                        r2 = 0.78 * w
                        p1 = (int(w * 0.5 + math.cos(a_s) * r1), int(h * 0.5 + math.sin(a_s) * r1))
                        p2 = (int(w * 0.5 + math.cos(a_s) * r2), int(h * 0.5 + math.sin(a_s) * r2))
                        cv2.line(fx_layer, p1, p2, (0.85 * sl_u, 0.72 * sl_u, 1.25 * sl_u), 1, cv2.LINE_AA)

                frame += fx_layer

                # ── 2-FRAME SHOUGEKI-E IMPACT FRAME (2330ms..2366ms) ──
                if 2330.0 <= t_ms <= 2366.0:
                    luma = 0.2126 * frame[:, :, 0] + 0.7152 * frame[:, :, 1] + 0.0722 * frame[:, :, 2]
                    # Stark high-contrast B&W radial burst
                    rays = np.sin(gtheta * 28.0 + 0.4) * 0.5 + 0.5
                    ink = ((luma > 0.62) | ((gr < 0.28) & (rays > 0.35))).astype(np.float32)
                    # Alternate inverted impact on second frame
                    if t_ms > 2348.0:
                        ink = 1.0 - ink * 0.92
                    frame = np.stack([ink * 1.45, ink * 1.28, ink * 1.65], axis=2)
                    # Crisp violet silhouette rim
                    rim_mask = np.exp(-(((gr - 0.30) / 0.03) ** 2))
                    frame[:, :, 0] += rim_mask * 1.2
                    frame[:, :, 2] += rim_mask * 2.0
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.35), 7.0 * (w / 1280.0))
                else:
                    # Bloom + seamless whiteout ramp into 2450ms
                    frame = add_multipass_bloom(frame, threshold=0.62, strength=0.58 + 0.35 * purple_u)
                    white_u = smoothstep(2355.0, 2435.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 6.0 * (white_u ** 1.3)
                    rgb = filmic_tonemap(frame, exposure=1.18)
                    ca_shift = (3.5 * purple_u + 5.5 * det_u) * (w / 1280.0)
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 5: CALM AFTERMATH VOID HORIZON (t >= 2450ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                after_u = clamp01(dt_after / 1.95)
                # Damped spring settle from 1.07x -> 1.00x
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.2)
                # Gentle damped aftershock decay over first 260ms
                shk = 5.0 * math.exp(-dt_after * 12.0) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 95.0)
                sy = shk * math.cos(dt_after * 110.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Calm darker center zone (32-42% luminance) so SchoolJudge's ACCEPTED/AC UI pops!
                center_calm = 0.62 + 0.38 * np.clip(gr / 0.72, 0.0, 1.0) ** 1.6
                frame *= center_calm[:, :, None]

                # Gentle drifting lavender & cyan stardust motes around outer edges
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    # Soften motes inside dead-center UI box
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.35 + 0.65 * clamp01(math.hypot(nx, ny) / 0.85)
                    col = (0.78 * edge_boost, 0.45 * edge_boost, 1.35 * edge_boost) if mote_hue[i] < 0.6 else (0.35 * edge_boost, 0.85 * edge_boost, 1.35 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)
                # Residual whiteout tail (first 160ms after 2450ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.16, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.85) + 4.2 * (tail_white ** 1.6)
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
