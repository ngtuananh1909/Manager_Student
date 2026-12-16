# Quality Report — Hollow Purple: Unlimited (`ac_anime_gojo_purple`)

> **Stage Status:** `PRODUCTION_VERIFIED` — Offline 60 FPS video rendered, visually audited via `3×2` contact sheet, and integrated as Tier-4 bundled default in `Celebration3D.tsx`.

## 1. Stream & Encoding Metrics (Measured from FFmpeg)
| Metric | Target | Measured | Verdict |
|---|---|---|---|
| **Output Path** | `public/cutscenes/hollow_purple.mp4` | `public/cutscenes/hollow_purple.mp4` (copied to `dist/cutscenes/`) | **PASS** |
| **Resolution & FPS** | `1280×720 @ 60 fps` CFR | `1280×720`, `60 fps` progressive (`264 frames`, `4.40 s`) | **PASS** |
| **Video Codec & PixFmt** | `h264`, `yuv420p`, High@L4.1 | `h264 (avc1)`, `yuv420p(tv, progressive)`, High@L4.1, `3617 kb/s` | **PASS** |
| **Faststart (`moov`)** | `-movflags +faststart` | Second pass moved `moov` atom to byte 0 | **PASS** |
| **Audio Stream** | Stereo AAC `48 kHz` | `aac (LC)`, `48000 Hz`, stereo, `128 kb/s`, `4.40 s` | **PASS** |
| **File Size** | `<= 2.5 MB` | **`1.98 MB`** (`2024 KiB`) | **PASS** |

## 2. Visual QA Audit (`scripts/cutscene_assets/hollow_purple/contact_sheet.png`)
- **Frame 1 — Anticipation (`t = 350 ms`):** Crisp Shibuya-style dark clouds & city skyline; Lapse Blue (left) & Reversal Red (right) orbs cleanly separated with inward swirling sparks; zero black corners. **PASS**
- **Frame 2 — Convergence (`t = 1450 ms`):** Spiral acceleration + visible gravitational lensing + sharp branching lightning arcs. **PASS**
- **Frame 3 — Hollow Purple (`t = 2120 ms`):** Blazing violet singularity core, concentric shockwave ring, horizontal anamorphic lens flare, and peripheral anime speed lines. **PASS**
- **Frame 4 — Impact Frame (`t = 2345 ms`):** High-contrast inverted `shougeki-e` black singularity core with electric violet rim + chromatic RGB edge split. **PASS**
- **Frame 5 — Whiteout/Reveal (`t = 2455 ms`):** Clean pure `#ffffff` whiteout locked to `.c3d-video-flash-veil` peak (`2310 ms -> 2540 ms`) for seamless handoff to SchoolJudge's `AC` UI at `2450 ms`. **PASS**
- **Frame 6 — Aftermath (`t = 3450 ms`):** Calm deep-violet starry center framed by luminous lavender/cyan clouds and drifting stardust; zero embedded text; high contrast for `ACCEPTED` / `AC` UI. **PASS**

## 3. Integration & Automated Verification (`4/4 PASS`)
- **Priority Preserved:** `payload.videoUrl -> local IndexedDB -> teacher LAN -> BUNDLED_CUTSCENE_VIDEOS ('./cutscenes/hollow_purple.mp4') -> WebGL/Canvas fallback` in `src/components/Celebration3D.tsx`.
- **Accessibility & Exam Safety:** `isOfficialExam` and `reducedMotion` force `videoUrl = null`; `<video onError>` falls back to WebGL/Canvas; `Esc` / click-to-skip intact.
- `node --test tests/cutscene-config.test.cjs tests/cutscene-videos.test.cjs tests/cosmetics-gacha-avatar.test.cjs` — **PASS** (`0.90s`)
- `npm run typecheck` — **PASS** (`2.36s`)
- `npx oxlint src/components/Celebration3D.tsx src/components/VfxStudio/bundledCutsceneVideos.ts` — **PASS** (`2.12s`)
- `npm run build` — **PASS** (`4.42s`)
