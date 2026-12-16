# Rendering Notes — Hollow Purple: Unlimited (`ac_anime_gojo_purple`)

> **Status:** Pre-production engineering blueprint (ready to execute once approved).

## 1. Visual Plates Strategy
- **Plate A (`bg_convergence.jpg` — `1280×720`):** Deep midnight-indigo anime sky dome with distant torn storm clouds and subtle celestial horizon glow, zero characters, zero text, clear negative space in center for Blue/Red/Purple orbs.
- **Plate B (`bg_aftermath.jpg` — `1280×720`):** Post-detonation luminous violet-indigo astral horizon with serene drifting cloud ribbons and a darker, uncluttered central field (`32–42%` luminance) so SchoolJudge's `ACCEPTED` badge and metrics pop cleanly.

## 2. Key Compositor Techniques (`scripts/render_hollow_purple_cutscene.py`)
- **Precomputed Grids (`float32`):** Build normalized `X, Y, R, THETA` coordinate matrices once at startup (`1280×720`).
- **Dual-Orb Spiral Trajectory (`t in [0.0, 2.25s]`):**
  - Angular velocity accelerates via `theta(u) = 0.25 + 4.8 * u**2.1`.
  - Orbital separation shrinks via `sep(u) = 0.30 * (1 - u**2.4)` until both orbs collide at `(0, 0)` at `u = 1.0` (`2.25s`).
- **Gravitational Lensing (`cv2.remap`):**
  - Compute inverse radial pull + slight rotational twist around the merged center during `t in [1.35s, 2.36s]` so Plate A visibly warps as Hollow Purple forms.
- **3-Pass Energy Cores (Linear Float32):**
  - Blue orb: `#0ea5e9` outer halo → `#38bdf8` plasma ring → `#ffffff` core.
  - Red orb: `#dc2626` outer halo → `#ff1e42` plasma ring → `#ffffff` core.
  - Merged Hollow Purple: `#6d28d9` outer corona → `#c084fc` turbulent rim → `#f5d0fe` inner ring → `#ffffff` singularity core + horizontal anamorphic streak.
- **Branching Lightning Arcs:** Deterministic midpoint-displacement polylines (`rng` re-seeded every 2 frames for crisp 30fps anime-on-twos electric snap) drawn on an additive layer.
- **Impact Frames (`frames 140–141`):** Thresholded high-contrast B&W radial ink burst + inverted vignette.
- **Tone-Mapping & Bloom:** 3-octave downsampled bloom (`sigma = 6, 24, 64` equivalent) + exponential filmic tone-map (`1 - exp(-x * 1.15)`).

## 3. Prerequisites Verified on Windows Host
- **Installed:** `Python`, `NumPy`, `OpenCV (cv2)`, `SciPy`, `Pillow (PIL)`, `imageio`.
- **To Install Before Full Encode:** `pip install imageio-ffmpeg` (provides bundled `ffmpeg` binary for H.264 `yuv420p` + AAC MP4 encoding without system-wide PATH changes).

## 4. Integration Plan (After Render & Contact-Sheet QA Pass)
1. Save verified master video to `public/cutscenes/hollow_purple.mp4` (`<= 2.5 MB`).
2. Create `src/components/VfxStudio/bundledCutsceneVideos.ts` from `templates/cutscene-config-template.ts` with `ac_anime_gojo_purple` (`revealAtMs: 2450`, `totalDurationMs: 4400`, `endFlashMode: 'whiteout'`).
3. Wire Tier-4 fallback in `src/components/Celebration3D.tsx` strictly after `payload.videoUrl`, `localBinding`, and `serverMatch`.
4. Add unit test assertions in `tests/cutscene-videos.test.cjs` confirming priority order and suppression invariants.
