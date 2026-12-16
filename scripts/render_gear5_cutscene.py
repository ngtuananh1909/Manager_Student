"""
Sun God: Dawn Drums (`ac_anime_onepiece_gear5`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_gear5_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_gear5_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "gear5",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,  # Syncs with Celebration3D whiteout veil (2380-2400ms whiteout -> 2400ms AC reveal)
    "sample_rate": 48000,
    "seed": 202655,
    "plate_opening": "src/assets/anime-scenes/onepiece-dawn.jpg",
    "plate_aftermath": "src/assets/anime-scenes/master-phoenix-sky.jpg",
    "output_mp4": "public/cutscenes/gear5.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/gear5/contact_sheet.png",
    "contact_timestamps_ms": [350, 1350, 2050, 2320, 2390, 3450],
}

# "Drums of Liberation" rhythmic hit timestamps (seconds) & type:
# Pattern: DOOM - dut - da - da! accelerating into climax before 2.300s vacuum drop
DRUM_HITS: List[Tuple[float, str, float]] = [
    # Cycle 1 (anticipation)
    (0.18, "doom", 0.78),
    (0.46, "dut", 0.58),
    (0.68, "da", 0.52),
    (0.84, "da", 0.58),
    # Cycle 2 (escalation)
    (1.06, "doom", 0.92),
    (1.28, "dut", 0.70),
    (1.45, "da", 0.65),
    (1.58, "da", 0.72),
    # Cycle 3 (fast climax)
    (1.74, "doom", 1.05),
    (1.90, "dut", 0.85),
    (2.02, "da", 0.82),
    (2.12, "da", 0.90),
    (2.22, "doom", 1.15),
]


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


def smoothstep_vec(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    u = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return (u * u * (3.0 - 2.0 * u)).astype(np.float32)


def drum_pulse_envelope(t_s: float) -> Tuple[float, float]:
    """Return (instant bounce pulse [0..1], recent shockwave progress [0..1])."""
    pulse = 0.0
    wave_prog = -1.0
    for hit_t, kind, amp in DRUM_HITS:
        dt = t_s - hit_t
        if 0.0 <= dt < 0.36:
            decay = 9.5 if kind == "doom" else 14.0
            p = amp * math.exp(-dt * decay)
            if p > pulse:
                pulse = p
            if kind == "doom" and dt < 0.34:
                wave_prog = dt / 0.34
    return clamp01(pulse), wave_prog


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
    arr[:, :, 0] = 0.06 + 0.08 * (1.0 - y)
    arr[:, :, 1] = 0.09 + 0.10 * (1.0 - y)
    arr[:, :, 2] = 0.18 + 0.14 * (1.0 - y)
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


def apply_elastic_bounce_warp(
    img: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    gr: np.ndarray,
    gtheta: np.ndarray,
    bounce: float,
    t_s: float,
    center_y: float = -0.10,
) -> np.ndarray:
    """Playful cartoon/rubbery elastic radial bounce & squash-stretch warp via cv2.remap."""
    if bounce <= 1e-4:
        return img
    h, w = img.shape[:2]
    aspect = h / float(w)
    dy = gy - center_y
    r = np.sqrt(gx * gx + dy * dy) + 1e-5
    # Concentric elastic ripple + playful 4-lobe cartoon squash-stretch
    ripple = bounce * 0.095 * np.sin(r * 16.0 - t_s * 22.0) * np.exp(-((r / 0.72) ** 2))
    squash = bounce * 0.045 * np.cos(gtheta * 2.0 + t_s * 14.0) * np.exp(-((r / 0.85) ** 2))
    scale_r = 1.0 - ripple - squash
    nx = gx * scale_r
    ny = center_y + dy * scale_r

    map_x = ((nx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ny / max(aspect, 1e-5) + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def add_sun_cloud_halo(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    cy: float,
    radius: float,
    intensity: float,
    t_s: float,
    pulse: float,
) -> None:
    """Radiant white-gold Sun God cloud halo (swirling billowing hagoromo cloud ring + sun core)."""
    if intensity <= 1e-4:
        return
    dx = gx
    dy = gy - cy
    r = np.sqrt(dx * dx + dy * dy) + 1e-5
    ang = np.arctan2(dy, dx)

    # Billowing organic hagoromo cloud-ring silhouette (gentle overlapping steam/cloud puffs)
    puffs = (
        0.024 * np.sin(ang * 5.0 - t_s * 4.2)
        + 0.016 * np.cos(ang * 9.0 + t_s * 5.6)
        + 0.012 * pulse * np.sin(ang * 3.0 + t_s * 8.0)
    )
    ring_r = radius * (1.0 + 0.07 * pulse) + puffs
    cloud_ring = np.exp(-(((r - ring_r) / (0.042 + 0.014 * intensity)) ** 2)) * 0.85 * intensity
    # Soft outer golden-white sun aura
    aura = np.exp(-((r / (radius * 1.75)) ** 2)) * 0.36 * intensity
    # Crisp luminous white-gold sun core
    core = np.exp(-((r / (radius * 0.38)) ** 2.6)) * (1.25 + 0.55 * pulse) * intensity

    buf[:, :, 0] += aura * 1.32 + cloud_ring * 1.28 + core * 1.22
    buf[:, :, 1] += aura * 1.02 + cloud_ring * 1.20 + core * 1.12
    buf[:, :, 2] += aura * 0.45 + cloud_ring * 1.02 + core * 0.92

    # Playful horizontal dawn sun flare
    flare = np.exp(-((dy / (0.024 + 0.014 * pulse)) ** 2)) * np.exp(-((dx / 0.78) ** 2)) * (0.45 + 0.55 * pulse) * intensity
    buf[:, :, 0] += flare * 1.35
    buf[:, :, 1] += flare * 1.05
    buf[:, :, 2] += flare * 0.55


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
    """Playful crimson-gold Conqueror/Sun God lightning arc on additive layer."""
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
    cv2.polylines(layer, [arr], False, color_rgb, thickness=max(2, thickness * 2), lineType=cv2.LINE_AA)
    cv2.polylines(layer, [arr], False, (2.35, 2.25, 1.85), thickness=max(1, thickness), lineType=cv2.LINE_AA)


def add_multipass_bloom(linear_rgb: np.ndarray, threshold: float = 0.64, strength: float = 0.55) -> np.ndarray:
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


def synthesize_gear5_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """4-layer 48kHz stereo SFX: accelerating heartbeat taiko drums (doom-dut-da-da!) -> rising crackle/shimmer -> 60ms vacuum (2300-2360ms) -> liberating sun boom (2360ms) -> joyful major-9th AC chime (2440ms) + 250ms tail fade."""
    rng = np.random.default_rng(CONFIG["seed"] + 88)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    vacuum_start_s = 2.300
    detonate_s = 2.360
    chime_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)

    # Layer 1: Rhythmic Heartbeat Taiko Drum Pattern ("DOOM - dut - da - da!")
    sos_slap = signal.butter(3, [700, 3800], btype="bandpass", fs=sr, output="sos")
    slap_noise = signal.sosfilt(sos_slap, noise).astype(np.float32)

    drums_l = np.zeros(n, dtype=np.float32)
    drums_r = np.zeros(n, dtype=np.float32)

    for idx, (hit_t, kind, amp) in enumerate(DRUM_HITS):
        dt = np.clip(t - hit_t, 0.0, None)
        on = (t >= hit_t).astype(np.float32)
        if kind == "doom":
            f_d = 56.0 + 78.0 * np.exp(-dt * 24.0)
            ph = 2.0 * np.pi * np.cumsum(f_d * on) / sr
            body = 0.65 * np.tanh(1.6 * np.sin(ph)) * np.exp(-dt * 7.8) * on
            overtone = 0.16 * np.sin(2.0 * np.pi * 132.0 * dt) * np.exp(-dt * 18.0) * on
            slap = slap_noise * 0.18 * np.exp(-dt * 65.0) * on
            pan_l, pan_r = 1.0, 1.0
        elif kind == "dut":
            f_d = 98.0 + 95.0 * np.exp(-dt * 32.0)
            ph = 2.0 * np.pi * np.cumsum(f_d * on) / sr
            body = 0.48 * np.sin(ph) * np.exp(-dt * 12.5) * on
            overtone = 0.14 * np.sin(2.0 * np.pi * 215.0 * dt) * np.exp(-dt * 22.0) * on
            slap = slap_noise * 0.22 * np.exp(-dt * 80.0) * on
            pan_l, pan_r = 1.12, 0.88
        else:  # "da"
            base_f = 148.0 if (idx % 2 == 0) else 174.0
            f_d = base_f + 80.0 * np.exp(-dt * 38.0)
            ph = 2.0 * np.pi * np.cumsum(f_d * on) / sr
            body = 0.42 * np.sin(ph) * np.exp(-dt * 15.0) * on
            overtone = 0.12 * np.sin(2.0 * np.pi * (base_f * 1.9) * dt) * np.exp(-dt * 28.0) * on
            slap = slap_noise * 0.26 * np.exp(-dt * 90.0) * on
            pan_l, pan_r = (0.85, 1.15) if (idx % 2 == 0) else (1.15, 0.85)

        hit_sig = (body + overtone + slap) * amp
        drums_l += hit_sig * pan_l
        drums_r += hit_sig * pan_r

    left += drums_l * vacuum_gate
    right += drums_r * vacuum_gate

    # Layer 2: Rising joyful dawn energy swell + crimson-gold lightning crackle (0.80s -> 2.30s)
    u_build = np.clip(t / vacuum_start_s, 0.0, 1.0)
    swell_env = smoothstep_vec(0.65, 2.28, t) * vacuum_gate
    f_rise = 165.0 + 495.0 * (u_build ** 2.4)
    ph_rise = 2.0 * np.pi * np.cumsum(f_rise) / sr
    left += (0.11 * np.sin(ph_rise) + 0.05 * np.sin(1.5 * ph_rise)) * swell_env
    right += (0.11 * np.sin(ph_rise * 1.003) + 0.05 * np.sin(1.5 * ph_rise * 1.003)) * swell_env

    sos_crackle = signal.butter(3, [2100, 9200], btype="bandpass", fs=sr, output="sos")
    crackle_band = signal.sosfilt(sos_crackle, noise).astype(np.float32)
    crackle_env = np.zeros(n, dtype=np.float32)
    for hit_t, _, amp in DRUM_HITS:
        if hit_t >= 0.80:
            crackle_env += np.exp(-np.abs(t - hit_t) * 75.0) * amp
    crackle = crackle_band * np.clip(crackle_env, 0.0, 1.3) * 0.14 * vacuum_gate
    left += crackle * 0.92
    right += crackle * 1.08

    # Layer 3: Liberating Sun Boom at 2.360s
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 38.0 + 150.0 * np.exp(-dt_b * 10.0)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    sub_boom = 0.86 * np.tanh(1.85 * np.sin(b_phase)) * np.exp(-dt_b * 2.5) * b_on

    sos_whoosh = signal.butter(3, [320, 6000], btype="bandpass", fs=sr, output="sos")
    sun_whoosh = signal.sosfilt(sos_whoosh, noise).astype(np.float32) * 0.34 * np.exp(-dt_b * 4.8) * b_on
    left += sub_boom + sun_whoosh * 0.95
    right += sub_boom + sun_whoosh * 1.05

    # Layer 4: Joyful Major-9th AC Chime blooming at 2.440s (Gmaj9 sparkling arpeggiated bell shimmer)
    # Notes: G5 (783.99), B5 (987.77), D6 (1174.66), F#6 (1479.98), A6 (1760.00) + warm G4 root (392.00)
    notes = [
        (0.000, 392.00, 0.14),
        (0.000, 783.99, 0.13),
        (0.025, 987.77, 0.11),
        (0.050, 1174.66, 0.10),
        (0.075, 1479.98, 0.08),
        (0.105, 1760.00, 0.07),
    ]
    chime_l = np.zeros(n, dtype=np.float32)
    chime_r = np.zeros(n, dtype=np.float32)
    for delay_s, freq, gain in notes:
        dt_n = np.clip(t - (chime_s + delay_s), 0.0, None)
        n_on = (t >= chime_s + delay_s).astype(np.float32)
        env = np.clip(dt_n / 0.015, 0.0, 1.0) * np.exp(-dt_n * 1.85) * n_on
        chime_l += gain * (np.sin(2.0 * np.pi * freq * dt_n) + 0.25 * np.sin(2.0 * np.pi * freq * 2.0 * dt_n)) * env
        chime_r += gain * (np.sin(2.0 * np.pi * (freq * 1.0022) * dt_n) + 0.25 * np.sin(2.0 * np.pi * (freq * 2.004) * dt_n)) * env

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
    labels = ["Dawn Drums", "Cloud Halo", "Liberation Climax", "Impact Frame", "Whiteout", "Aftermath (AC)"]
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        tag = labels[idx] if idx < len(labels) else f"Frame {idx + 1}"
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 225, r * th + 30], fill=(8, 10, 18))
        draw.text((c * tw + 12, r * th + 12), f"{tag} · t={t_ms}ms", fill=(255, 246, 224))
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

    # Playful spiraling cloud/sun sparks during buildup
    n_sparks = 135
    sp_ang = rng.uniform(0.0, 2.0 * math.pi, n_sparks)
    sp_rad0 = rng.uniform(0.14, 0.98, n_sparks)
    sp_spd = rng.uniform(0.35, 1.05, n_sparks)
    sp_is_gold = rng.random(n_sparks) < 0.65

    # Warm dawn embers/motes for aftermath
    n_motes = 90
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-14.0, 14.0, n_motes)
    mote_vy = rng.uniform(-20.0, -5.0, n_motes)
    mote_sz = rng.integers(1, 4, n_motes)
    mote_tone = rng.random(n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_gear5_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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
                # ── BEATS 1-4: MOONLIT OCEAN -> DRUMS OF LIBERATION -> CLOUD HALO & CRIMSON-GOLD LIGHTNING -> SHOUGEKI-E -> WHITEOUT ──
                pulse, wave_prog = drum_pulse_envelope(t_s)
                halo_u = smoothstep(550.0, 2240.0, t_ms)
                climax_u = smoothstep(1450.0, 2300.0, t_ms)
                det_u = smoothstep(2335.0, 2395.0, t_ms)

                # Rubbery elastic zoom bounce synced to drumbeats
                zoom = (
                    1.02
                    + 0.06 * smoothstep(0.0, 1000.0, t_ms)
                    + 0.16 * (smoothstep(1000.0, 2320.0, t_ms) ** 1.9)
                    + 0.045 * pulse
                )
                roll_deg = 2.0 * math.sin(t_s * 3.8) * (0.4 + 0.6 * pulse)

                shake_amp = (1.0 + 4.5 * pulse + 6.5 * (climax_u ** 1.8)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 124.0)
                shake_y = shake_amp * math.cos(t_s * 142.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Center of action glides from the moon (gy=-0.26) down toward screen center (gy=-0.04)
                focus_y = -0.26 * (1.0 - smoothstep(400.0, 1700.0, t_ms)) - 0.04
                focus_px_y = (0.5 + 0.5 * (focus_y / aspect)) * h

                # Playful elastic rubbery bounce warp synced to the Drums of Liberation
                elastic_amt = (0.28 + 0.72 * halo_u) * (0.35 + 0.85 * pulse)
                if elastic_amt > 0.02:
                    frame = apply_elastic_bounce_warp(frame, gx, gy, gr, gtheta, elastic_amt, t_s, center_y=focus_y)

                # Subtle warm dawn color lift on drumbeats
                frame[:, :, 0] *= 1.0 + 0.22 * halo_u + 0.12 * pulse
                frame[:, :, 1] *= 1.0 + 0.12 * halo_u + 0.08 * pulse
                vig = 1.0 - 0.26 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Rhythmic pulsing "Drums of Liberation" shockwaves
                r_focus = np.sqrt(gx * gx + (gy - focus_y) ** 2)
                if wave_prog >= 0.0:
                    ring_r = 0.08 + 0.92 * (wave_prog ** 0.82)
                    ring_fade = (1.0 - wave_prog) ** 1.2
                    ring = np.exp(-(((r_focus - ring_r) / 0.026) ** 2)) * 1.45 * ring_fade
                    frame[:, :, 0] += ring * 1.45
                    frame[:, :, 1] += ring * 1.25
                    frame[:, :, 2] += ring * 0.85

                # Radiant white-gold cloud halo & Sun God core (kept legible until det_u whiteout)
                halo_rad = 0.16 + 0.11 * halo_u + 0.42 * (det_u ** 1.8)
                halo_int = 0.18 + 0.68 * halo_u + 0.48 * climax_u + 2.3 * det_u
                add_sun_cloud_halo(frame, gx, gy, focus_y, halo_rad, halo_int, t_s, pulse)

                # Additive FX layer: crimson-gold lightning arcs, billowing sparks, anime speed lines
                fx_layer = np.zeros_like(frame)

                # Spiraling white-gold sun sparks
                for i in range(n_sparks):
                    rad = (sp_rad0[i] + t_s * sp_spd[i] * (0.25 + 0.75 * halo_u)) % 1.08
                    if rad < 0.06:
                        continue
                    a_p = sp_ang[i] + t_s * (1.4 + 2.2 * halo_u)
                    px = int(round((0.5 + 0.5 * rad * math.cos(a_p)) * w))
                    py = int(round(focus_px_y + 0.5 * (rad * math.sin(a_p) / aspect) * h))
                    px2 = int(round((0.5 + 0.5 * (rad - 0.03) * math.cos(a_p - 0.08)) * w))
                    py2 = int(round(focus_px_y + 0.5 * ((rad - 0.03) * math.sin(a_p - 0.08) / aspect) * h))
                    if 0 <= px < w and 0 <= py < h:
                        col = (1.55, 1.22, 0.48) if sp_is_gold[i] else (1.45, 0.32, 0.38)
                        cv2.line(fx_layer, (px, py), (px2, py2), col, 1, cv2.LINE_AA)

                # Playful crimson-gold lightning arcs on twos (850ms..2295ms)
                if 850.0 <= t_ms <= 2295.0:
                    bolt_rng = np.random.default_rng(CONFIG["seed"] + (f // 2) * 41)
                    n_bolts = 4 if t_ms < 1600.0 else 7
                    cx_px, cy_px = w * 0.5, focus_px_y
                    for bi in range(n_bolts):
                        a_b = bolt_rng.uniform(0.0, 2.0 * math.pi)
                        r_end = bolt_rng.uniform(0.28, 0.58) * w
                        p_end = (cx_px + math.cos(a_b) * r_end, cy_px + math.sin(a_b) * r_end)
                        # Alternate rich crimson-red and bright sun-gold arcs
                        b_col = (1.85, 0.10, 0.18) if (bi % 2 == 0) else (1.75, 1.25, 0.22)
                        draw_lightning_bolt(
                            fx_layer,
                            (cx_px, cy_px),
                            p_end,
                            b_col,
                            bolt_rng,
                            displacement=30.0 * (w / 1280.0),
                            thickness=max(1, int(round(2.2 * w / 1280.0))),
                            depth=4,
                        )

                # Peripheral anime speed lines (1500ms..2295ms)
                sl_u = smoothstep(1500.0, 2280.0, t_ms)
                if sl_u > 0.05:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 23)
                    for _ in range(int(36 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.28, 0.46) * w
                        r2 = 0.78 * w
                        p1 = (int(w * 0.5 + math.cos(a_s) * r1), int(focus_px_y + math.sin(a_s) * r1))
                        p2 = (int(w * 0.5 + math.cos(a_s) * r2), int(focus_px_y + math.sin(a_s) * r2))
                        cv2.line(fx_layer, p1, p2, (1.35 * sl_u, 1.15 * sl_u, 0.72 * sl_u), 1, cv2.LINE_AA)

                frame += fx_layer

                # ── 2-FRAME BOLD INK-WHITE/GOLD SHOUGEKI-E IMPACT (2300ms..2338ms) ──
                if 2300.0 <= t_ms <= 2338.0:
                    # Bold manga ink-white/gold radial sunburst impact frame
                    ang_f = np.arctan2(gy - focus_y, gx)
                    rays = np.sin(ang_f * 26.0 + 0.35) * 0.5 + 0.5
                    sub_rays = np.sin(ang_f * 52.0 - 0.5) * 0.5 + 0.5
                    sun_core = r_focus < 0.18
                    sun_rays = (r_focus >= 0.18) & (rays > 0.48)
                    outer_sparks = (r_focus > 0.42) & (sub_rays > 0.65)
                    ink = (sun_core | sun_rays | outer_sparks).astype(np.float32)
                    if t_ms > 2319.0:
                        ink = 1.0 - ink * 0.96
                    frame = np.stack([ink * 2.2, ink * 2.15, ink * 2.0], axis=2)
                    # Bold golden-crimson sunburst silhouette rim
                    rim_mask = np.exp(-(((r_focus - 0.30) / 0.032) ** 2))
                    frame[:, :, 0] += rim_mask * 2.35
                    frame[:, :, 1] += rim_mask * 1.48
                    frame[:, :, 2] += rim_mask * 0.20
                    rgb = apply_chromatic_aberration(filmic_tonemap(frame, exposure=1.35), 7.5 * (w / 1280.0))
                else:
                    frame = add_multipass_bloom(frame, threshold=0.66, strength=0.44 + 0.25 * climax_u)
                    # Seamless whiteout peaking at 2380-2400ms
                    white_u = smoothstep(2338.0, 2384.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 6.5 * (white_u ** 1.25)
                    rgb = filmic_tonemap(frame, exposure=1.14)
                    ca_shift = (3.0 * climax_u + 5.2 * det_u) * (w / 1280.0)
                    if ca_shift >= 0.8:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 5: WARM CALM DAWN-SKY CLOUD AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.2)
                shk = 4.5 * math.exp(-dt_after * 12.0) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 94.0)
                sy = shk * math.cos(dt_after * 112.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Calm darker center zone (30-42% luminance) so SchoolJudge's ACCEPTED/AC UI pops!
                center_calm = 0.60 + 0.36 * (np.clip(gr / 0.76, 0.0, 1.0) ** 1.5)
                frame *= center_calm[:, :, None]

                # Gentle drifting golden-white dawn motes around outer periphery
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.25 + 0.75 * clamp01(math.hypot(nx, ny) / 0.85)
                    if mote_tone[i] < 0.70:
                        col = (1.45 * edge_boost, 1.10 * edge_boost, 0.42 * edge_boost)
                    else:
                        col = (1.45 * edge_boost, 1.38 * edge_boost, 1.25 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)

                # Residual whiteout tail (first 160ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.16, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.88) + 4.5 * (tail_white ** 1.55)
                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.30)
                rgb = filmic_tonemap(frame, exposure=1.04)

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
