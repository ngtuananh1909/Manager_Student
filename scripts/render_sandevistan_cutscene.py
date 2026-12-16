"""
Sandevistan: Afterimage (`ac_anime_edgerunners_sandevistan`) — Offline 60 FPS Cinema Cutscene Renderer
SchoolJudge Celebration3D Production Pipeline (Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg)

Usage:
  python scripts/render_sandevistan_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_sandevistan_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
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
    "slug": "sandevistan",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2400,  # Syncs with Celebration3D whiteout veil (2380-2400ms peak -> 2400ms AC reveal)
    "sample_rate": 48000,
    "seed": 207701,
    "plate_opening": "src/assets/anime-scenes/sandevistan-city.jpg",
    "plate_aftermath": "src/assets/anime-scenes/cm-eclipse-aurora.jpg",
    "output_mp4": "public/cutscenes/sandevistan.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/sandevistan/contact_sheet.png",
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
    arr[:, :, 0] = 0.03 + 0.04 * y
    arr[:, :, 1] = 0.05 + 0.08 * (1.0 - y)
    arr[:, :, 2] = 0.10 + 0.09 * y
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


def apply_horizontal_sandevistan_warp(
    img: np.ndarray,
    base_map_x: np.ndarray,
    base_map_y: np.ndarray,
    gy: np.ndarray,
    gx: np.ndarray,
    t_s: float,
    strength: float,
    glitch_slices: float,
    rng: np.random.Generator,
) -> np.ndarray:
    """Horizontal time-dilation stretch + chromatic shear warp via cv2.remap."""
    if strength <= 1e-4:
        return img
    h, w = img.shape[:2]
    scale = w / 1280.0
    # Smooth horizontal time-shear wave + radial horizontal pull
    wave = (
        np.sin(gy * 9.5 + t_s * 18.0) * 0.55
        + np.sin(gy * 23.0 - t_s * 31.0) * 0.30
        + np.cos(gy * 4.2 + t_s * 9.0) * 0.25
    )
    # Center-band acceleration stretch
    center_band = np.exp(-((gy / 0.38) ** 2))
    dx_px = (wave * 24.0 + gx * (1.0 - np.abs(gx)) * 42.0 * center_band) * strength * scale
    dy_px = (np.sin(gx * 6.0 + t_s * 14.0) * 4.0) * strength * scale

    map_x = base_map_x + dx_px.astype(np.float32)
    map_y = base_map_y + dy_px.astype(np.float32)

    # Occasional horizontal cyber-glitch band tears
    if glitch_slices > 0.05:
        n_bands = int(4 + 8 * glitch_slices)
        for _ in range(n_bands):
            y0 = int(rng.integers(0, max(1, h - 12)))
            bh = int(rng.integers(4, max(6, int(28 * scale))))
            y1 = min(h, y0 + bh)
            shift = float(rng.uniform(-48.0, 48.0) * glitch_slices * scale)
            map_x[y0:y1, :] += shift

    return cv2.remap(img, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def add_afterimage_ribbon(
    buf: np.ndarray,
    gx: np.ndarray,
    gy: np.ndarray,
    y_center: float,
    x_head: float,
    length: float,
    thickness: float,
    color_rgb: Tuple[float, float, float],
    intensity: float,
    wave_freq: float,
    wave_amp: float,
    phase: float,
) -> None:
    """Additive Edgerunners chromatic afterimage ribbon streaking horizontally with hot core."""
    if intensity <= 1e-4:
        return
    y_curve = y_center + wave_amp * np.sin(gx * wave_freq + phase)
    dy = gy - y_curve
    # Asymmetric horizontal envelope: bright leading edge at x_head, long trailing tail to the left
    dx = x_head - gx
    in_tail = np.clip(1.0 - np.maximum(0.0, dx) / max(0.05, length), 0.0, 1.0) ** 1.4
    lead_cut = np.exp(-((np.maximum(0.0, -dx) / max(0.02, length * 0.14)) ** 2))
    horiz = in_tail * lead_cut

    abs_dy = np.abs(dy)
    corona = np.exp(-((abs_dy / (thickness * 2.8)) ** 2)) * 0.75 * horiz * intensity
    body = np.exp(-((abs_dy / thickness) ** 2.6)) * 1.35 * horiz * intensity
    core = np.exp(-((abs_dy / (thickness * 0.36)) ** 2)) * 1.95 * horiz * intensity

    for c in range(3):
        buf[:, :, c] += (corona + body) * color_rgb[c] + core * (0.45 + 0.55 * color_rgb[c])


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


def apply_heavy_rgb_split(rgb: np.ndarray, shift_px: float, v_shift_px: float = 0.0) -> np.ndarray:
    if shift_px < 0.5 and abs(v_shift_px) < 0.5:
        return rgb
    s = int(round(shift_px))
    vs = int(round(v_shift_px))
    out = rgb.copy()
    if s > 0:
        out[:, s:, 0] = rgb[:, :-s, 0]
        out[:, :-s, 2] = rgb[:, s:, 2]
    if vs > 0:
        out[vs:, :, 1] = rgb[:-vs, :, 1]
    elif vs < 0:
        out[:vs, :, 1] = rgb[-vs:, :, 1]
    return out


def filmic_tonemap(linear_rgb: np.ndarray, exposure: float = 1.14) -> np.ndarray:
    mapped = 1.0 - np.exp(-np.clip(linear_rgb, 0.0, None) * exposure)
    mapped = np.power(np.clip(mapped, 0.0, 1.0), 1.0 / 1.12)
    return np.clip(mapped * 255.0, 0, 255).astype(np.uint8)


def synthesize_sandevistan_audio(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """
    4-layer 48kHz stereo SFX for Sandevistan: Afterimage:
    1) Cyber synth sub-bass drone
    2) Pitch-bending time-slowdown (downward) -> hyperspeed whoosh (upward)
    3) 60ms vacuum drop (2300-2360ms)
    4) Neon bass drop (2360ms) -> synth-crystal AC chord (2440ms) + 250ms tail fade
    """
    rng = np.random.default_rng(CONFIG["seed"] + 77)
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)

    vacuum_start_s = 2.300
    detonate_s = 2.360
    chord_s = 2.440

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    # Vacuum gate: active until 2.300s, drops to 4% during 2.300-2.360s, off after detonation
    vacuum_gate = np.where(t < vacuum_start_s, 1.0, np.where(t < detonate_s, 0.04, 0.0)).astype(np.float32)

    # Layer 1: Cyber synth sub-bass (rich saturated 48Hz -> 62Hz pulse)
    u_build = np.clip(t / vacuum_start_s, 0.0, 1.0)
    sub_env = np.clip(t / 0.20, 0.0, 1.0) * (0.55 + 0.45 * (u_build ** 1.4)) * vacuum_gate
    sub_freq = 52.0 - 10.0 * np.exp(-((t - 0.65) / 0.35) ** 2) + 18.0 * (u_build ** 2.2)
    sub_ph = 2.0 * np.pi * np.cumsum(sub_freq) / sr
    cyber_sub = (0.24 * np.tanh(1.6 * np.sin(sub_ph)) + 0.08 * np.sin(2.0 * sub_ph)) * sub_env
    left += cyber_sub
    right += cyber_sub

    # Layer 2: Pitch-bending time-slowdown (0.15-0.90s) -> hyperspeed whoosh (0.90-2.30s)
    # Time-slowdown downward pitch bend
    slow_mask = ((t >= 0.12) & (t < 1.05)).astype(np.float32)
    u_slow = np.clip((t - 0.12) / 0.93, 0.0, 1.0)
    f_slow = 460.0 * np.exp(-u_slow * 2.15) + 72.0
    ph_slow = 2.0 * np.pi * np.cumsum(f_slow * slow_mask) / sr
    slow_env = (np.maximum(0.0, np.sin(np.pi * u_slow)) ** 0.8) * slow_mask * vacuum_gate
    slow_sig = (0.18 * np.sin(ph_slow) + 0.07 * np.tanh(2.2 * np.sin(ph_slow * 1.5))) * slow_env
    left += slow_sig * 1.05
    right += slow_sig * 0.95

    # Hyperspeed pitch riser + stereo-sweeping cyber whoosh
    hyper_mask = ((t >= 0.85) & (t < detonate_s)).astype(np.float32)
    u_hyper = np.clip((t - 0.85) / (vacuum_start_s - 0.85), 0.0, 1.0)
    f_hyper_l = 120.0 + 820.0 * (u_hyper ** 2.4)
    f_hyper_r = 124.0 + 835.0 * (u_hyper ** 2.4)
    ph_hl = 2.0 * np.pi * np.cumsum(f_hyper_l * hyper_mask) / sr
    ph_hr = 2.0 * np.pi * np.cumsum(f_hyper_r * hyper_mask) / sr
    hyper_env = (np.clip(u_hyper / 0.15, 0.0, 1.0) * (0.35 + 0.65 * (u_hyper ** 1.5))) * hyper_mask * vacuum_gate
    left += (0.16 * np.sin(ph_hl) + 0.06 * np.sin(2.0 * ph_hl)) * hyper_env
    right += (0.16 * np.sin(ph_hr) + 0.06 * np.sin(2.0 * ph_hr)) * hyper_env

    # Stereo panning cyber-whoosh ribbons (filtered noise pulses sweeping L->R and R->L)
    noise = rng.normal(0.0, 1.0, n).astype(np.float32)
    sos_whoosh = signal.butter(3, [650, 5800], btype="bandpass", fs=sr, output="sos")
    whoosh_band = signal.sosfilt(sos_whoosh, noise).astype(np.float32)
    whoosh_l = np.zeros(n, dtype=np.float32)
    whoosh_r = np.zeros(n, dtype=np.float32)
    for idx, pulse_s in enumerate(np.linspace(0.75, 2.22, 9)):
        dt_w = t - pulse_s
        env_w = np.exp(-((dt_w / 0.085) ** 2)) * (0.55 + 0.45 * (pulse_s / 2.25))
        pan = 0.5 + 0.42 * np.tanh(dt_w * 14.0) * (1.0 if idx % 2 == 0 else -1.0)
        whoosh_l += whoosh_band * env_w * (1.0 - pan) * 0.24
        whoosh_r += whoosh_band * env_w * pan * 0.24
    left += whoosh_l * vacuum_gate
    right += whoosh_r * vacuum_gate

    # Layer 3: Neon Bass Drop at 2.360s
    dt_b = np.clip(t - detonate_s, 0.0, None)
    b_on = (t >= detonate_s).astype(np.float32)
    b_freq = 34.0 + 148.0 * np.exp(-dt_b * 12.5)
    b_phase = 2.0 * np.pi * np.cumsum(b_freq * b_on) / sr
    neon_drop = 0.88 * np.tanh(2.1 * np.sin(b_phase)) * np.exp(-dt_b * 2.9) * b_on

    sos_snap = signal.butter(3, [800, 7500], btype="bandpass", fs=sr, output="sos")
    neon_snap = signal.sosfilt(sos_snap, noise).astype(np.float32) * 0.30 * np.exp(-dt_b * 7.5) * b_on
    left += neon_drop + neon_snap * 0.92
    right += neon_drop + neon_snap * 1.08

    # Layer 4: Synth-Crystal AC Chord blooming at 2.440s
    dt_c = np.clip(t - chord_s, 0.0, None)
    c_on = (t >= chord_s).astype(np.float32)
    attack = np.clip(dt_c / 0.032, 0.0, 1.0)
    # Cyberpunk lush neon-crystal Maj9 chord (C5, G5, B5, D6, E6)
    chord_l = (
        0.12 * np.sin(2.0 * np.pi * 523.25 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 783.99 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 987.77 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 1174.66 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1318.51 * dt_c)
    ) * attack * np.exp(-dt_c * 1.65) * c_on
    chord_r = (
        0.12 * np.sin(2.0 * np.pi * 524.50 * dt_c)
        + 0.11 * np.sin(2.0 * np.pi * 785.40 * dt_c)
        + 0.08 * np.sin(2.0 * np.pi * 989.30 * dt_c)
        + 0.07 * np.sin(2.0 * np.pi * 1176.40 * dt_c)
        + 0.05 * np.sin(2.0 * np.pi * 1320.20 * dt_c)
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
    sheet = Image.new("RGB", (cols * tw, rows * th), (8, 10, 18))
    draw = ImageDraw.Draw(sheet)
    labels = ["Cyber Skyline", "Afterimage Trails", "Hyperspeed Warp", "Glitch Impact", "Whiteout/Reveal", "Aftermath (AC)"]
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

    base_map_x, base_map_y = np.meshgrid(
        np.arange(w, dtype=np.float32),
        np.arange(h, dtype=np.float32),
    )

    # Edgerunners Sandevistan chromatic palette: green, cyan, yellow, magenta
    ribbon_palette = [
        (0.15, 1.50, 0.55),  # Neon Green
        (0.08, 1.30, 1.58),  # Electric Cyan
        (1.58, 1.40, 0.12),  # Cyber Yellow
        (1.58, 0.14, 0.88),  # Hot Magenta
    ]

    rng = np.random.default_rng(CONFIG["seed"])
    # 12 chromatic afterimage ribbon tracks
    n_ribbons = 12
    rib_y = np.linspace(-0.42, 0.42, n_ribbons, dtype=np.float32) + rng.uniform(-0.03, 0.03, n_ribbons).astype(np.float32)
    rib_phase = rng.uniform(0.0, 2.0 * math.pi, n_ribbons)
    rib_speed = rng.uniform(1.6, 3.1, n_ribbons)
    rib_len = rng.uniform(0.65, 1.35, n_ribbons)
    rib_thick = rng.uniform(0.016, 0.038, n_ribbons)
    rib_wfreq = rng.uniform(2.8, 5.5, n_ribbons)
    rib_wamp = rng.uniform(0.025, 0.065, n_ribbons)

    # Horizontal speed sparks
    n_sparks = 140
    sp_x0 = rng.uniform(0.0, w, n_sparks)
    sp_y0 = rng.uniform(0.0, h, n_sparks)
    sp_spd = rng.uniform(650.0, 1850.0, n_sparks) * (w / 1280.0)
    sp_len = rng.uniform(24.0, 95.0, n_sparks) * (w / 1280.0)
    sp_col_idx = rng.integers(0, len(ribbon_palette), n_sparks)

    # Calm aftermath aurora motes
    n_motes = 85
    mote_x0 = rng.uniform(0.0, w, n_motes)
    mote_y0 = rng.uniform(0.0, h, n_motes)
    mote_vx = rng.uniform(-16.0, 16.0, n_motes)
    mote_vy = rng.uniform(-20.0, -5.0, n_motes)
    mote_sz = rng.integers(1, 3, n_motes)
    mote_col_idx = rng.integers(0, len(ribbon_palette), n_motes)

    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")
    synthesize_sandevistan_audio(wav_tmp, duration_ms, reveal_ms, CONFIG["sample_rate"])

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
            frame_rng = np.random.default_rng(CONFIG["seed"] + f * 53)

            if t_ms < reveal_ms:
                # ── BEATS 1–4: CYBER SKYLINE -> SANDEVISTAN AFTERIMAGE -> GLITCH IMPACT -> WHITEOUT ──
                dil_u = smoothstep(420.0, 2260.0, t_ms)
                hyper_u = smoothstep(1450.0, 2320.0, t_ms)
                det_u = smoothstep(2350.0, 2398.0, t_ms)

                zoom = 1.00 + 0.08 * smoothstep(0.0, 1000.0, t_ms) + 0.20 * (hyper_u ** 1.9)
                roll_deg = -2.4 * smoothstep(200.0, 1100.0, t_ms) + 3.2 * math.sin(t_s * 3.1) * dil_u

                shake_amp = (0.8 + 8.5 * (hyper_u ** 1.8)) * (w / 1280.0)
                shake_x = shake_amp * math.sin(t_s * 145.0)
                shake_y = shake_amp * 0.55 * math.cos(t_s * 112.0)

                frame = sample_camera_plate(plate_a, w, h, zoom, roll_deg, shake_x, shake_y)

                # Cool time-dilation tint during activation
                tint_u = smoothstep(250.0, 950.0, t_ms)
                frame[:, :, 0] *= (1.0 - 0.14 * tint_u)
                frame[:, :, 1] *= (1.0 + 0.12 * tint_u)
                frame[:, :, 2] *= (1.0 + 0.16 * tint_u)

                # Horizontal cv2.remap Sandevistan time-dilation warp
                if dil_u > 0.01:
                    frame = apply_horizontal_sandevistan_warp(
                        frame,
                        base_map_x,
                        base_map_y,
                        gy,
                        gx,
                        t_s,
                        strength=0.18 + 0.92 * dil_u,
                        glitch_slices=0.85 * hyper_u,
                        rng=frame_rng,
                    )

                # Subtle vignette to pop neon ribbons
                vig = 1.0 - 0.30 * np.clip(gr / 1.18, 0.0, 1.0) ** 2
                frame *= vig[:, :, None]

                # Chromatic green/cyan/yellow/magenta Sandevistan afterimage ribbons
                if t_ms >= 220.0:
                    rib_intro = smoothstep(220.0, 680.0, t_ms)
                    # As hyper_u rises, ribbons compress slightly toward the center horizon
                    compress = 1.0 - 0.52 * (hyper_u ** 1.6)
                    for i in range(n_ribbons):
                        col = ribbon_palette[i % len(ribbon_palette)]
                        # Sweeping head across screen from left to right repeatedly
                        cycle = (t_s * rib_speed[i] * (0.65 + 1.15 * hyper_u) + rib_phase[i] * 0.35) % 2.8
                        x_head = -1.25 + cycle * 1.15
                        y_c = float(rib_y[i]) * compress
                        add_afterimage_ribbon(
                            frame,
                            gx,
                            gy,
                            y_center=y_c,
                            x_head=x_head,
                            length=float(rib_len[i]) * (0.85 + 0.55 * hyper_u),
                            thickness=float(rib_thick[i]) * (1.0 + 0.5 * hyper_u),
                            color_rgb=col,
                            intensity=rib_intro * (0.62 + 0.72 * dil_u),
                            wave_freq=float(rib_wfreq[i]),
                            wave_amp=float(rib_wamp[i]) * (1.0 - 0.4 * hyper_u),
                            phase=float(rib_phase[i]) + t_s * 5.2,
                        )

                # Central horizontal anamorphic cyber-overdrive slash (1600ms -> 2380ms)
                if hyper_u > 0.02:
                    slash_h = np.exp(-((gy / (0.025 + 0.09 * det_u)) ** 2)) * (0.95 * hyper_u + 2.8 * det_u)
                    # Multi-band chromatic core
                    frame[:, :, 0] += slash_h * 1.15
                    frame[:, :, 1] += slash_h * 1.45
                    frame[:, :, 2] += slash_h * 1.55

                    # Expanding cyber pulse ring
                    ring_r = 0.08 + 0.85 * (smoothstep(1820.0, 2385.0, t_ms) ** 1.25)
                    ring = np.exp(-(((gr - ring_r) / 0.020) ** 2)) * 1.35 * hyper_u
                    frame[:, :, 0] += ring * 0.35
                    frame[:, :, 1] += ring * 1.35
                    frame[:, :, 2] += ring * 1.15

                # Additive horizontal hyperspeed streaks & cyber-grid scanlines
                fx_layer = np.zeros_like(frame)
                spark_vis = smoothstep(380.0, 1250.0, t_ms)
                if spark_vis > 0.02:
                    for i in range(n_sparks):
                        sx = (sp_x0[i] + t_s * sp_spd[i] * (0.55 + 1.35 * hyper_u)) % (w + 120) - 60
                        sy = int(sp_y0[i])
                        slen = int(sp_len[i] * (0.6 + 1.4 * hyper_u))
                        col = ribbon_palette[int(sp_col_idx[i])]
                        c_scaled = (col[0] * spark_vis * 0.85, col[1] * spark_vis * 0.85, col[2] * spark_vis * 0.85)
                        cv2.line(
                            fx_layer,
                            (int(sx - slen), sy),
                            (int(sx), sy),
                            c_scaled,
                            1 if slen < 60 else 2,
                            cv2.LINE_AA,
                        )

                # Subtle scanline flicker
                scan = (0.95 + 0.05 * np.sin(base_map_y * 1.5 + t_s * 30.0))[:, :, None]
                frame = (frame + fx_layer) * scan

                # ── 2-FRAME NEON CYBER GLITCH SHOUGEKI-E IMPACT (2320ms..2354ms) ──
                if 2320.0 <= t_ms <= 2354.0:
                    luma = 0.2126 * frame[:, :, 0] + 0.7152 * frame[:, :, 1] + 0.0722 * frame[:, :, 2]
                    # Horizontal glitch bands + stark ink silhouette
                    band_wave = np.sin(gy * 36.0 + (0.0 if t_ms < 2337.0 else 2.1))
                    ink = ((luma > 0.56) | ((np.abs(gy) < 0.14) & (band_wave > -0.25))).astype(np.float32)
                    if t_ms >= 2337.0:
                        ink = 1.0 - ink * 0.90
                    # Stark high-contrast neon cyber glitch palette (green/cyan/magenta edges)
                    g_frame = np.stack([ink * 1.55, ink * 1.55, ink * 1.55], axis=2)
                    # Horizontal neon slash accents
                    neon_bar = np.exp(-((gy / 0.045) ** 2))
                    g_frame[:, :, 0] += neon_bar * (1.8 if t_ms >= 2337.0 else 0.2)
                    g_frame[:, :, 1] += neon_bar * 2.1
                    g_frame[:, :, 2] += neon_bar * (0.4 if t_ms >= 2337.0 else 2.2)
                    rgb = apply_heavy_rgb_split(
                        filmic_tonemap(g_frame, exposure=1.35),
                        shift_px=15.0 * (w / 1280.0),
                        v_shift_px=3.0 * (w / 1280.0),
                    )
                else:
                    frame = add_multipass_bloom(frame, threshold=0.60, strength=0.56 + 0.38 * hyper_u)
                    # Whiteout ramp peaking at 2380-2400ms
                    white_u = smoothstep(2352.0, 2388.0, t_ms)
                    if white_u > 0.0:
                        frame = frame * (1.0 - white_u) + 7.5 * (white_u ** 1.15)
                    rgb = filmic_tonemap(frame, exposure=1.16)
                    # Heavy RGB split ramping across time-dilation
                    ca_shift = (1.5 + 9.5 * dil_u + 8.0 * hyper_u) * (w / 1280.0)
                    if ca_shift >= 0.8 and white_u < 0.85:
                        rgb = apply_heavy_rgb_split(rgb, shift_px=ca_shift, v_shift_px=1.5 * hyper_u * (w / 1280.0))
            else:
                # ── BEAT 5: CALM DARK NEON-AURORA NIGHT AFTERMATH (t >= 2400ms) ──
                dt_after = (t_ms - reveal_ms) / 1000.0
                zoom = 1.00 + 0.07 * math.exp(-dt_after * 3.4)
                shk = 4.5 * math.exp(-dt_after * 12.5) * (w / 1280.0)
                sx = shk * math.sin(dt_after * 105.0)
                sy = shk * math.cos(dt_after * 120.0)

                frame = sample_camera_plate(plate_b, w, h, zoom, 0.0, sx, sy)

                # Calm darker center zone (~30-42% luminance) so SchoolJudge's ACCEPTED/AC UI pops cleanly
                # Also gently tame the bright eclipse ring near upper-center
                center_r = np.sqrt((gx / 0.78) ** 2 + ((gy + 0.06) / 0.48) ** 2)
                center_calm = 0.48 + 0.52 * np.clip(center_r, 0.0, 1.0) ** 1.5
                frame *= center_calm[:, :, None] * 0.82

                # Subtle drifting neon-aurora motes around outer edges
                mote_layer = np.zeros_like(frame)
                for i in range(n_motes):
                    mx = (mote_x0[i] + mote_vx[i] * dt_after) % w
                    my = (mote_y0[i] + mote_vy[i] * dt_after) % h
                    nx = (mx / w - 0.5) * 2.0
                    ny = (my / h - 0.5) * 2.0
                    edge_boost = 0.25 + 0.75 * clamp01(math.hypot(nx, ny) / 0.82)
                    c_raw = ribbon_palette[int(mote_col_idx[i])]
                    col = (c_raw[0] * 0.65 * edge_boost, c_raw[1] * 0.65 * edge_boost, c_raw[2] * 0.65 * edge_boost)
                    cv2.circle(mote_layer, (int(mx), int(my)), int(mote_sz[i]), col, -1, cv2.LINE_AA)

                frame += cv2.GaussianBlur(mote_layer, (0, 0), sigmaX=1.5, sigmaY=1.5)

                # Residual whiteout tail (first 150ms after 2400ms) blends seamlessly with Celebration3D veil
                tail_white = 1.0 - smoothstep(0.0, 0.15, dt_after)
                if tail_white > 0.0:
                    frame = frame * (1.0 - tail_white * 0.88) + 4.8 * (tail_white ** 1.5)
                frame = add_multipass_bloom(frame, threshold=0.72, strength=0.32)
                rgb = filmic_tonemap(frame, exposure=1.02)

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
