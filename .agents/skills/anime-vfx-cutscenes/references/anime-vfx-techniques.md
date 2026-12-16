# Anime VFX Engineering Techniques (Multi-Layer Compositing)

This reference catalogs reusable, layered anime VFX techniques for offline Python (`NumPy` + `OpenCV` + `SciPy` + `Pillow`) compositing. Never build an entire attack out of a single flat gradient or naive polygon loop — stack independent optical layers.

## 1. Layer Stack Order (Back to Front)
1. **L0 — Sky / Environment Plate:** High-resolution illustrated 16:9 backdrop (`image-generator` plate) with subtle parallax pan/zoom and atmospheric color grading.
2. **L1 — Space Distortion (`cv2.remap`):** Gravitational lensing, shockwave ring refraction, or heat-haze warp applied directly to L0.
3. **L2 — Volumetric Atmosphere & God-Rays:** Radial light shafts, nebula clouds, and depth haze composited via `screen` or `add`.
4. **L3 — Energy Cores (3-Pass Cel Glow):**
   - *Outer Corona:* Wide soft Gaussian halo (`sigma = 48–90`, saturated hue, `add` blend).
   - *Mid-Tone Plasma Body:* Crisp-edged cel band with animated FBM / procedural noise turbulence.
   - *Hot White Core:* Pure `#FFFFFF` inner disc (`25–40%` of core radius) with subtle high-frequency pulse.
5. **L4 — Lightning Arcs & Energy Trails:** Midpoint-displacement jagged bolts (2–3 branching levels) rendered with a thick colored glow pass + 1–2 px white core pass.
6. **L5 — Particle Systems (2 Depth Planes):**
   - *Inward Spiraling Motes:* Drawn toward the convergence point during Anticipation/Buildup with velocity-aligned motion streaks.
   - *Explosive Debris & Sparks:* Radial burst on impact with drag (`v *= 0.94`), gravity drift, and soft bokeh blur on foreground particles.
7. **L6 — Speed Lines & Radial Motion Blur:** High-contrast anime focus lines around the outer 35% of the frame during climax buildup.
8. **L7 — Cinema Post-Processing:**
   - **Multi-Pass Bloom:** Extract highlights above luminance threshold `0.72`, blur at 3 octaves (`sigma = 8, 24, 64`), and additively blend (`0.35–0.65`).
   - **Chromatic Aberration:** Shift R channel outward `+2..8 px` and B channel inward `-2..8 px` radially during high-energy frames (0 px during calm aftermath).
   - **Anamorphic Horizontal Flare:** Stretched horizontal Gaussian streak (`sigma_x = 140, sigma_y = 3`) across peak energy cores.
   - **Impact Frames (`Shougeki-e`):** 1–2 frames of thresholded high-contrast B&W + bold radial ink spikes right before whiteout.

## 2. Verified Mathematical Primitives (NumPy / OpenCV)
- **Gravitational Lensing (`cv2.remap`):**
  For a singularity at `(cx, cy)` with radius `R` and strength `k`:
  - Compute pixel offset `(dx, dy)` and distance `r = sqrt(dx² + dy²)`.
  - Apply radial displacement `pull = k * exp(-(r / R)²) * (1 - exp(-(r / (0.25*R))²))` plus optional tangential swirl `theta_twist` so background stars and clouds physically bend around the energy orb.
- **Additive & Screen Blending in Linear Light:**
  - Always perform additive bloom and glow accumulation in `float32` (`[0.0, 1.0+]`), then apply soft filmic tone-mapping (`x / (1 + x)` or `1 - exp(-exposure * x)`) before converting to `uint8`. This prevents ugly flat clipping and preserves vibrant anime saturation around white-hot cores.
- **Deterministic Seeding:** Always seed `np.random.default_rng(seed)` so re-renders are 100% reproducible when tuning timing or exposure.

## 3. Unique Identity Rule
No two SchoolJudge cutscenes may be simple hue-shifts of each other. Vary at least three axes:
1. **Energy geometry** (twin converging spheres vs. diagonal katana slash vs. vertical astral pillar).
2. **Distortion signature** (gravitational swirl vs. shattered glass facets vs. vertical heat mirage).
3. **Aftermath mood** (violet void horizon vs. crimson mirror sea vs. golden dawn clouds).
