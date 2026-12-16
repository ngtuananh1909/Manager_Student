#!/usr/bin/env python3
"""
Reusable Anime / 3D Emblem Alpha Extraction & 256x256 PNG Export Pipeline.
Uses Pillow + NumPy for border flood-fill matte removal, smooth anti-aliased
alpha feathering, matte de-spilling, square centering/padding, and
premultiplied LANCZOS downsampling to crisp 256x256 RGBA PNGs.
"""

from __future__ import annotations

import argparse
from collections import deque
import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageFilter


def estimate_corner_bg(rgb: np.ndarray, patch: int = 8) -> np.ndarray:
    h, w, _ = rgb.shape
    p = min(patch, max(1, h // 10), max(1, w // 10))
    corners = np.concatenate(
        [
            rgb[:p, :p].reshape(-1, 3),
            rgb[:p, -p:].reshape(-1, 3),
            rgb[-p:, :p].reshape(-1, 3),
            rgb[-p:, -p:].reshape(-1, 3),
        ],
        axis=0,
    )
    return np.median(corners, axis=0)


def flood_fill_border(is_bg_candidate: np.ndarray) -> np.ndarray:
    """4-connected BFS flood fill starting from all border candidate pixels."""
    h, w = is_bg_candidate.shape
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        if is_bg_candidate[0, x] and not visited[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_candidate[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))

    for y in range(1, h - 1):
        if is_bg_candidate[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_candidate[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    cand = is_bg_candidate
    while q:
        y, x = q.popleft()
        if y > 0 and cand[y - 1, x] and not visited[y - 1, x]:
            visited[y - 1, x] = True
            q.append((y - 1, x))
        if y + 1 < h and cand[y + 1, x] and not visited[y + 1, x]:
            visited[y + 1, x] = True
            q.append((y + 1, x))
        if x > 0 and cand[y, x - 1] and not visited[y, x - 1]:
            visited[y, x - 1] = True
            q.append((y, x - 1))
        if x + 1 < w and cand[y, x + 1] and not visited[y, x + 1]:
            visited[y, x + 1] = True
            q.append((y, x + 1))

    return visited


def dilate_mask(mask: np.ndarray, iterations: int = 1) -> np.ndarray:
    out = mask.copy()
    for _ in range(iterations):
        padded = np.pad(out, 1, mode="constant", constant_values=False)
        out = (
            padded[:-2, 1:-1]
            | padded[2:, 1:-1]
            | padded[1:-1, :-2]
            | padded[1:-1, 2:]
            | padded[:-2, :-2]
            | padded[:-2, 2:]
            | padded[2:, :-2]
            | padded[2:, 2:]
            | out
        )
    return out


def find_enclosed_holes(
    hole_candidate: np.ndarray,
    exterior_mask: np.ndarray,
    min_area: int = 64,
) -> np.ndarray:
    """Find enclosed background holes (e.g. wing/ring gaps) with area >= min_area."""
    h, w = hole_candidate.shape
    cand = hole_candidate & (~exterior_mask)
    visited = np.zeros((h, w), dtype=bool)
    holes = np.zeros((h, w), dtype=bool)
    ys, xs = np.where(cand)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        q: deque[tuple[int, int]] = deque([(sy, sx)])
        visited[sy, sx] = True
        comp: list[tuple[int, int]] = []
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            if y > 0 and cand[y - 1, x] and not visited[y - 1, x]:
                visited[y - 1, x] = True
                q.append((y - 1, x))
            if y + 1 < h and cand[y + 1, x] and not visited[y + 1, x]:
                visited[y + 1, x] = True
                q.append((y + 1, x))
            if x > 0 and cand[y, x - 1] and not visited[y, x - 1]:
                visited[y, x - 1] = True
                q.append((y, x - 1))
            if x + 1 < w and cand[y, x + 1] and not visited[y, x + 1]:
                visited[y, x + 1] = True
                q.append((y, x + 1))
        if len(comp) >= min_area:
            for cy, cx in comp:
                holes[cy, cx] = True
    return holes


def extract_matte_rgba(
    img: Image.Image,
    hard_thresh: float = 14.0,
    soft_thresh: float = 38.0,
    feather_radius: float = 0.75,
    punch_holes: bool = False,
    hole_thresh: float = 10.0,
    hole_min_area: int = 80,
) -> Image.Image:
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba, dtype=np.float32)
    h, w, _ = arr.shape
    existing_alpha = arr[:, :, 3]

    p = min(6, max(1, h // 12), max(1, w // 12))
    corner_alpha = np.mean(
        [
            np.mean(existing_alpha[:p, :p]),
            np.mean(existing_alpha[:p, -p:]),
            np.mean(existing_alpha[-p:, :p]),
            np.mean(existing_alpha[-p:, -p:]),
        ]
    )
    if corner_alpha < 16.0 and np.max(existing_alpha) > 200.0:
        return rgba

    rgb = arr[:, :, :3]
    bg_rgb = estimate_corner_bg(rgb)
    diff = np.abs(rgb - bg_rgb[None, None, :])
    max_diff = np.max(diff, axis=2)

    bg_cand = max_diff <= hard_thresh
    exterior_bg = flood_fill_border(bg_cand)

    if punch_holes:
        hole_cand = max_diff <= hole_thresh
        holes_bg = find_enclosed_holes(hole_cand, exterior_bg, min_area=hole_min_area)
        bg_mask = exterior_bg | holes_bg
    else:
        bg_mask = exterior_bg

    fg_mask = ~bg_mask
    bg_dilated_1 = dilate_mask(bg_mask, 1)
    bg_dilated_2 = dilate_mask(bg_dilated_1, 1)
    edge_fg = fg_mask & bg_dilated_2

    alpha = np.where(fg_mask, 1.0, 0.0).astype(np.float32)

    if soft_thresh > hard_thresh:
        t = np.clip((max_diff - hard_thresh) / (soft_thresh - hard_thresh), 0.0, 1.0)
        smooth_t = t * t * (3.0 - 2.0 * t)
        alpha = np.where(edge_fg & (max_diff < soft_thresh), smooth_t, alpha)

    if feather_radius > 0:
        alpha_img = Image.fromarray(np.clip(alpha * 255.0, 0, 255).astype(np.uint8), mode="L")
        blurred = (
            np.asarray(
                alpha_img.filter(ImageFilter.GaussianBlur(radius=feather_radius)),
                dtype=np.float32,
            )
            / 255.0
        )
        ribbon = (bg_dilated_1 & fg_mask) | (bg_mask & dilate_mask(fg_mask, 1))
        alpha = np.where(ribbon, blurred, alpha)
        alpha = np.where(bg_mask & ~dilate_mask(fg_mask, 1), 0.0, alpha)

    out_rgb = rgb.copy()
    semi = (alpha > 0.02) & (alpha < 0.98)
    denom = np.maximum(alpha, 0.35)[:, :, None]
    unpremul = bg_rgb[None, None, :] + (rgb - bg_rgb[None, None, :]) / denom
    out_rgb = np.where(semi[:, :, None], np.clip(unpremul, 0.0, 255.0), out_rgb)

    out_rgba = np.dstack([out_rgb, np.clip(alpha * 255.0, 0, 255.0)]).astype(np.uint8)
    return Image.fromarray(out_rgba, mode="RGBA")


def crop_pad_and_resize(
    rgba_img: Image.Image,
    target_size: int = 256,
    fill_ratio: float = 0.88,
    alpha_cutoff: int = 10,
) -> Image.Image:
    arr = np.asarray(rgba_img, dtype=np.uint8)
    alpha = arr[:, :, 3]
    ys, xs = np.where(alpha >= alpha_cutoff)
    if len(xs) == 0 or len(ys) == 0:
        return rgba_img.resize((target_size, target_size), Image.Resampling.LANCZOS)

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cropped = rgba_img.crop((x0, y0, x1, y1))

    cw, ch = cropped.size
    side = max(cw, ch)
    padded_side = max(side, int(round(side / fill_ratio)))

    canvas = Image.new("RGBA", (padded_side, padded_side), (0, 0, 0, 0))
    paste_x = (padded_side - cw) // 2
    paste_y = (padded_side - ch) // 2
    canvas.paste(cropped, (paste_x, paste_y))

    c_arr = np.asarray(canvas, dtype=np.float32)
    a = c_arr[:, :, 3:4] / 255.0
    premul_rgb = c_arr[:, :, :3] * a

    rgb_res = np.stack(
        [
            np.asarray(
                Image.fromarray(np.clip(premul_rgb[:, :, c], 0, 255).astype(np.uint8), mode="L").resize(
                    (target_size, target_size), Image.Resampling.LANCZOS
                ),
                dtype=np.float32,
            )
            for c in range(3)
        ],
        axis=2,
    )
    a_res = (
        np.asarray(
            Image.fromarray(c_arr[:, :, 3].astype(np.uint8), mode="L").resize(
                (target_size, target_size), Image.Resampling.LANCZOS
            ),
            dtype=np.float32,
        )
        / 255.0
    )

    safe_a = np.maximum(a_res[:, :, None], 1e-4)
    final_rgb = np.where(a_res[:, :, None] > 0.004, rgb_res / safe_a, 0.0)
    final_arr = np.dstack(
        [
            np.clip(np.round(final_rgb), 0, 255).astype(np.uint8),
            np.clip(np.round(a_res * 255.0), 0, 255).astype(np.uint8),
        ]
    )
    return Image.fromarray(final_arr, mode="RGBA")


def process_one(
    src_path: Path,
    dst_path: Path,
    size: int = 256,
    hard_thresh: float = 14.0,
    soft_thresh: float = 38.0,
    fill_ratio: float = 0.88,
    punch_holes: bool = False,
    hole_thresh: float = 10.0,
) -> dict:
    with Image.open(src_path) as im:
        orig_size = im.size
        matted = extract_matte_rgba(
            im,
            hard_thresh=hard_thresh,
            soft_thresh=soft_thresh,
            punch_holes=punch_holes,
            hole_thresh=hole_thresh,
        )
        out = crop_pad_and_resize(matted, target_size=size, fill_ratio=fill_ratio)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst_path, format="PNG", optimize=True)

    arr = np.asarray(out)
    transparent_pct = float(np.mean(arr[:, :, 3] == 0) * 100.0)
    opaque_pct = float(np.mean(arr[:, :, 3] >= 200) * 100.0)
    return {
        "src": str(src_path),
        "dst": str(dst_path),
        "orig_size": orig_size,
        "out_size": out.size,
        "transparent_pct": round(transparent_pct, 1),
        "opaque_pct": round(opaque_pct, 1),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert emblem renders to clean 256x256 transparent PNGs.")
    parser.add_argument("--in", dest="src", help="Input image path")
    parser.add_argument("--out", dest="dst", help="Output PNG path")
    parser.add_argument("--batch", help="JSON file mapping [{src, dst, ...}, ...] or {id: src} with --out-dir")
    parser.add_argument("--out-dir", help="Output directory when --batch maps id -> src")
    parser.add_argument("--size", type=int, default=256, help="Output square size (default: 256)")
    parser.add_argument("--thresh", type=float, default=14.0, help="Flood-fill background threshold (default: 14)")
    parser.add_argument("--soft-thresh", type=float, default=38.0, help="Soft anti-alias edge threshold (default: 38)")
    parser.add_argument("--fill-ratio", type=float, default=0.88, help="Target emblem fill ratio in square (default: 0.88)")
    parser.add_argument("--punch-holes", action="store_true", help="Punch enclosed pure-black holes")
    parser.add_argument("--hole-thresh", type=float, default=10.0, help="Enclosed hole threshold (default: 10)")
    args = parser.parse_args()

    jobs: list[dict] = []
    if args.src and args.dst:
        jobs.append({"src": Path(args.src), "dst": Path(args.dst)})
    elif args.batch:
        data = json.loads(Path(args.batch).read_text(encoding="utf-8-sig"))
        if isinstance(data, list):
            for item in data:
                jobs.append(
                    {
                        "src": Path(item["src"]),
                        "dst": Path(item["dst"]),
                        "thresh": item.get("thresh"),
                        "soft_thresh": item.get("soft_thresh"),
                        "punch_holes": item.get("punch_holes"),
                        "hole_thresh": item.get("hole_thresh"),
                    }
                )
        elif isinstance(data, dict):
            if not args.out_dir:
                raise SystemExit("--out-dir is required when --batch is a dict")
            out_dir = Path(args.out_dir)
            for k, v in data.items():
                jobs.append({"src": Path(v), "dst": out_dir / f"{k}.png"})
    else:
        parser.print_help()
        return 1

    results = []
    for job in jobs:
        res = process_one(
            job["src"],
            job["dst"],
            size=args.size,
            hard_thresh=job["thresh"] if job.get("thresh") is not None else args.thresh,
            soft_thresh=job["soft_thresh"] if job.get("soft_thresh") is not None else args.soft_thresh,
            fill_ratio=args.fill_ratio,
            punch_holes=bool(job["punch_holes"]) if job.get("punch_holes") is not None else args.punch_holes,
            hole_thresh=job["hole_thresh"] if job.get("hole_thresh") is not None else args.hole_thresh,
        )
        results.append(res)
        print(json.dumps(res, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
