"""
Shadow Monarch: ARISE (`ac_anime_sololeveling_arise`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_arise_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_arise_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "arise",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,  # Syncs with Celebration3D whiteout veil (2380-2400ms whiteout -> 2400ms AC reveal)
    "sample_rate": 48000,
    "seed": 202614,
    "plate_opening": "scripts/cutscene_assets/arise/bg_opening.jpg",
    "plate_aftermath": "scripts/cutscene_assets/arise/bg_aftermath.jpg",
    "output_mp4": "public/cutscenes/arise.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/arise/contact_sheet.png",
    "contact_timestamps_ms": [450, 1450, 2080, 2350, 2400, 3450],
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


def np_smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_tileable_fbm(h: int, w: int, seed: int, octaves: int = 4, base: int = 6) -> np.ndarray:
    """Create a seamlessly tileable vertical/horizontal fBm noise texture for animated shadow flames."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 0.55
    norm = 0.0
    for i in range(octaves):
        gh = max(2, base * (2 ** i))
        gw = max(2, base * (2 ** i))
        grid = rng.uniform(0.0, 1.0, (gh, gw)).astype(np.float32)
        # Pad with wrap for seamless tiling
        padded = np.pad(grid, 1, mode="wrap")
        up = cv2.resize(padded, (w + 2 * (w // gw + 1), h + 2 * (h // gh + 1)), interpolation=cv2.INTER_CUBIC)
        # Center crop to exact (h, w)
        cy = (up.shape[0] - h) // 2
        cx = (up.shape[1] - w) // 2
        acc += up[cy:cy + h, cx:cx + w] * amp
        norm += amp
        amp *= 0.52
    return np.clip(acc / max(1e-6, norm), 0.0, 1.0)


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
    y = np.linspace(0.0, 1.0, oh, dtype=np.float32)[:, None]
    arr = np.zeros((oh, ow, 3), dtype=np.float32)
    arr[:, :, 0] = 0.02 + 0.04 * y
    arr[:, :, 1] = 0.03 + 0.05 * y
    arr[:, :, 2] = 0.10 + 0.12 * y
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


def apply_upward_void_warp(
    img: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    vortex_strength: float,
    upward_heat: float,
    t_s: float,
) -> np.ndarray:
    """
    Combine inward abyssal shadow-vortex pull with upward heat/void pillar distortion via cv2.remap.
    """
    if vortex_strength <= 1e-4 and upward_heat <= 1e-4:
        return img
    h, w = img.shape[:2]
    aspect = h / float(w)

    # 1. Inward shadow vortex pull around (0, 0.08)
    vx = gx
    vy = gy - 0.08
    vr = np.sqrt(vx * vx + vy * vy) + 1e-5
    v_fall = np.exp(-((vr / 0.55) ** 2))
    pull = vortex_strength * v_fall * (1.0 - np.exp(-((vr / 0.11) ** 2)))

    nx = gx - vx * pull
    ny = gy - vy * pull

    if vortex_strength > 1e-4:
        ang = 0.85 * vortex_strength * v_fall
        ca = np.cos(ang)
        sa = np.sin(ang)
        rx = nx * ca - ny * sa
        ry = nx * sa + ny * ca
        nx, ny = rx, ry

    # 2. Upward heat/void ripple along the central pillar corridor
    if upward_heat > 1e-4:
        pillar_mask = np.exp(-((gx / 0.34) ** 2))
        wave_x = np.sin(gy * 18.0 + t_s * 16.0) * 0.022 * upward_heat * pillar_mask
        wave_y = (0.035 + 0.015 * np.cos(gx * 24.0 - t_s * 14.0)) * upward_heat * pillar_mask
        nx = nx + wave_x
        ny = ny + wave_y  # sampling slightly lower pixels gives rising heat distortion

    map_x = ((nx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ny / aspect + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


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
    cv2.polylines(layer, [arr], False, (2.3, 2.5, 2.8), thickness=max(1, thickness), lineType=cv2.LINE_AA)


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


def synthesize_arise_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer 48kHz stereo SFX for Shadow Monarch: ARISE:
      1. Deep gothic abyssal drone (sub-bass + eerie cathedral minor chord swell)
      2. Rising shadow flame whoosh & stereo electric crackle
      3. 60ms pre-impact vacuum drop (2300ms -> 2360ms) + sub-bass Monarch eruption at 2360ms
      4. Crystalline victory chord at 2440ms + 250ms clean tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 77)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    detonate_s = 2.360
    vacuum_start_s = 2.300  # Exact 60ms pre-impact vacuum drop
    chord_start_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    u_build = np.clip(t / vacuum_start_s, 0.0, 1.0)
    build_env = np.clip(t / 0.30, 0.0, 1.0) * (0.42 + 0.58 * (u_build ** 1.65))
    # 60ms vacuum drop right before eruption
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)

    # Layer 1: Deep gothic abyssal drone (42 Hz sub + 63 Hz fifth + dark gothic organ minor triad)
    f_sub = 42.0 + 18.0 * (u_build ** 2.2)
    ph_sub = 2.0 * np.pi * np.cumsum(f_sub) / sr
    drone_sub = (0.24 * np.sin(ph_sub) + 0.11 * np.sin(1.5 * ph_sub + 0.3)) * build_env * vacuum_gate

    # Eerie cathedral minor-9th swell (E2=82.4, B2=123.5, G3=196.0, F#3=185.0)
    organ_l = (
        0.09 * np.sin(2.0 * np.pi * 82.41 * t)
        + 0.07 * np.sin(2.0 * np.pi * 123.47 * t + 0.4)
        + 0.05 * np.sin(2.0 * np.pi * 196.00 * t + 0.8)
    ) * (0.35 + 0.65 * (u_build ** 1.4)) * build_env * vacuum_gate
    organ_r = (
        0.09 * np.sin(2.0 * np.pi * 82.90 * t + 0.2)
        + 0.07 * np.sin(2.0 * np.pi * 124.10 * t + 0.7)
        + 0.05 * np.sin(2.0 * np.pi * 196.80 * t + 1.1)
    ) * (0.35 + 0.65 * (u_build ** 1.4)) * build_env * vacuum_gate

    left += drone_sub + organ_l
    right += drone_sub + organ_r

    # Layer 2: Rising shadow flame whoosh & stereo electric crackle
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    sos_flame_lo = signal.butter(3, [140, 680], btype="bandpass", fs=sr, output="sos")
    sos_flame_hi = signal.butter(3, [700, 2900], btype="bandpass", fs=sr, output="sos")
    flame_lo = signal.sosfilt(sos_flame_lo, noise).astype(np.float32)
    flame_hi = signal.sosfilt(sos_flame_hi, noise).astype(np.float32)

    whoosh_env = np.clip((t - 0.18) / 0.45, 0.0, 1.0) * (0.28 + 0.72 * (u_build ** 2.0)) * vacuum_gate
    flame_sig = (flame_lo * (0.75 - 0.35 * u_build) + flame_hi * (0.20 + 0.95 * (u_build ** 1.7))) * whoosh_env * 0.22
    pan_lfo = 0.22 * np.sin(2.0 * np.pi * 1.8 * t)
    left += flame_sig * (1.0 + pan_lfo)
    right += flame_sig * (1.0 - pan_lfo)

    # High-voltage cobalt-violet lightning crackles (1.10s -> 2.28s)
    sos_crackle = signal.butter(3, [2400, 9800], btype="bandpass", fs=sr, output="sos")
    crackle_band = signal.sosfilt(sos_crackle, noise).astype(np.float32)
    crackle_l = np.zeros(n, dtype=np.float32)
    crackle_r = np.zeros(n, dtype=np.float32)
    for idx, pulse_s in enumerate(np.linspace(1.12, 2.27, 16)):
        dt_p = np.abs(t - pulse_s)
        env_p = np.exp(-dt_p * 125.0) * rng.uniform(0.45, 1.05)
        if idx % 2 == 0:
            crackle_l += env_p * 1.15
            crackle_r += env_p * 0.75
        else:
            crackle_l += env_p * 0.75
            crackle_r += env_p * 1.15
    left += crackle_band * np.clip(crackle_l, 0.0, 1.3) * 0.14 * vacuum_gate
    right += crackle_band * np.clip(crackle_r, 0.0, 1.3) * 0.14 * vacuum_gate

    # Layer 3: Sub-bass Monarch eruption at 2360ms
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 34.0 + 130.0 * np.exp(-dt_b * 10.2)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.90 * np.tanh(1.95 * np.sin(b_phase)) * np.exp(-dt_b * 2.55) * b_on

    sos_tear = signal.butter(3, [320, 6800], btype="bandpass", fs=sr, output="sos")
    air_tear = signal.sosfilt(sos_tear, noise).astype(np.float32) * 0.36 * np.exp(-dt_b * 4.8) * b_on
    left += sub_boom + air_tear * 0.94
    right += sub_boom + air_tear * 1.06

    # Layer 4: Crystalline victory chord blooming at 2440ms (E-major-9th + cathedral shimmer)
    dt_c = np.clip(t - chord_start_s, 0.0, None)
    c_on = (t >= chord_start_s).astype(np.float32)
    attack = np.clip(dt_c / 0.040, 0.0, 1.0)
    # E5 (659.25), B5 (987.77), D#6 (1244.51), F#6 (1479.98), soft E4 (329.63) warm body
    chord_l = (
        0.10 * np.sin(2.0 * np.pi * 329.63 * dt_c)
        + 0.13 * np.sin(2.0 * np.pi * 659.25 * dt_c)
        + 0.10 * np.sin(2.0 * np.pi * 987.77 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 1244.51 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1479.98 * dt_c)
    ) * attack * np.exp(-dt_c * 1.65) * c_on
    chord_r = (
        0.10 * np.sin(2.0 * np.pi * 330.35 * dt_c)
        + 0.13 * np.sin(2.0 * np.pi * 660.60 * dt_c)
        + 0.10 * np.sin(2.0 * np.pi * 989.20 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 1246.30 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1482.10 * dt_c)
    ) * attack * np.exp(-dt_c * 1.65) * c_on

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
    sheet = Image.new("RGB", (cols * tw, rows * th), (6, 8, 16))
    draw = ImageDraw.Draw(sheet)
    labels = [
        "Cathedral Awakening",
        "Shadow Vortex",
        "Monarch Pillar",
        "Impact Frame",
        "Whiteout / Reveal",
        "Sanctuary Aftermath",
    ]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 245, r * th + 30], fill=(6, 8, 16))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(235, 244, 255))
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

    # Precompute normalized aspect-corrected grids: gx in [-1, 1], gy in [-aspect, aspect]
    aspect = h / float(w)
    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)
    ys = np.linspace(-aspect, aspect, h, dtype=np.float32)
    gx, gy = np.meshgrid(xs, ys)
    gr = np.sqrt(gx * gx + gy * gy)
    gtheta = np.arctan2(gy, gx)
    yn = (gy / aspect + 1.0) * 0.5  # [0, 1] top -> bottom

    # Precompute tileable shadow-flame noise textures
    noise_a = make_tileable_fbm(h, w, seed=CONFIG["seed"] + 11, octaves=4, base=6)
    noise_b = make_tileable_fbm(h, w, seed=CONFIG["seed"] + 23, octaves=4, base=10)

    # Deterministic particle banks
    rng = np.random.default_rng(CONFIG["seed"])
    n_embers = 140
    emb_x0 = rng.uniform(0.0, w, n_embers)
    emb_y0 = rng.uniform(h * 0.55, h * 1.05, n_embers)
    emb_vy = rng.uniform(85.0, 240.0, n_embers) * (h / 720.0)
    emb_phase = rng.uniform(0.0, 2.0 * math.pi, n_embers)
    emb_is_cyan = rng.random(n_embers) < 0.55

    n_vortex = 150
    v_ang = rng.uniform(0.0, 2.0 * math.pi, n_vortex)
    v_rad0 = rng.uniform(0.28, 1.12, n_vortex)
    v_spd = rng.uniform(0.50, 1.30, n_vortex)
    v_is_cyan = rng.random(n_vortex) < 0.52

    # Slow rising cyan-violet aftermath shadow wisps
    n_wisps = 85
    wisp_x0 = rng.uniform(0.0, w, n_wisps)
    wisp_y0 = rng.uniform(0.0, h, n_wisps)
    wisp_vy = rng.uniform(-34.0, -10.0, n_wisps) * (h / 720.0)
    wisp_amp = rng.uniform(6.0, 22.0, n_wisps) * (w / 1280.0)
    wisp_freq = rng.uniform(1.2, 3.0, n_wisps)
    wisp_ph = rng.uniform(0.0, 2.0 * math.pi, n_wisps)
    wisp_sz = rng.integers(1, 4, n_wisps)
    wisp_hue = rng.random(n_wisps)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_arise_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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
                # ── BEATS 1–3: CATHEDRAL FLAMES -> SHADOW VORTEX & PILLAR -> IMPACT -> WHITEOUT ──
                u_build = clamp01(t_ms / 2250.0)
                vortex_u = smoothstep(1120.0, 2240.0, t_ms)
                pillar_u = smoothstep(1380.0, 2260.0, t_ms)
                surge_u = smoothstep(2220.0, 2375.0, t_ms)

                zoom = 1.00 + 0.07 * smoothstep(0.0, 1150.0, t_ms) + 0.17 * (smoothstep(1150.0, 2350.0, t_ms) ** 2.0)
                roll_deg = 1.35 * math.sin(t_s * 1.7) * (1.0 - 0.55 * vortex_u)

                shake_amp = (1.1 + 7.8 * (smoothstep(1150.0, 2350.0, t_ms) ** 1.9)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 118.0)
                shake_y = shake_amp * math.cos(t_s * 142.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Upward heat/void warp + inward abyssal vortex distortion via cv2.remap
                if vortex_u > 0.01:
                    frame = apply_upward_void_warp(
                        frame, gx, gy,
                        vortex_strength=0.40 * vortex_u,
                        upward_heat=0.95 * pillar_u + 0.45 * surge_u,
                        t_s=t_s,
                    )

                # Darken outer gothic vignette to heighten electric cobalt-violet contrast
                vig = 1.0 - 0.34 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Animated scrolling noise for shadow flames
                sy1 = int((t_s * 190.0 * (h / 720.0))) % h
                sx1 = int((math.sin(t_s * 2.1) * 28.0 * (w / 1280.0))) % w
                sy2 = int((t_s * 340.0 * (h / 720.0))) % h
                sx2 = int((-t_s * 42.0 * (w / 1280.0))) % w
                n1 = np.roll(np.roll(noise_a, -sy1, axis=0), sx1, axis=1)
                n2 = np.roll(np.roll(noise_b, -sy2, axis=0), sx2, axis=1)
                flame_tex = 0.62 * n1 + 0.38 * n2

                # BEAT 1 & 2: Rising electric cobalt-violet shadow flames along the cathedral floor
                flame_intro = smoothstep(30.0, 480.0, t_ms)
                floor_height = 0.34 + 0.14 * smoothstep(200.0, 1450.0, t_ms)
                # Center aisle flames lick higher as vortex pulls them inward
                center_lift = 0.16 * np.exp(-((gx / 0.42) ** 2)) * (0.4 + 0.6 * vortex_u)
                h_mask = np.clip((yn - (1.0 - floor_height - center_lift)) / np.maximum(0.08, floor_height + center_lift), 0.0, 1.0)
                tongue = np.clip(h_mask * 1.45 - (1.0 - flame_tex) * 0.92, 0.0, 1.0)
                # Shadow Monarch signature: dark obsidian-ink outer flame silhouette + electric cobalt-violet fire
                dark_smoke = np.clip((tongue - 0.05) * 2.2, 0.0, 1.0) * (1.0 - np.clip((tongue - 0.35) * 2.5, 0.0, 1.0))
                frame *= (1.0 - 0.52 * dark_smoke * flame_intro)[:, :, None]

                violet_body = np.clip((tongue - 0.16) * 2.1, 0.0, 1.0) ** 1.35 * flame_intro
                cobalt_core = np.clip((tongue - 0.48) * 2.6, 0.0, 1.0) ** 1.55 * flame_intro
                hot_rim = np.clip((tongue - 0.78) * 3.5, 0.0, 1.0) * flame_intro

                frame[:, :, 0] += violet_body * 0.44 + cobalt_core * 0.10 + hot_rim * 0.52
                frame[:, :, 1] += violet_body * 0.12 + cobalt_core * 0.62 + hot_rim * 0.95
                frame[:, :, 2] += violet_body * 1.28 + cobalt_core * 1.55 + hot_rim * 1.45

                # BEAT 2: Abyssal Shadow Vortex Core (1.10s -> 2.35s)
                if vortex_u > 0.01:
                    vx = gx
                    vy = gy - 0.04
                    vr = np.sqrt(vx * vx + vy * vy) + 1e-5
                    vang = np.arctan2(vy, vx)
                    spiral = 0.5 + 0.5 * np.sin(vang * 6.0 - vr * 20.0 + t_s * 14.0)
                    v_ring_r = 0.30 - 0.12 * vortex_u
                    v_ring = np.exp(-(((vr - v_ring_r) / 0.085) ** 2)) * (0.35 + 0.65 * spiral) * vortex_u
                    # Dark abyssal shadow eye pulling light inward before pillar eruption
                    void_hole = np.exp(-((vr / (0.16 + 0.04 * (1.0 - pillar_u))) ** 3.0)) * vortex_u * (1.0 - 0.70 * pillar_u)
                    frame *= (1.0 - 0.88 * void_hole)[:, :, None]
                    # Luminous electric indigo-cyan vortex rim
                    frame[:, :, 0] += v_ring * 0.58
                    frame[:, :, 1] += v_ring * 0.72
                    frame[:, :, 2] += v_ring * 1.85

                # BEAT 2 & 3: Towering Electric Indigo-Cyan Monarch Pillar Eruption (1.38s -> 2.40s)
                if pillar_u > 0.01:
                    # Pillar rises rapidly from floor (yn=1.0) to top (yn=0.0) between 1420ms and 1780ms
                    rise_front = 1.0 - smoothstep(1420.0, 1780.0, t_ms) * 1.15
                    rise_mask = np_smoothstep(rise_front - 0.12, rise_front + 0.08, yn)
                    # Undulating pillar width with turbulent plasma edges
                    base_w = 0.050 + 0.130 * (pillar_u ** 1.35) + 0.32 * (surge_u ** 1.9)
                    wobble = (flame_tex - 0.5) * (0.085 + 0.050 * pillar_u)
                    dist_p = np.abs(gx + wobble * 0.50)

                    # Dark obsidian shadow-flame outer cloak framing the electric pillar
                    cloak = np.exp(-(((dist_p - base_w * 1.38) / max(0.03, base_w * 0.52)) ** 2)) * rise_mask * pillar_u
                    frame *= (1.0 - 0.65 * cloak)[:, :, None]

                    # Outer electric violet-indigo corona
                    p_outer = np.exp(-((dist_p / (base_w * 2.20)) ** 2)) * rise_mask * (0.72 + 0.90 * pillar_u + 1.3 * surge_u)
                    # Crisp cel indigo-cyan mid plasma
                    p_mid = np.exp(-((dist_p / (base_w * 0.98)) ** 3.6)) * rise_mask * (1.05 + 1.15 * pillar_u + 1.7 * surge_u)
                    # Blinding cyan-white inner core beam
                    p_core = np.exp(-((dist_p / (base_w * 0.34)) ** 3.2)) * rise_mask * (1.45 + 1.65 * pillar_u + 2.6 * surge_u)

                    # Vertical plasma streaks inside the pillar
                    streak = 0.65 + 0.68 * flame_tex
                    frame[:, :, 0] += (p_outer * 0.48 + p_mid * 0.22) * streak + p_core * 0.85
                    frame[:, :, 1] += (p_outer * 0.22 + p_mid * 0.84) * streak + p_core * 1.38
                    frame[:, :, 2] += (p_outer * 1.48 + p_mid * 1.68) * streak + p_core * 1.85

                    # Ascending shockwave rings climbing up the pillar
                    for r_idx in range(3):
                        r_cy = ((0.65 - (t_s - 1.35) * 1.35 + r_idx * 0.42) % 1.35) - 0.65
                        ring_y = np.exp(-(((gy - r_cy) / 0.028) ** 2)) * np.exp(-((gx / (base_w * 2.3)) ** 2))
                        ring_val = ring_y * rise_mask * pillar_u * 1.35
                        frame[:, :, 0] += ring_val * 0.55
                        frame[:, :, 1] += ring_val * 0.95
                        frame[:, :, 2] += ring_val * 1.85

                    # Horizontal anamorphic cyan-violet flare intensifying toward whiteout
                    flare_amp = 0.55 * pillar_u + 2.2 * surge_u
                    h_flare = np.exp(-(((gy - 0.02) / (0.022 + 0.05 * surge_u)) ** 2)) * np.exp(-((gx / 0.95) ** 2)) * flare_amp
                    frame[:, :, 0] += h_flare * 0.48
                    frame[:, :, 1] += h_flare * 0.92
                    frame[:, :, 2] += h_flare * 1.65

                # Additive FX layer: rising floor embers + inward vortex streaks + jagged cobalt-violet lightning
                fx_layer = np.zeros_like(frame)

                # Rising cobalt-violet embers from the cathedral floor
                for i in range(n_embers):
                    ey = (emb_y0[i] - t_s * emb_vy[i] * (0.7 + 0.9 * pillar_u)) % (h * 1.05)
                    ex = (emb_x0[i] + math.sin(t_s * 3.8 + emb_phase[i]) * 18.0 * (w / 1280.0)) % w
                    col = (0.28, 0.95, 1.65) if emb_is_cyan[i] else (0.85, 0.32, 1.60)
                    cv2.line(
                        fx_layer,
                        (int(ex), int(ey)),
                        (int(ex), int(ey + (6 + 10 * pillar_u) * (h / 720.0))),
                        col,
                        1,
                        cv2.LINE_AA,
                    )

                # Inward swirling shadow-vortex streaks (1.05s -> 2.34s)
                if vortex_u > 0.05:
                    for i in range(n_vortex):
                        rad = (v_rad0[i] - t_s * v_spd[i] * (0.35 + 0.95 * vortex_u)) % 1.05
                        if rad < 0.05:
                            continue
                        a_p = v_ang[i] + t_s * (1.4 + 3.0 * vortex_u)
                        px = int(round((0.5 + 0.5 * rad * math.cos(a_p)) * w))
                        py = int(round((0.54 + 0.5 * (rad * math.sin(a_p) / aspect)) * h))
                        px2 = int(round((0.5 + 0.5 * (rad + 0.042) * math.cos(a_p - 0.08)) * w))
                        py2 = int(round((0.54 + 0.5 * ((rad + 0.042) * math.sin(a_p - 0.08) / aspect)) * h))
                        if 0 <= px < w and 0 <= py < h:
                            col = (0.25, 0.92, 1.60) if v_is_cyan[i] else (0.78, 0.28, 1.55)
                            cv2.line(fx_layer, (px, py), (px2, py2), col, 1, cv2.LINE_AA)

                # Jagged cobalt-violet & electric-cyan anime lightning on twos (1.15s -> 2.33s)
                if 1150.0 <= t_ms <= 2335.0:
                    step_seed = CONFIG["seed"] + (f // 2) * 37
                    bolt_rng = np.random.default_rng(step_seed)
                    n_bolts = 4 if t_ms < 1800.0 else 7
                    cx_px = w * 0.5
                    for b_i in range(n_bolts):
                        if b_i % 2 == 0:
                            # Vertical pillar-hugging lightning arcing floor to ceiling
                            y0_b = h * bolt_rng.uniform(0.75, 1.0)
                            y1_b = h * bolt_rng.uniform(0.0, 0.35)
                            x0_b = cx_px + bolt_rng.uniform(-0.14, 0.14) * w
                            x1_b = cx_px + bolt_rng.uniform(-0.22, 0.22) * w
                            b_col = (0.22, 0.88, 1.75)
                        else:
                            # Branching monarch lightning lashing outward from pillar to cathedral walls
                            y0_b = h * bolt_rng.uniform(0.25, 0.78)
                            side = -1.0 if bolt_rng.random() < 0.5 else 1.0
                            x0_b = cx_px + side * bolt_rng.uniform(0.02, 0.09) * w
                            x1_b = cx_px + side * bolt_rng.uniform(0.28, 0.52) * w
                            y1_b = y0_b + bolt_rng.uniform(-0.28, 0.22) * h
                            b_col = (0.72, 0.28, 1.65)
                        draw_lightning_bolt(
                            fx_layer,
                            (x0_b, y0_b),
                            (x1_b, y1_b),
                            b_col,
                            bolt_rng,
                            displacement=28.0 * (w / 1280.0),
                            thickness=max(1, int(round(1.6 * w / 1280.0))),
                            depth=4,
                        )

                # Peripheral vertical & radial anime speed lines (1520ms -> 2335ms)
                sl_u = smoothstep(1520.0, 2320.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 19)
                    for _ in range(int(38 * sl_u)):
                        sx_l = int(sl_rng.uniform(0.0, 1.0) * w)
                        # Concentrate speed lines on left & right margins outside central pillar
                        if abs(sx_l - w * 0.5) < w * 0.18:
                            continue
                        sy_l = int(sl_rng.uniform(0.0, 1.0) * h)
                        slen = int(sl_rng.uniform(60, 180) * (h / 720.0))
                        cv2.line(
                            fx_layer,
                            (sx_l, sy_l),
                            (sx_l, sy_l - slen),
                            (0.42 * sl_u, 0.78 * sl_u, 1.38 * sl_u),
                            1,
                            cv2.LINE_AA,
                        )

                frame += fx_layer

                # ── BEAT 3: 2-FRAME STARK COBALT/BLACK/WHITE SHOUGEKI-E IMPACT FRAME (2333ms..2370ms) ──
                if 2332.0 <= t_ms <= 2372.0:
                    # Dramatic high-contrast anime shougeki-e: jet-black pillar core + razor radial burst + cobalt-cyan rim
                    rays = np.sin(gtheta * 36.0 + 0.35) * 0.5 + 0.5
                    jagged_edge = 0.19 + 0.045 * np.sin(gy * 28.0 + 1.1) + 0.03 * np.cos(gy * 54.0)
                    in_pillar = np.abs(gx) < jagged_edge
                    in_rays = (gr > 0.24) & (rays > 0.62) & (np.abs(gx) > jagged_edge * 1.15)
                    # White field with stark black monarch pillar silhouette + black radial impact lines
                    ink = np.where(in_pillar | in_rays, 0.04, 1.0).astype(np.float32)
                    # Crisp white-hot lightning fracture down the dead center of the black pillar
                    fracture = np.abs(gx - 0.025 * np.sin(gy * 32.0)) < 0.018
                    ink = np.where(fracture, 1.0, ink)
                    # Invert on second impact frame for classic 2-frame anime strobe
                    if t_ms > 2352.0:
                        ink = 1.0 - ink * 0.94
                    frame = np.stack([ink * 1.18, ink * 1.32, ink * 1.62], axis=2)
                    # Electric cobalt-blue & cyan monarch silhouette rim
                    rim_p = np.exp(-(((np.abs(gx) - jagged_edge) / 0.024) ** 2))
                    ring_burst = np.exp(-(((gr - 0.44) / 0.020) ** 2))
                    frame[:, :, 0] += rim_p * 0.28 + ring_burst * 0.35
                    frame[:, :, 1] += rim_p * 0.95 + ring_burst * 0.72
                    frame[:, :, 2] += rim_p * 2.45 + ring_burst * 2.20
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.35), 7.5 * (w / 1280.0))
                else:
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.58 + 0.35 * pillar_u)
                    # Blinding whiteout ramp at 2372ms -> 2400ms
                    white_u = smoothstep(2370.0, 2398.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 6.5 * (white_u ** 1.25)
                    rgb = filmic_tonemap(frame, exposure=1.16)
                    ca_shift = (3.2 * pillar_u + 5.8 * surge_u) * (w / 1280.0)
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 4: CALM DARK OBSIDIAN-INDIGO STARRY SANCTUARY AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.2)
                shk = 4.8 * math.exp(-dt_after * 12.5) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 92.0)
                sy = shk * math.cos(dt_after * 108.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Calm uncluttered dark center (30-42% luminance) so SchoolJudge's AC UI pops
                center_calm = 0.44 + 0.56 * np.clip(gr / 0.78, 0.0, 1.0) ** 1.5
                frame *= center_calm[:, :, None]
                # Soften bright eclipse diamond-ring flare near upper-center so AC text has high contrast
                flare_damp = 1.0 - 0.45 * np.exp(-(((gx - 0.08) / 0.22) ** 2 + ((gy + 0.26) / 0.22) ** 2))
                frame *= flare_damp[:, :, None]

                # Slow rising cyan-violet shadow wisps drifting gently upward around the perimeter
                wisp_layer = np.zeros_like(frame)
                for i in range(n_wisps):
                    wy = (wisp_y0[i] + wisp_vy[i] * dt_after) % h
                    wx = (wisp_x0[i] + math.sin(dt_after * wisp_freq[i] + wisp_ph[i]) * wisp_amp[i]) % w
                    nx = (wx / w - 0.5) * 2.0
                    ny = (wy / h - 0.5) * 2.0
                    edge_boost = 0.30 + 0.70 * clamp01(math.hypot(nx, ny) / 0.88)
                    col = (
                        (0.28 * edge_boost, 0.88 * edge_boost, 1.38 * edge_boost)
                        if wisp_hue[i] < 0.55
                        else (0.68 * edge_boost, 0.38 * edge_boost, 1.38 * edge_boost)
                    )
                    # Draw short soft rising shadow-wisp tail
                    wx_prev = wx - math.cos(dt_after * wisp_freq[i] + wisp_ph[i]) * 2.5 * (w / 1280.0)
                    wy_prev = wy + (8.0 + wisp_sz[i] * 3.0) * (h / 720.0)
                    cv2.line(wisp_layer, (int(wx), int(wy)), (int(wx_prev), int(wy_prev)), col, int(wisp_sz[i]), cv2.LINE_AA)

                frame += cv2.GaussianBlur(wisp_layer, (0, 0), sigmaX=1.8, sigmaY=1.8)

                # Residual whiteout tail (first 150ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.15, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.88) + 4.8 * (tail_white ** 1.5)

                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.34)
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
