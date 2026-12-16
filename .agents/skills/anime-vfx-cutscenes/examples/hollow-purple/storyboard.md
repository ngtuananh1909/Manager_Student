# Worked Example Storyboard — Hollow Purple: Unlimited (`ac_anime_gojo_purple`)

## 1. Metadata & Technical Contract
| Field | Value |
|---|---|
| **Cutscene Name** | Hollow Purple: Unlimited |
| **Skin / Effect ID** | `ac_anime_gojo_purple` (`rarity: legendary_grandmaster`, `rankOrder: 8`, `isDefaultFree: true`) |
| **Application** | SchoolJudge (`Celebration3D.tsx`) |
| **Target Output File** | `public/cutscenes/hollow_purple.mp4` *(planned)* |
| **Resolution / FPS** | `1280 × 720` @ `60 FPS` (CFR, `h264`, `yuv420p`, `+faststart`) |
| **Total Duration (`totalDurationMs`)** | `4400 ms` (264 frames) |
| **AC Reveal (`videoRevealAtMs`)** | `2450 ms` (frame 147) |
| **Flash Veil (`endFlashMode`)** | `whiteout` |
| **Embedded Text / UI** | **NONE** — SchoolJudge renders `ACCEPTED` / `AC` UI independently at `t = 2450 ms` |

---

## 2. Verified Whiteout vs. AC Reveal Synchronization
Based on `src/components/Celebration3D.tsx` (`lines 3150–3163`) and `src/styles/celebration-3d.css` (`lines 86–108`):
- **`t = 2250 ms` (frame 135):** Video begins explosive violet-to-white core expansion.
- **`t = 2310 ms` (`videoRevealAtMs - 140 ms`, frame 139):** SchoolJudge triggers `.c3d-video-flash-veil[data-flash="peak"]` (`120 ms ease-in` → full `#ffffff` at `2430 ms`).
- **`t = 2330–2363 ms` (frames 140–141):** 2-frame high-contrast `shougeki-e` monochrome impact silhouette inside video.
- **`t = 2430 ms` (frame 146):** Video hits pure whiteout in lockstep with `.c3d-video-flash-veil` peak.
- **`t = 2450 ms` (`videoRevealAtMs`, frame 147):**
  - Video cuts cleanly under full white to the **Aftermath Void Horizon** plate.
  - SchoolJudge switches `beat` to `'impact'`, mounts the **`ACCEPTED` / `AC` UI**, and fades in `.c3d-video-scrim` (`280 ms ease-out`).
- **`t = 2540 ms` (`videoRevealAtMs + 90 ms`):** Flash veil begins `380 ms ease-out` fade, revealing both the crisp `AC` seal and the calm violet aftermath sky.
- **`t = 4400 ms` (frame 264):** Smooth `250 ms` audio tail fade completes and overlay exits.

---

## 3. Beat-by-Beat Shot List (`BLUE + RED → HOLLOW PURPLE → WHITEOUT → AC`)

| Beat | Time | Frames | Camera | Visual Layers | SFX / Audio |
|---|---|---|---|---|---|
| **1. Lapse Blue & Reversal Red** | `0.00s – 1.15s` | `0 – 69` | Slow push-in `1.00× -> 1.07×`, gentle `±1.5°` roll | Illustrated twilight-void sky plate (L0). Left orb **Lapse Blue (`#38bdf8`)** pulls inward vortex sparks; right orb **Reversal Red (`#ff1e42`)** radiates outward pressure ripples. Subtle twin horizontal anamorphic flares. | Deep 55 Hz sub-drone + dual detuned harmonic charge swells (L/R stereo panned). |
| **2. Spiral Convergence & Lensing** | `1.15s – 2.25s` | `69 – 135` | Exponential zoom `1.07× -> 1.24×`, rising 22 Hz micro-shake (`1.5 -> 5 px`) | Blue & Red orbs orbit inward along a tightening logarithmic spiral, merging at center into **Hollow Purple (`#a855f7` / `#f0abfc` / `#ffffff` core)**. Real `cv2.remap` gravitational lensing bends background clouds & stars; branching violet-cyan lightning arcs snap outward; peripheral speed lines intensify. | Rising bandpass FM swell + sharp stereo electrical crackle transients. |
| **3. Impact Frame (`Shougeki-e`)** | `2.25s – 2.36s` | `135 – 141` | Hard lock-on snap + `18 px` impact punch | 2 frames (`140–141`) of stark high-contrast B&W radial ink explosion + electric violet rim flash + `6 px` chromatic aberration split. | **60 ms vacuum silence drop** (`-24 dB`) right before detonation for maximum perceived punch. |
| **4. Hollow Purple Detonation → Whiteout** | `2.36s – 2.45s` | `142 – 147` | Shockwave punch (`1.24× -> 1.06×`) + damped shake | Expanding shockwave ring + 3-octave additive bloom floods frame to pure `#ffffff`, locking seamlessly into `.c3d-video-flash-veil` peak. | Massive pitch-dropping sub-bass boom (`145 Hz -> 36 Hz`) + filtered air-tear noise burst. |
| **5. Aftermath Void Hold (`AC` Reveal)** | `2.45s – 4.40s` | `147 – 264` | Calm damped settle `1.06× -> 1.00×`, zero shake | Switches under whiteout to calm twilight-violet aftermath sky plate (darker center `32–42%` luminance, luminous lavender-cyan rim horizon + slow drifting glowing dust motes). SchoolJudge displays `ACCEPTED` / `AC` UI cleanly on top. | Shimmering major-9th crystalline victory chord at `2490 ms` + airy reverb tail fading smoothly out over final `250 ms`. |
