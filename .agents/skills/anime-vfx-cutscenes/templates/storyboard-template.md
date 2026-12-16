# Storyboard Template — SchoolJudge Anime AC Cutscene

## 1. Metadata & Technical Contract
| Field | Value |
|---|---|
| **Cutscene Name** | `<Display Name>` |
| **Skin / Effect ID** | `<ac_anime_...>` |
| **Rarity / Rank Order** | `<rarity> (rankOrder >= 4)` |
| **Output File** | `public/cutscenes/<slug>.mp4` |
| **Resolution / FPS** | `1280 × 720` @ `60 FPS` (CFR, `h264`, `yuv420p`) |
| **Total Duration (`totalDurationMs`)** | `<e.g. 4400 ms>` (min `3000 ms`, max `20000 ms`) |
| **AC Reveal (`videoRevealAtMs`)** | `<e.g. 2450 ms>` (must be in `[300, totalDurationMs - 700]`) |
| **Flash Veil (`endFlashMode`)** | `whiteout` \| `fade` \| `none` |
| **Embedded Text / UI** | **NONE** (SchoolJudge renders `ACCEPTED` / `AC` UI independently) |

## 2. Synchronized Whiteout & AC Reveal Timeline (Verified `Celebration3D` Contract)
- **Video Flash Ramp:** `videoRevealAtMs - 200 ms` → peak white at `videoRevealAtMs - 40 ms`
- **CSS Veil Start (`data-flash="peak"`):** `videoRevealAtMs - 140 ms` (`120 ms ease-in`)
- **AC UI Reveal (`beat = 'impact'`):** `videoRevealAtMs` (scrim fades in over `280 ms`)
- **CSS Veil Fade Out (`data-flash="fade"`):** `videoRevealAtMs + 90 ms` → `videoRevealAtMs + 480 ms`

## 3. Key Visual Plates (`image-generator`)
1. **Plate A (Opening / Buildup Backdrop):** `<16:9 prompt — zero text, zero characters>`
2. **Plate B (Aftermath Backdrop):** `<16:9 prompt — calm darker center for AC UI contrast>`

## 4. Beat-by-Beat Shot List
| Beat | Time Range | Frames (60fps) | Camera | Visual Layers | SFX / Audio |
|---|---|---|---|---|---|
| **1. Anticipation** | `0.00s – X.XXs` | `0 – F1` | Slow push-in | L0 Sky + L3 Initial Energy | Sub-drone + harmonic swell |
| **2. Buildup / Convergence** | `X.XXs – X.XXs` | `F1 – F2` | Exp zoom + rumble | L1 Lensing + L4 Lightning + L5 Inward sparks | Pitch riser + crackle transients |
| **3. Impact Frame (`shougeki-e`)** | `X.XXs – X.XXs` | `2 frames` | Hard snap | High-contrast B&W + radial ink | 60 ms vacuum drop |
| **4. Detonation / Whiteout** | `X.XXs – reveal` | `F2 – Fr` | Shockwave punch | L3 White core + L7 Bloom + Whiteout | Sub-bass boom + air tear |
| **5. Aftermath Hold** | `reveal – end` | `Fr – Fend` | Damped settle | Plate B + calm floating embers | Crystalline AC chord + 250 ms tail fade |
