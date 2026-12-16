"""
Reusable Offline 60 FPS Anime Cutscene Render Template for SchoolJudge.
Uses Python + NumPy + OpenCV + SciPy + Pillow + FFmpeg (raw RGB24 pipe + WAV mux).

Usage:
  python scripts/render_<slug>_cutscene.py --preview   # Fast 640x360 @ 30fps draft + contact sheet
  python scripts/render_<slug>_cutscene.py --full      # Final 1280x720 @ 60fps MP4 + contact sheet
"""

from __future__ import annotations

import argparse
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

# ---------------------------------------------------------------------------
# 1. SINGLE SOURCE OF TRUTH TIMING & OUTPUT CONFIG
# ---------------------------------------------------------------------------
CONFIG = {
    "slug": "example_cutscene",
    "width": 1280,
    "height": 720,
    "fps": 60,
    "duration_ms": 4400,
    "reveal_at_ms": 2450,      # Must stay within [300, duration_ms - 700]
    "sample_rate": 48000,
    "seed": 42,
    "output_mp4": "public/cutscenes/example_cutscene.mp4",
    "contact_sheet_png": "scripts/cutscene_assets/example_cutscene/contact_sheet.png",
    "contact_timestamps_ms": [350, 1250, 2100, 2340, 2460, 3400],
}


def find_ffmpeg() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg  # type: ignore
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        raise RuntimeError(
            "FFmpeg not found. Install via `pip install imageio-ffmpeg` or `winget install Gyan.FFmpeg`."
        )


def filmic_tonemap(linear_rgb: np.ndarray, exposure: float = 1.15) -> np.ndarray:
    """Soft filmic tone-map from linear float32 [0, +inf) to uint8 [0, 255]."""
    mapped = 1.0 - np.exp(-np.clip(linear_rgb, 0.0, None) * exposure)
    return np.clip(mapped * 255.0, 0, 255).astype(np.uint8)


def add_multipass_bloom(linear_rgb: np.ndarray, threshold: float = 0.72, strength: float = 0.5) -> np.ndarray:
    """Fast 3-octave downsampled bloom in linear float32 space."""
    h, w = linear_rgb.shape[:2]
    luma = 0.2126 * linear_rgb[:, :, 0] + 0.7152 * linear_rgb[:, :, 1] + 0.0722 * linear_rgb[:, :, 2]
    mask = np.clip((luma - threshold) / max(1e-5, 1.0 - threshold), 0.0, 1.0)[:, :, None]
    bright = linear_rgb * mask

    b1 = cv2.GaussianBlur(bright, (0, 0), sigmaX=6, sigmaY=6)
    small = cv2.resize(bright, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    b2 = cv2.resize(cv2.GaussianBlur(small, (0, 0), sigmaX=6, sigmaY=6), (w, h), interpolation=cv2.INTER_LINEAR)
    b3 = cv2.resize(cv2.GaussianBlur(small, (0, 0), sigmaX=16, sigmaY=16), (w, h), interpolation=cv2.INTER_LINEAR)
    return linear_rgb + (0.45 * b1 + 0.35 * b2 + 0.25 * b3) * strength


def apply_chromatic_aberration(rgb: np.ndarray, shift_px: float) -> np.ndarray:
    """Subtle horizontal RGB split during climax impact frames."""
    if shift_px < 0.5:
        return rgb
    s = int(round(shift_px))
    out = rgb.copy()
    out[:, s:, 0] = rgb[:, :-s, 0]   # Red outward
    out[:, :-s, 2] = rgb[:, s:, 2]   # Blue inward
    return out


def synthesize_audio_wav(wav_path: Path, duration_ms: int, reveal_at_ms: int, sr: int = 48000) -> None:
    """Generate sample-accurate 4-layer stereo SFX synced to reveal_at_ms."""
    n = int(sr * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sr)
    reveal_s = reveal_at_ms / 1000.0
    detonate_s = max(0.1, reveal_s - 0.04)

    # 1. Rising energy hum -> vacuum drop right before impact
    freq = 120.0 + 380.0 * np.clip(t / max(0.1, detonate_s), 0.0, 1.0) ** 2.2
    phase = 2.0 * np.pi * np.cumsum(freq) / sr
    riser = 0.22 * np.sin(phase) * np.clip(t / 0.4, 0.0, 1.0)
    riser *= np.where(t < detonate_s - 0.06, 1.0, np.where(t < detonate_s, 0.08, 0.0))

    # 2. Sub-bass detonation punch at detonate_s
    dt_boom = np.clip(t - detonate_s, 0.0, None)
    boom_active = (t >= detonate_s).astype(np.float32)
    boom_freq = 38.0 + 110.0 * np.exp(-dt_boom * 9.5)
    boom_phase = 2.0 * np.pi * np.cumsum(boom_freq * boom_active) / sr
    boom = 0.72 * np.tanh(1.6 * np.sin(boom_phase)) * np.exp(-dt_boom * 3.2) * boom_active

    # 3. Crystalline aftermath resolution chord at reveal_at_ms + 40ms
    dt_chime = np.clip(t - (reveal_s + 0.04), 0.0, None)
    chime_active = (t >= reveal_s + 0.04).astype(np.float32)
    chime = (
        0.16 * np.sin(2.0 * np.pi * 523.25 * dt_chime)
        + 0.14 * np.sin(2.0 * np.pi * 783.99 * dt_chime)
        + 0.10 * np.sin(2.0 * np.pi * 1174.66 * dt_chime)
    ) * np.exp(-dt_chime * 2.1) * chime_active

    mono = riser + boom + chime
    # Smooth 250 ms tail fade-out
    fade_samples = min(n, int(sr * 0.25))
    mono[-fade_samples:] *= np.linspace(1.0, 0.0, fade_samples, dtype=np.float32)

    peak = float(np.max(np.abs(mono))) or 1.0
    mono = (mono / peak) * 0.84  # ~ -1.5 dBFS headroom
    stereo = np.stack([mono, mono], axis=1)
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)

    wav_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def render_frame(frame_idx: int, total_frames: int, w: int, h: int, fps: int) -> np.ndarray:
    """Override this function per cutscene to composite L0..L7 layers into uint8 RGB."""
    t_ms = (frame_idx / float(fps)) * 1000.0
    frame = np.zeros((h, w, 3), dtype=np.float32)
    # Placeholder gradient — replace with actual multi-layer anime VFX compositor
    progress = frame_idx / max(1, total_frames - 1)
    frame[:, :, 0] = 0.08 + 0.35 * progress
    frame[:, :, 2] = 0.15 + 0.45 * (1.0 - progress)
    if abs(t_ms - CONFIG["reveal_at_ms"]) < 40:
        frame[:, :, :] = 3.0
    frame = add_multipass_bloom(frame)
    return filmic_tonemap(frame)


def save_contact_sheet(captures: List[Tuple[int, np.ndarray]], out_path: Path) -> None:
    if not captures:
        return
    cols, rows = 3, 2
    tw, th = 426, 240
    sheet = Image.new("RGB", (cols * tw, rows * th), (8, 10, 18))
    draw = ImageDraw.Draw(sheet)
    for idx, (t_ms, rgb) in enumerate(captures[: cols * rows]):
        r, c = divmod(idx, cols)
        tile = Image.fromarray(rgb).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 118, r * th + 28], fill=(0, 0, 0))
        draw.text((c * tw + 12, r * th + 10), f"t = {t_ms} ms", fill=(255, 255, 255))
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
    total_frames = int(round((CONFIG["duration_ms"] / 1000.0) * fps))

    ffmpeg_exe = find_ffmpeg()
    out_mp4 = Path(CONFIG["output_mp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_tmp = out_mp4.with_suffix(".tmp.wav")

    synthesize_audio_wav(wav_tmp, CONFIG["duration_ms"], CONFIG["reveal_at_ms"], CONFIG["sample_rate"])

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
            rgb = render_frame(f, total_frames, w, h, fps)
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
