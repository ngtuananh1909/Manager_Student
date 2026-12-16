# Visual, Technical, Performance & Accessibility QA Standards

Every new or reworked video cutscene must pass all four QA pillars before being considered complete.

## 1. Visual QA (Mandatory Contact Sheet Inspection)
Generate a `3×2` labeled PNG contact sheet covering 6 exact timestamps and inspect it via `read_file`:
1. **Frame A (Anticipation ~10%):** Clean atmospheric framing, zero black corners, no clipped edges, focal energy clearly readable.
2. **Frame B (Buildup ~38%):** Escalating motion/distortion, clear visual separation between converging forces, zero banding or muddy gray wash.
3. **Frame C (Pre-Climax ~51%):** Peak tension, visible lensing/lightning/speed lines, energy core hot-white center intact.
4. **Frame D (Impact Frame `videoRevealAtMs - 100 ms`):** Crisp high-contrast `shougeki-e` silhouette (no compression mud).
5. **Frame E (Whiteout Handoff `videoRevealAtMs - 20 ms` to `videoRevealAtMs`):** Bright clean whiteout peak aligned with `.c3d-video-flash-veil` so no jarring cut is visible when switching to the aftermath plate.
6. **Frame F (Aftermath `videoRevealAtMs + 600 ms`):** Calm, darker center zone (`30–45%` luminance) with luminous outer accents so SchoolJudge's `ACCEPTED` / `AC` seal & runtime metrics achieve `>= 4.5:1` contrast.
- **Zero Embedded Text Check:** Confirm zero letters (`AC`, `ACCEPTED`, watermarks) are baked into any video frame.

## 2. Timing & Audio Sync QA
- Verify `videoRevealAtMs` falls inside `[300, totalDurationMs - 700]` and `totalDurationMs >= 3000 ms` for `rankOrder >= 4`.
- Confirm audio detonation transient aligns within `±30 ms` of the visual whiteout ramp (`videoRevealAtMs - 40 ms`).
- Confirm audio has a clean `250 ms` fade-out tail (no click/pop on unmount) and no digital clipping (`peak <= -1.0 dBFS`).

## 3. Technical & Low-End Performance QA
- Verify stream properties: `1280×720`, `60 fps` CFR, `h264`, `pix_fmt=yuv420p`, `movflags +faststart`, audio `aac 48 kHz`, file size `<= 2.5 MB` (hard ceiling `4.0 MB`).
- Verify `<video>` works under both Vite dev URL and Electron `file://` packaging (`./cutscenes/...` relative path).
- Verify `onError` cleanly falls back to Canvas/WebGL without leaving a blank black overlay.

## 4. Accessibility & Exam Focus QA (Non-Negotiable)
- `isOfficialExam === true` or `data-exam-focus="true"` → **0 overlays, 0 `<video>` elements, 0 audio**.
- `prefers-reduced-motion: reduce` or `data-reduced-motion="true"` → **no video playback**, instant calm `impact` summary card only.
- `vfxSettings.preset === 'off'` → respects user opt-out (outside explicit VFX Studio preview).
- `Esc` / click-to-skip closes the overlay immediately and stops `<video>` audio without orphan timers.
- Automated gates: `node --test tests/cutscene-config.test.cjs tests/cutscene-videos.test.cjs`, `npm run typecheck`, `npx oxlint`, `npm run build`.
