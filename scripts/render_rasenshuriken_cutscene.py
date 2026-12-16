"""
Rasenshuriken: Azure Gale (`ac_anime_naruto_rasenshuriken`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_rasenshuriken_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_rasenshuriken_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "rasenshuriken",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,  # Syncs with Celebration3D whiteout veil (2380-2400ms peak -> 2400ms AC reveal)
    "sample_rate": 48000,
    "seed": 101007,
    "plate_opening": "src/assets/anime-scenes/naruto-valley.jpg",
    "plate_aftermath": "src/assets/anime-scenes/expert-azure-sanctuary.jpg",
    "output_mp4": "public/cutscenes/rasenshuriken.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/rasenshuriken/contact_sheet.png",
    "contact_timestamps_ms": [350, 1250, 1950, 2335, 2395, 3450],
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
    arr[:, :, 0] = 0.02 + 0.03 * y
    arr[:, :, 1] = 0.06 + 0.08 * (1.0 - y)
    arr[:, :, 2] = 0.14 + 0.12 * y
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


def apply_tornado_swirl(
    img: np.ndarray,
    grid_x: np.ndarray,
    grid_y: np.ndarray,
    gr: np.ndarray,
    swirl_rad: float,
    pull_strength: float,
    radius: float,
) -> np.ndarray:
    """Intense cv2.remap tornado vortex swirl & radial wind shear around (0, 0)."""
    if abs(swirl_rad) <= 1e-4 and abs(pull_strength) <= 1e-4:
        return img
    h, w = img.shape[:2]
    falloff = np.exp(-((gr / max(0.08, radius)) ** 2))
    # Radial inward suction + outer push ring
    pull = pull_strength * falloff * (1.0 - np.exp(-((gr / (0.15 * radius)) ** 2)))
    nx = grid_x * (1.0 - pull)
    ny = grid_y * (1.0 - pull)

    # Strong rotational tornado twist
    ang = swirl_rad * falloff
    ca = np.cos(ang)
    sa = np.sin(ang)
    rx = nx * ca - ny * sa
    ry = nx * sa + ny * ca

    map_x = ((rx + 1.0) * 0.5 * (w - 1)).astype(np.float32)
    map_y = ((ry * (w / float(h)) + 1.0) * 0.5 * (h - 1)).astype(np.float32)
    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def add_rasenshuriken_vortex(
    buf: np.ndarray,
    gr: np.ndarray,
    gtheta: np.ndarray,
    spin_angle: float,
    core_radius: float,
    blade_reach: float,
    blade_u: float,
    intensity: float,
    t_s: float,
) -> None:
    """
    Additive 4-blade spinning azure-white Rasenshuriken + concentric wind-blade rings + hot Rasengan core.
    """
    if intensity <= 1e-4:
        return

    # 1. Central swirling Rasengan core (3-pass cel glow + internal spiral filaments)
    core_corona = np.exp(-((gr / (core_radius * 2.8)) ** 2)) * 0.90 * intensity
    core_mid = np.exp(-((gr / (core_radius * 1.08)) ** 3.6)) * 1.45 * intensity
    core_hot = np.exp(-((gr / (core_radius * 0.48)) ** 2.8)) * 2.60 * intensity

    # Internal spiral chakra bands inside core
    inner_spiral = (0.5 + 0.5 * np.sin(3.0 * gtheta - spin_angle * 1.6 + gr * 28.0)) * np.exp(
        -((gr / (core_radius * 1.15)) ** 2)
    ) * 0.85 * intensity

    # 2. 4-Blade curved Wind-Shuriken geometry
    blade_body = np.zeros_like(gr)
    blade_edge = np.zeros_like(gr)
    if blade_u > 0.01:
        # Logarithmic spiral twist for sweeping wind-shuriken blades
        curved_angle = 4.0 * (gtheta - spin_angle - 2.35 * gr)
        # Sharpened 4-blade angular profile
        cos4 = np.cos(curved_angle)
        blade_shape = np.clip((cos4 - 0.18) / 0.82, 0.0, 1.0) ** 2.6
        # Sharp leading wind-razor edge
        edge_shape = np.exp(-(((cos4 - 0.78) / 0.14) ** 2))

        # Radial taper from core_radius out to blade_reach
        r_in = np.clip((gr - core_radius * 0.45) / max(0.02, core_radius * 0.55), 0.0, 1.0)
        r_out = np.exp(-((np.maximum(0.0, gr - core_radius * 0.7) / max(0.05, blade_reach)) ** 2.2))
        radial_env = r_in * r_out * blade_u

        # Subtle high-frequency wind striations along blades
        striations = 0.78 + 0.22 * np.sin(gr * 65.0 - t_s * 34.0)
        blade_body = blade_shape * radial_env * striations * 1.85 * intensity
        blade_edge = edge_shape * radial_env * 1.65 * intensity

    # 3. Concentric wind-blade rings (fast pulsing wind-razor halos)
    rings = np.zeros_like(gr)
    if blade_u > 0.05:
        for k in range(3):
            ring_phase = (t_s * (1.85 + 0.35 * k) + k * 0.33) % 1.0
            r_ring = core_radius * 0.9 + ring_phase * (blade_reach * 1.38)
            r_width = 0.012 + 0.016 * ring_phase
            # Modulate ring slightly with 4-way wind turbulence
            mod = 0.65 + 0.35 * np.sin(4.0 * gtheta + spin_angle * 0.7 + k * 2.1)
            rings += np.exp(-(((gr - r_ring) / r_width) ** 2)) * (1.0 - ring_phase * 0.55) * mod * blade_u * 1.15 * intensity

    # Composite into RGB (Azure outer, bright sky-cyan mid, pure white-hot core & blade razors)
    azure_outer = (0.10, 0.62, 1.48)
    cyan_mid = (0.38, 0.96, 1.58)
    white_cyan = (0.85, 0.98, 1.15)

    for c in range(3):
        buf[:, :, c] += (
            core_corona * azure_outer[c]
            + (core_mid + inner_spiral) * cyan_mid[c]
            + core_hot * white_cyan[c]
            + blade_body * cyan_mid[c]
            + blade_edge * (0.72 + 0.28 * white_cyan[c])
            + rings * (0.40 * azure_outer[c] + 0.60 * white_cyan[c])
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


def filmic_tonemap(linear_rgb: np.ndarray, exposure: float = 1.14) -> np.ndarray:
    mapped = 1.0 - np.exp(-np.clip(linear_rgb, 0.0, None) * exposure)
    mapped = np.power(np.clip(mapped, 0.0, 1.0), 1.0 / 1.12)
    return np.clip(mapped * 255.0, 0, 255).astype(np.uint8)


def synthesize_rasenshuriken_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer 48kHz stereo SFX for Rasenshuriken: Azure Gale:
    1) Howling wind vortex (stereo-rotating filtered noise + sub-rumble)
    2) High-pitched spinning turbine shriek (FM blade-cut whine)
    3) 60ms vacuum drop (2300-2360ms)
    4) Wind-dome detonation (2360ms) -> bright AC chime (2440ms) + 250ms tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 88)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    vacuum_start_s = 2.300
    detonate_s = 2.360
    chime_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)
    u_build = np.clip(t / vacuum_start_s, 0.0, 1.0)

    # Layer 1: Howling wind vortex (bandpass noise with rotational stereo pan + low wind pressure rumble)
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    sos_wind_lo = signal.butter(3, [180, 950], btype="bandpass", fs=sr, output="sos")
    sos_wind_hi = signal.butter(3, [1100, 4800], btype="bandpass", fs=sr, output="sos")
    wind_lo = signal.sosfilt(sos_wind_lo, noise).astype(np.float32)
    wind_hi = signal.sosfilt(sos_wind_hi, noise).astype(np.float32)

    wind_env = np.clip(t / 0.25, 0.0, 1.0) * (0.35 + 0.65 * (u_build ** 1.45)) * vacuum_gate
    # Rotational stereo LFO speeding up from 2.5Hz to 11Hz
    rot_ph = 2.0 * np.pi * np.cumsum(2.5 + 8.5 * (u_build ** 1.8)) / sr
    pan_l = 0.55 + 0.40 * np.sin(rot_ph)
    pan_r = 0.55 - 0.40 * np.sin(rot_ph)

    howl = (0.32 * wind_lo + 0.24 * (u_build ** 1.2) * wind_hi) * wind_env
    left += howl * pan_l
    right += howl * pan_r

    # Deep cyclone pressure sub-rumble
    rumble_f = 42.0 + 34.0 * (u_build ** 1.9)
    rumble_ph = 2.0 * np.pi * np.cumsum(rumble_f) / sr
    rumble = 0.20 * np.sin(rumble_ph) * wind_env
    left += rumble
    right += rumble

    # Layer 2: High-pitched spinning Rasenshuriken turbine shriek (0.45s -> 2.30s)
    shriek_mask = ((t >= 0.42) & (t < detonate_s)).astype(np.float32)
    u_sh = np.clip((t - 0.42) / (vacuum_start_s - 0.42), 0.0, 1.0)
    # Iconic spinning blade flutter (FM at 30Hz -> 72Hz)
    blade_fm_freq = 30.0 + 42.0 * (u_sh ** 1.6)
    blade_fm_ph = 2.0 * np.pi * np.cumsum(blade_fm_freq * shriek_mask) / sr
    carrier_f = 680.0 + 1850.0 * (u_sh ** 2.1) + 55.0 * np.sin(blade_fm_ph)
    car_ph = 2.0 * np.pi * np.cumsum(carrier_f * shriek_mask) / sr
    shriek_env = (np.clip(u_sh / 0.20, 0.0, 1.0) * (0.30 + 0.70 * (u_sh ** 1.5))) * shriek_mask * vacuum_gate
    shriek = (0.14 * np.sin(car_ph) + 0.06 * np.sin(2.0 * car_ph + 0.4)) * shriek_env
    left += shriek * (0.85 + 0.15 * np.cos(rot_ph))
    right += shriek * (0.85 - 0.15 * np.cos(rot_ph))

    # Layer 3: Wind-Dome Detonation at 2.360s
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 32.0 + 142.0 * np.exp(-dt_b * 10.8)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    dome_boom = 0.86 * np.tanh(1.9 * np.sin(b_phase)) * np.exp(-dt_b * 2.6) * b_on

    sos_gale = signal.butter(3, [320, 8200], btype="bandpass", fs=sr, output="sos")
    gale_burst = signal.sosfilt(sos_gale, noise).astype(np.float32) * 0.42 * np.exp(-dt_b * 4.2) * b_on
    left += dome_boom + gale_burst * 0.94
    right += dome_boom + gale_burst * 1.06

    # Layer 4: Bright AC Chime blooming at 2.440s
    dt_c = np.clip(t - chime_s, 0.0, None)
    c_on = (t >= chime_s).astype(np.float32)
    attack = np.clip(dt_c / 0.028, 0.0, 1.0)
    # Bright airy azure chime (E5, B5, D#6, F#6, B6)
    chime_l = (
        0.13 * np.sin(2.0 * np.pi * 659.25 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 987.77 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 1244.51 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1479.98 * dt_c)
        + 0.04 * np.sin(2.0 * np.pi * 1975.53 * dt_c)
    ) * attack * np.exp(-dt_c * 1.72) * c_on
    chime_r = (
        0.13 * np.sin(2.0 * np.pi * 660.60 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 989.30 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 1246.20 * dt_c)
        + 0.06 * np.sin(2.0 * np.pi * 1481.90 * dt_c)
        + 0.04 * np.sin(2.0 * np.pi * 1977.80 * dt_c)
    ) * attack * np.exp(-dt_c * 1.72) * c_on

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
    labels = ["Moonlit Valley", "4-Blade Ignition", "Tornado Vortex", "Wind-Dome Impact", "Whiteout/Reveal", "Aftermath (AC)"]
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

    # Orbital & spiraling wind-needle streaks
    n_wind = 190
    w_ang = rng.uniform(0.0, 2.0 * math.pi, n_wind)
    w_rad0 = rng.uniform(0.16, 1.12, n_wind)
    w_spd = rng.uniform(0.55, 1.55, n_wind)
    w_arc = rng.uniform(0.08, 0.22, n_wind)

    # Calm moonlit azure mist motes for aftermath
    n_motes = 90
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-18.0, 18.0, n_motes)
    mote_vy = rng.uniform(-22.0, -6.0, n_motes)
    mote_sz = rng.integers(1, 3, n_motes)
    mote_tint = rng.random(n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_rasenshuriken_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

    cmd = [
        ffmpeg_exe, "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
        "-i", str(wav_tmp),
        "-c:v", "libx264", "-preset", "fast" if args.preview else "slow",
        "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p",
        "-crf", "23" if args.preview else "21", "-maxrate", "4000k", "-bufsize", "8000k",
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
                # ── BEATS 1–4: MOONLIT VALLEY -> 4-BLADE RASENSHURIKEN VORTEX -> WIND-DOME IMPACT -> WHITEOUT ──
                core_intro = smoothstep(80.0, 580.0, t_ms)
                blade_u = smoothstep(520.0, 1550.0, t_ms)
                vortex_u = smoothstep(1100.0, 2320.0, t_ms)
                det_u = smoothstep(2350.0, 2398.0, t_ms)

                zoom = 1.00 + 0.07 * smoothstep(0.0, 1050.0, t_ms) + 0.21 * (vortex_u ** 2.0)
                roll_deg = 2.1 * math.sin(t_s * 2.2) * (1.0 - 0.35 * vortex_u)

                shake_amp = (0.9 + 8.5 * (vortex_u ** 1.9)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 128.0)
                shake_y = shake_amp * math.cos(t_s * 152.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Intense cv2.remap tornado swirl twisting the moonlit valley
                swirl_u = smoothstep(550.0, 2320.0, t_ms)
                if swirl_u > 0.01:
                    frame = apply_tornado_swirl(
                        frame,
                        gx,
                        gy,
                        gr,
                        swirl_rad=2.45 * (swirl_u ** 1.35),
                        pull_strength=0.38 * swirl_u,
                        radius=0.66 - 0.08 * vortex_u,
                    )

                # Darken outer vignette slightly to elevate blinding azure-white contrast
                vig = 1.0 - 0.34 * np.clip(gr / 1.15, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # 4-Blade Spinning Azure-White Wind-Shuriken Vortex
                spin_angle = 2.8 * t_s + 5.8 * (t_s ** 2.05)
                core_r = (0.055 + 0.065 * blade_u + 0.14 * vortex_u + 0.55 * (det_u ** 1.8)) * (0.6 + 0.4 * core_intro)
                blade_reach = 0.26 + 0.36 * blade_u + 0.24 * vortex_u + 0.50 * det_u
                add_rasenshuriken_vortex(
                    frame,
                    gr,
                    gtheta,
                    spin_angle=spin_angle,
                    core_radius=core_r,
                    blade_reach=blade_reach,
                    blade_u=blade_u,
                    intensity=core_intro * (0.95 + 0.85 * vortex_u + 1.8 * det_u),
                    t_s=t_s,
                )

                # Additive swirling wind-needle streaks + outer anime speed lines
                fx_layer = np.zeros_like(frame)
                for i in range(n_wind):
                    rad = (w_rad0[i] - t_s * w_spd[i] * (0.25 + 0.85 * vortex_u)) % 1.02
                    if rad < 0.05:
                        continue
                    a0 = w_ang[i] + t_s * (2.6 + 4.8 * blade_u)
                    a1 = a0 - w_arc[i] * (0.65 + 1.15 * vortex_u)
                    p0 = (
                        int(round((0.5 + 0.5 * rad * math.cos(a0)) * w)),
                        int(round((0.5 + 0.5 * (rad * math.sin(a0) / aspect)) * h)),
                    )
                    p1 = (
                        int(round((0.5 + 0.5 * (rad + 0.03) * math.cos(a1)) * w)),
                        int(round((0.5 + 0.5 * ((rad + 0.03) * math.sin(a1) / aspect)) * h)),
                    )
                    if 0 <= p0[0] < w and 0 <= p0[1] < h:
                        bright = 0.55 + 0.75 * blade_u
                        col = (0.45 * bright, 1.05 * bright, 1.55 * bright)
                        cv2.line(fx_layer, p0, p1, col, 1, cv2.LINE_AA)

                # Peripheral radial wind-pressure speed lines (1400ms..2320ms)
                sl_u = smoothstep(1400.0, 2310.0, t_ms)
                if sl_u > 0.04:
                    sl_rng = np.random.default_rng(CONFIG["seed"] + f * 23)
                    for _ in range(int(42 * sl_u)):
                        a_s = sl_rng.uniform(0.0, 2.0 * math.pi)
                        r1 = sl_rng.uniform(0.30, 0.50) * w
                        r2 = 0.80 * w
                        p1 = (int(w * 0.5 + math.cos(a_s) * r1), int(h * 0.5 + math.sin(a_s) * r1))
                        p2 = (int(w * 0.5 + math.cos(a_s) * r2), int(h * 0.5 + math.sin(a_s) * r2))
                        cv2.line(fx_layer, p1, p2, (0.65 * sl_u, 1.15 * sl_u, 1.55 * sl_u), 1, cv2.LINE_AA)

                frame += fx_layer

                # ── 2-FRAME STARK CYAN-WHITE/BLACK SHOUGEKI-E WIND-DOME IMPACT (2320ms..2354ms) ──
                if 2320.0 <= t_ms <= 2354.0:
                    luma = 0.2126 * frame[:, :, 0] + 0.7152 * frame[:, :, 1] + 0.0722 * frame[:, :, 2]
                    # 4-blade spiral wind-dome rays + concentric dome fracture
                    rays = np.sin(gtheta * 24.0 + gr * 14.0) * 0.5 + 0.5
                    dome = (gr < 0.34) | ((gr < 0.62) & (rays > 0.42))
                    ink = ((luma > 0.58) | dome).astype(np.float32)
                    if t_ms >= 2337.0:
                        ink = 1.0 - ink * 0.94
                    g_frame = np.stack([ink * 1.15, ink * 1.52, ink * 1.72], axis=2)
                    # Crisp cyan-white wind-dome shock rim
                    rim_mask = np.exp(-(((gr - 0.36) / 0.028) ** 2))
                    g_frame[:, :, 0] += rim_mask * 0.75
                    g_frame[:, :, 1] += rim_mask * 1.75
                    g_frame[:, :, 2] += rim_mask * 2.25
                    rgb = apply_chromatic_aberration(filmic_tonemap(g_frame, exposure=1.35), 7.5 * (w / 1280.0))
                else:
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.58 + 0.38 * vortex_u)
                    # Whiteout ramp peaking at 2380-2400ms
                    white_u = smoothstep(2352.0, 2388.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 7.5 * (white_u ** 1.15)
                    rgb = filmic_tonemap(frame, exposure=1.16)
                    ca_shift = (2.5 * blade_u + 5.5 * vortex_u) * (w / 1280.0)
                    if ca_shift >= 0.8 and white_u < 0.85:
                        rgb = apply_chromatic_aberration(rgb, ca_shift)
            else:
                # ── BEAT 5: CALM MOONLIT AZURE MIST AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.4)
                shk = 4.8 * math.exp(-dt_after * 12.0) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 92.0)
                sy = shk * math.cos(dt_after * 114.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Moonlit night-grade + calm dark center zone (30-42% luminance) so SchoolJudge's AC UI pops!
                frame[:, :, 0] *= 0.58
                frame[:, :, 1] *= 0.74
                frame[:, :, 2] *= 0.92
                center_r = np.sqrt((gx / 0.82) ** 2 + (gy / 0.52) ** 2)
                center_calm = 0.42 + 0.58 * np.clip(center_r, 0.0, 1.0) ** 1.5
                frame *= center_calm[:, :, None]

                # Gentle drifting moonlit azure mist motes around outer perimeter
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after + 10.0 * math.sin(dt_after * 1.8 + i)) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.28 + 0.72 * clamp01(math.hypot(nx, ny) / 0.85)
                    if mote_tint[i] < 0.65:
                        col = (0.30 * edge_boost, 0.85 * edge_boost, 1.38 * edge_boost)
                    else:
                        col = (0.75 * edge_boost, 0.96 * edge_boost, 1.30 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.6, sigmaY=1.6)

                # Residual whiteout tail (first 150ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.15, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.88) + 4.8 * (tail_white ** 1.5)
                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.30)
                rgb = filmic_tonemap(frame, exposure=1.00)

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
