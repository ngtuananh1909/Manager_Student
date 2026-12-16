"""
Egoist Overdrive (`ac_anime_bluelock_egoist`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_egoist_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_egoist_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "egoist",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,
    "sample_rate": 48000,
    "seed": 202619,
    "plate_opening": "src/assets/anime-scenes/bluelock-stadium.jpg",
    "plate_aftermath": "src/assets/anime-scenes/expert-azure-sanctuary.jpg",
    "output_mp4": "public/cutscenes/egoist.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/egoist/contact_sheet.png",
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
    arr[:, :, 0] = 0.02 + 0.03 * y
    arr[:, :, 1] = 0.06 + 0.08 * (1.0 - y)
    arr[:, :, 2] = 0.16 + 0.14 * (1.0 - y)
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


def apply_zoom_punch_warp(
    img: np.ndarray,
    grid_x: np.ndarray,
    grid_y: np.ndarray,
    punch: float,
    ring_r: float,
) -> np.ndarray:
    """Explosive azure overdrive zoom-punch & shockwave ripple warp via cv2.remap."""
    if abs(punch) <= 1e-4:
        return img
    h, w = img.shape[:2]
    r = np.sqrt(grid_x * grid_x + grid_y * grid_y) + 1e-5
    # Barrel zoom-punch + traveling shockwave ring displacement
    barrel = punch * 0.24 * (r ** 1.6)
    shock = punch * 0.16 * np.exp(-(((r - ring_r) / 0.10) ** 2))
    scale = 1.0 - barrel - shock
    nx = grid_x * scale
    ny = grid_y * scale
    map_x = ((nx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ny * (w / float(h)) + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def make_puzzle_piece_contour() -> np.ndarray:
    """Stylized interlocking jigsaw puzzle-piece silhouette in local [-1, 1] space."""
    pts = [
        (-0.85, -0.85),
        (-0.28, -0.85), (-0.22, -1.16), (0.0, -1.24), (0.22, -1.16), (0.28, -0.85),
        (0.85, -0.85),
        (0.85, -0.28), (1.16, -0.22), (1.24, 0.0), (1.16, 0.22), (0.85, 0.28),
        (0.85, 0.85),
        (0.28, 0.85), (0.22, 0.58), (0.0, 0.50), (-0.22, 0.58), (-0.28, 0.85),
        (-0.85, 0.85),
        (-0.85, 0.28), (-0.58, 0.22), (-0.50, 0.0), (-0.58, -0.22), (-0.85, -0.28),
    ]
    return np.array(pts, dtype=np.float32)


PUZZLE_CONTOUR = make_puzzle_piece_contour()


def draw_puzzle_shard(
    fill_layer: np.ndarray,
    glow_layer: np.ndarray,
    cx_px: float,
    cy_px: float,
    size_px: float,
    rot_rad: float,
    tilt: float,
    intensity: float,
    w: int,
    h: int,
) -> None:
    """Draw a glowing electric-cyan Blue-Lock-style puzzle-piece shard."""
    if intensity <= 1e-3 or size_px < 2.0:
        return
    c, s = math.cos(rot_rad), math.sin(rot_rad)
    xs = PUZZLE_CONTOUR[:, 0] * size_px
    ys = PUZZLE_CONTOUR[:, 1] * size_px * (0.58 + 0.42 * abs(math.cos(tilt)))
    rx = xs * c - ys * s + cx_px
    ry = xs * s + ys * c + cy_px
    poly = np.stack([rx, ry], axis=1).astype(np.int32)

    # Translucent dark-cobalt core fill + bright electric cyan rim
    cv2.fillPoly(fill_layer, [poly], (0.06 * intensity, 0.28 * intensity, 0.65 * intensity), lineType=cv2.LINE_AA)
    cv2.polylines(
        glow_layer,
        [poly],
        True,
        (0.18 * intensity, 1.15 * intensity, 1.85 * intensity),
        thickness=max(2, int(round(2.4 * w / 1280.0))),
        lineType=cv2.LINE_AA,
    )
    cv2.polylines(
        glow_layer,
        [poly],
        True,
        (1.65 * intensity, 2.15 * intensity, 2.40 * intensity),
        thickness=max(1, int(round(1.0 * w / 1280.0))),
        lineType=cv2.LINE_AA,
    )


def add_overdrive_shockwave(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    gr: np.ndarray,
    gtheta: np.ndarray,
    drive_u: float,
    det_u: float,
    t_s: float,
) -> None:
    """Explosive azure overdrive core + shockwave rings + anamorphic flare."""
    if drive_u <= 1e-4:
        return
    core_r = 0.06 + 0.19 * (drive_u ** 1.15) + 0.64 * (det_u ** 2.0)
    corona = np.exp(-((gr / (core_r * 2.6)) ** 2)) * (1.05 * drive_u + 1.8 * det_u)
    mid = np.exp(-((gr / (core_r * 1.08)) ** 3.6)) * (1.75 * drive_u + 2.2 * det_u)
    core = np.exp(-((gr / (core_r * 0.48)) ** 2.8)) * (3.1 * drive_u + 4.2 * det_u)

    # Electric jagged radial bursts
    spikes = (0.5 + 0.5 * np.sin(gtheta * 18.0 - t_s * 9.0) * np.cos(gtheta * 7.0 + t_s * 5.0)) ** 3.5
    spike_mask = spikes * np.exp(-((gr / (0.62 + 0.35 * drive_u)) ** 1.5)) * (0.95 * drive_u + 1.1 * det_u)

    # Wide electric-cyan horizontal anamorphic lens flare
    h_flare = np.exp(-((gy / max(0.015, core_r * 0.20)) ** 2)) * np.exp(-((gx / 1.25) ** 2)) * (1.35 * drive_u + 2.4 * det_u)

    buf[:, :, 0] += corona * 0.08 + mid * 0.22 + core * 0.95 + spike_mask * 0.25 + h_flare * 0.35
    buf[:, :, 1] += corona * 0.62 + mid * 1.10 + core * 1.12 + spike_mask * 0.95 + h_flare * 1.20
    buf[:, :, 2] += corona * 1.55 + mid * 1.75 + core * 1.25 + spike_mask * 1.65 + h_flare * 1.75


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
        disp *= 0.56
    arr = np.array([(int(round(x)), int(round(y))) for x, y in pts], dtype=np.int32)
    cv2.polylines(layer, [arr], False, color_rgb, thickness=max(2, thickness * 2), lineType=cv2.LINE_AA)
    cv2.polylines(layer, [arr], False, (2.1, 2.35, 2.55), thickness=max(1, thickness), lineType=cv2.LINE_AA)


def add_multipass_bloom(linear_rgb: np.ndarray, threshold: float = 0.62, strength: float = 0.60) -> np.ndarray:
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


def filmic_tonemap(linear_rgb: np.ndarray, exposure: float = 1.16) -> np.ndarray:
    mapped = 1.0 - np.exp(-np.clip(linear_rgb, 0.0, None) * exposure)
    mapped = np.power(np.clip(mapped, 0.0, 1.0), 1.0 / 1.12)
    return np.clip(mapped * 255.0, 0, 255).astype(np.uint8)


def synthesize_egoist_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer 48kHz stereo SFX for Egoist Overdrive:
      1) Stadium bass pulse (0..2300ms)
      2) Electric turbo whine & crackle (350..2300ms)
      3) 60ms vacuum drop (2300-2360ms) -> Overdrive impact boom (2360ms)
      4) Crisp AC chord (2440ms) + 250ms tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 88)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    vacuum_start_s = 2.300
    detonate_s = 2.360
    chord_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)
    vac_edge = np.clip((vacuum_start_s - t) / 0.008, 0.0, 1.0)
    pre_gate = np.where(t < vacuum_start_s, 0.04 + 0.96 * vac_edge, vacuum_gate).astype(np.float32)

    # Layer 1: Accelerating stadium bass pulse + sub rumble
    pulse_times = [0.05, 0.48, 0.88, 1.22, 1.50, 1.74, 1.94, 2.11, 2.23]
    for pt in pulse_times:
        dt = np.clip(t - pt, 0.0, None)
        on = (t >= pt).astype(np.float32)
        pf = 44.0 + 72.0 * np.exp(-dt * 24.0)
        p_ph = 2.0 * np.pi * np.cumsum(pf * on) / sr
        thump = 0.34 * np.tanh(1.5 * np.sin(p_ph)) * np.exp(-dt * 9.5) * on * pre_gate
        left += thump
        right += thump

    rumble = 0.16 * np.sin(2.0 * np.pi * (46.0 + 18.0 * np.clip(t / 2.3, 0.0, 1.0)) * t) * np.clip(t / 0.25, 0.0, 1.0) * pre_gate
    left += rumble
    right += rumble

    # Layer 2: Electric turbo whine & high-voltage crackle
    u_wh = np.clip((t - 0.30) / (vacuum_start_s - 0.30), 0.0, 1.0)
    wh_env = np.clip((t - 0.30) / 0.20, 0.0, 1.0) * (0.20 + 0.80 * (u_wh ** 2.0)) * pre_gate
    f_wh1 = 180.0 + 1250.0 * (u_wh ** 2.5)
    f_wh2 = 270.0 + 1875.0 * (u_wh ** 2.5)
    ph_wh1 = 2.0 * np.pi * np.cumsum(f_wh1) / sr
    ph_wh2 = 2.0 * np.pi * np.cumsum(f_wh2) / sr
    whine_l = (0.14 * np.tanh(1.4 * np.sin(ph_wh1)) + 0.07 * np.sin(ph_wh2)) * wh_env
    whine_r = (0.14 * np.tanh(1.4 * np.sin(ph_wh1 * 1.004)) + 0.07 * np.sin(ph_wh2 + 0.5)) * wh_env
    left += whine_l
    right += whine_r

    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    sos_crackle = signal.butter(3, [2400, 10200], btype="bandpass", fs=sr, output="sos")
    crackle_band = signal.sosfilt(sos_crackle, noise).astype(np.float32)
    crackle_env = np.zeros(n, dtype=np.float32)
    for pulse_s in np.linspace(0.95, 2.26, 16):
        dt_p = np.abs(t - pulse_s)
        crackle_env += np.exp(-dt_p * 115.0) * rng.uniform(0.5, 1.0)
    crackle = crackle_band * np.clip(crackle_env, 0.0, 1.25) * 0.16 * pre_gate
    left += crackle * 0.88
    right += crackle * 1.12

    # Layer 3: Overdrive impact boom at 2360ms (after 60ms vacuum drop 2300-2360ms)
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 34.0 + 165.0 * np.exp(-dt_b * 12.5)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.88 * np.tanh(1.9 * np.sin(b_phase)) * np.exp(-dt_b * 2.9) * b_on

    sos_crack = signal.butter(3, [450, 7800], btype="bandpass", fs=sr, output="sos")
    shock_crack = signal.sosfilt(sos_crack, noise).astype(np.float32) * 0.38 * np.exp(-dt_b * 5.6) * b_on
    left += sub_boom + shock_crack * 0.94
    right += sub_boom + shock_crack * 1.06

    # Layer 4: Crisp AC chord blooming at 2440ms (C5, G5, B5, D6, E6)
    dt_c = np.clip(t - chord_s, 0.0, None)
    c_on = (t >= chord_s).astype(np.float32)
    c_atk = np.clip(dt_c / 0.022, 0.0, 1.0)
    chord_l = (
        0.13 * np.sin(2.0 * np.pi * 523.25 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 783.99 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 987.77 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 1174.66 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1318.51 * dt_c)
    ) * c_atk * np.exp(-dt_c * 1.80) * c_on
    chord_r = (
        0.13 * np.sin(2.0 * np.pi * 524.30 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 785.20 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 989.10 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 1176.20 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1320.30 * dt_c)
    ) * c_atk * np.exp(-dt_c * 1.80) * c_on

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
    sheet = Image.new("RGB", (cols * tw, rows * th), (8, 10, 18))
    draw = ImageDraw.Draw(sheet)
    labels = ["Stadium Floodlights", "Ego Puzzle Spiral", "Azure Overdrive", "Impact Frame", "Whiteout/Reveal", "Aftermath (AC)"]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 230, r * th + 30], fill=(8, 10, 18))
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
    # 32 ego puzzle-piece shards spiraling inward
    n_puzzles = 32
    pz_ang0 = rng.uniform(0.0, 2.0 * math.pi, n_puzzles)
    pz_rad0 = rng.uniform(0.42, 1.08, n_puzzles)
    pz_size = rng.uniform(14.0, 32.0, n_puzzles)
    pz_spin = rng.uniform(-3.8, 3.8, n_puzzles)
    pz_tilt = rng.uniform(0.0, math.pi, n_puzzles)

    # Electric ego sparks
    n_sparks = 150
    sp_ang = rng.uniform(0.0, 2.0 * math.pi, n_sparks)
    sp_rad0 = rng.uniform(0.25, 1.12, n_sparks)
    sp_spd = rng.uniform(0.55, 1.45, n_sparks)

    # Calm aftermath motes
    n_motes = 100
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-14.0, 14.0, n_motes)
    mote_vy = rng.uniform(-24.0, -6.0, n_motes)
    mote_sz = rng.integers(1, 4, n_motes)
    mote_hue = rng.random(n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_egoist_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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
                spiral_u = smoothstep(320.0, 1850.0, t_ms)
                drive_u = smoothstep(1550.0, 2240.0, t_ms)
                det_u = smoothstep(2340.0, 2398.0, t_ms)

                zoom = 1.00 + 0.09 * smoothstep(0.0, 1200.0, t_ms) + 0.22 * (smoothstep(1200.0, 2335.0, t_ms) ** 2.0)
                roll_deg = -1.8 * math.sin(t_s * 2.1) * (1.0 - 0.5 * drive_u)

                shake_amp = (1.0 + 9.2 * (smoothstep(1200.0, 2330.0, t_ms) ** 2.0)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 132.0)
                shake_y = shake_amp * math.cos(t_s * 158.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Zoom-punch shockwave warp via cv2.remap during overdrive
                if drive_u > 0.02:
                    ring_r = 0.14 + 0.78 * drive_u
                    frame = apply_zoom_punch_warp(frame, gx, gy, punch=0.85 * drive_u + 0.65 * det_u, ring_r=ring_r)

                # Volumetric blue-neon stadium floodlights sweeping from top corners
                flood_pulse = 0.55 + 0.45 * math.sin(t_s * 6.5)
                beam_l = np.exp(-(((gx + 0.55 - (gy + aspect) * 0.55) / 0.24) ** 2)) * np.clip(1.0 - (gy + aspect) * 0.75, 0.0, 1.0)
                beam_r = np.exp(-(((gx - 0.55 + (gy + aspect) * 0.55) / 0.24) ** 2)) * np.clip(1.0 - (gy + aspect) * 0.75, 0.0, 1.0)
                flood = (beam_l + beam_r) * (0.28 + 0.22 * flood_pulse) * (1.0 - 0.4 * drive_u)
                frame[:, :, 0] += flood * 0.12
                frame[:, :, 1] += flood * 0.78
                frame[:, :, 2] += flood * 1.35

                vig = 1.0 - 0.30 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Spiraling Blue-Lock electric cyan ego puzzle-piece shards
                pz_fill = np.zeros_like(frame)
                pz_glow = np.zeros_like(frame)
                pz_intro = smoothstep(140.0, 580.0, t_ms)
                pz_fade = 1.0 - smoothstep(2150.0, 2320.0, t_ms)
                if pz_intro > 0.01 and pz_fade > 0.01:
                    for i in range(n_puzzles):
                        # Spiral inward toward center, then shatter outward slightly on overdrive
                        if drive_u < 0.45:
                            rad = pz_rad0[i] * (1.0 - 0.86 * (spiral_u ** 1.45)) + 0.05
                            ang = pz_ang0[i] + 3.4 * (spiral_u ** 1.6)
                        else:
                            burst = (drive_u - 0.45) / 0.55
                            rad = 0.12 + burst * (0.85 + 0.35 * (i % 3))
                            ang = pz_ang0[i] + 3.4 + burst * 0.6
                        cx_px = (0.5 + 0.5 * rad * math.cos(ang)) * w
                        cy_px = (0.5 + 0.5 * (rad * math.sin(ang) / aspect)) * h
                        sz = pz_size[i] * (w / 1280.0) * (0.7 + 0.45 * (1.0 - rad * 0.5))
                        draw_puzzle_shard(
                            pz_fill,
                            pz_glow,
                            cx_px,
                            cy_px,
                            sz,
                            rot_rad=pz_spin[i] * t_s,
                            tilt=pz_tilt[i] + t_s * 1.8,
                            intensity=pz_intro * pz_fade * (0.95 + 0.45 * spiral_u),
                            w=w,
                            h=h,
                        )
                    frame = frame * (1.0 - np.clip(pz_fill[:, :, 2:3] * 0.55, 0.0, 0.45)) + pz_fill
                    frame += pz_glow + cv2.GaussianBlur(pz_glow, (0, 0), sigmaX=4.0, sigmaY=4.0) * 0.55

                # Explosive Azure Overdrive Shockwave
                if drive_u > 0.01:
                    add_overdrive_shockwave(frame, gx, gy, gr, gtheta, drive_u, det_u, t_s)
                    for k, delay in enumerate([0.0, 0.15]):
                        ru = smoothstep(1660.0 + delay * 1000.0, 2335.0, t_ms)
                        if ru > 0.01:
                            rr = 0.10 + 0.90 * (ru ** 1.1)
                            ring = np.exp(-(((gr - rr) / 0.022) ** 2)) * (1.45 - 0.25 * k) * drive_u
                            frame[:, :, 0] += ring * 0.18
                            frame[:, :, 1] += ring * 1.05
                            frame[:, :, 2] += ring * 1.75

                # Electric blue/white lightning + spiraling sparks + anime speed lines
                fx_layer = np.zeros_like(frame)
                for i in range(n_sparks):
                    if drive_u < 0.35:
                        rad = (sp_rad0[i] - t_s * sp_spd[i] * (0.35 + 0.85 * spiral_u)) % 1.08
                        a_p = sp_ang[i] + t_s * (1.4 + 2.8 * spiral_u)
                        dr = 0.036
                    else:
                        rad = (0.05 + (t_s - 1.55) * sp_spd[i] * (1.6 + 1.3 * drive_u) + sp_rad0[i] * 0.4) % 1.15
                        a_p = sp_ang[i]
                        dr = 0.06 + 0.06 * drive_u
                    if rad < 0.04:
                        continue
                    px = int(round((0.5 + 0.5 * rad * math.cos(a_p)) * w))
                    py = int(round((0.5 + 0.5 * (rad * math.sin(a_p) / aspect)) * h))
                    px2 = int(round((0.5 + 0.5 * (rad + dr) * math.cos(a_p)) * w))
                    py2 = int(round((0.5 + 0.5 * ((rad + dr) * math.sin(a_p) / aspect)) * h))
                    if 0 <= px < w and 0 <= py < h:
                        cv2.line(fx_layer, (px, py), (px2, py2), (0.28, 1.18, 1.85), max(1, int(round(1.5 * w / 1280.0))), cv2.LINE_AA)

                # Electric blue/white lightning bolts on twos (950ms..2312ms)
                if 950.0 <= t_ms <= 2312.0:
                    bolt_rng = np.random.default_rng(CONFIG["seed"] + (f // 2) * 41)
                    n_bolts = 4 if t_ms < 1750.0 else 8
                    cx_px, cy_px = w * 0.5, h * 0.5
                    for _ in range(n_bolts):
                        a_b = bolt_rng.uniform(0.0, 2.0 * math.pi)
                        r_end = bolt_rng.uniform(0.25, 0.60) * w
                        p_end = (cx_px + math.cos(a_b) * r_end, cy_px + math.sin(a_b) * r_end)
                        draw_lightning_bolt(
                            fx_layer,
                            (cx_px, cy_px),
                            p_end,
                            (0.18, 1.05, 1.85),
                            bolt_rng,
                            displacement=28.0 * (w / 1280.0),
                            thickness=max(1, int(round(1.6 * w / 1280.0))),
                            depth=4,
                        )

                # Peripheral anime speed lines (1500ms..2315ms)
                sl_u = smoothstep(1500.0, 2280.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 23)
                    for _ in range(int(44 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.28, 0.48) * w
                        r2 = 0.78 * w
                        p1 = (int(w * 0.5 + math.cos(a_s) * r1), int(h * 0.5 + math.sin(a_s) * r1))
                        p2 = (int(w * 0.5 + math.cos(a_s) * r2), int(h * 0.5 + math.sin(a_s) * r2))
                        cv2.line(fx_layer, p1, p2, (0.35 * sl_u, 1.05 * sl_u, 1.65 * sl_u), 1, cv2.LINE_AA)

                frame += fx_layer

                # ── 2-FRAME SHOUGEKI-E IMPACT FRAME (2315ms..2350ms) ──
                if 2315.0 <= t_ms <= 2350.0:
                    luma = 0.2126 * frame[:, :, 0] + 0.7152 * frame[:, :, 1] + 0.0722 * frame[:, :, 2]
                    rays = np.sin(gtheta * 34.0 - 0.5) * 0.5 + 0.5
                    ink = ((luma > 0.58) | ((gr < 0.30) & (rays > 0.36))).astype(np.float32)
                    if t_ms > 2332.0:
                        ink = 1.0 - ink * 0.92
                    # Stark cobalt / white / black shougeki-e impact
                    frame = np.stack([ink * 0.95, ink * 1.35, ink * 1.85], axis=2)
                    rim_mask = np.exp(-(((gr - 0.31) / 0.028) ** 2))
                    frame[:, :, 0] += rim_mask * 0.15
                    frame[:, :, 1] += rim_mask * 1.15
                    frame[:, :, 2] += rim_mask * 2.25
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.38), 8.0 * (w / 1280.0))
                else:
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.60 + 0.35 * drive_u)
                    # Seamless whiteout peaking at 2380-2400ms
                    white_u = smoothstep(2348.0, 2386.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 6.5 * (white_u ** 1.2)
                    rgb = filmic_tonemap(frame, exposure=1.18)
                    ca_shift = (3.4 * drive_u + 5.5 * det_u) * (w / 1280.0)
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 5: CALM DEEP-AZURE SANCTUARY AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.3)
                shk = 4.8 * math.exp(-dt_after * 12.5) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 98.0)
                sy = shk * math.cos(dt_after * 114.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Deep-azure sanctuary grade + dark calm center (30-42% luminance) so AC UI pops cleanly
                azure_tint = np.array([0.74, 0.86, 1.04], dtype=np.float32)[None, None, :]
                frame *= azure_tint
                center_calm = 0.60 + 0.38 * (np.clip(gr / 0.78, 0.0, 1.0) ** 1.65)
                frame *= center_calm[:, :, None]

                # Gentle drifting electric-cyan & azure motes around outer edges
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.28 + 0.72 * clamp01(math.hypot(nx, ny) / 0.85)
                    if mote_hue[i] < 0.65:
                        col = (0.20 * edge_boost, 1.05 * edge_boost, 1.65 * edge_boost)
                    else:
                        col = (0.55 * edge_boost, 0.85 * edge_boost, 1.55 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)

                # Residual whiteout tail (first 150ms after 2400ms)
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
