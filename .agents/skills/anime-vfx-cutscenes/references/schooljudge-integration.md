# SchoolJudge Integration Reference (`Celebration3D` & Cutscene Video System)

> **Accuracy Rule:** This document strictly separates **Verified Existing Behavior** (confirmed directly in source code) from **Planned / Recommended Additions**.

---

## 1. Verified Existing Architecture

### A. Key Source Files
- **Playback & Choreography:** `src/components/Celebration3D.tsx`
- **Overlay Styles & Flash Veil:** `src/styles/celebration-3d.css`
- **Client IndexedDB Video Cache:** `src/components/VfxStudio/cutsceneVideoStore.ts`
- **LAN Server Video Streaming:** `server/cutsceneVideos.cjs` (`GET /api/cutscenes/videos`, `GET|HEAD /api/cutscenes/videos/stream/:fileName` with HTTP `206` Range, max `120 MB`)
- **Settings & Studio UI:** `src/components/VfxStudio/vfxConfig.ts`, `src/components/VfxStudio/VfxStudioModal.tsx`

### B. Verified Playback Resolution Order (`Celebration3D.tsx:3010–3028`)
Currently, `Celebration3D.tsx` resolves `rawCandidateUrl` in **3 tiers**:
1. `payload.videoUrl` (explicit preview/trigger override)
2. `vfxSettings.customCutsceneVideos[effectKey]` or `['__default__']` (student/teacher personal local file stored in IndexedDB under `idb:<key>`)
3. `serverVideosRef.current` matching `acEffectId === effectKey` or `'__default__'` (teacher-uploaded LAN clip)
4. If none match (or `onError` sets `videoFailed = true`), falls back to `<WebGLVfxCanvas>` (`rankOrder >= 4`) + `<canvas ref={canvasRef}>`.

### C. Verified Whiteout vs. AC Reveal Timing (`Celebration3D.tsx:3036–3059, 3150–3163`)
**CRITICAL:** Whiteout start and AC UI reveal are **NOT the same timestamp**!
- `resolvedVideoTotal` is clamped to `[minTotalFloor, 20000]` (`minTotalFloor = 3000 ms` when `rankOrder >= 4 && !reduced`).
- `videoRevealAtMs` is clamped to `[300, resolvedVideoTotal - 700]`.
- Exact choreography sequence when `videoUrl && !reduced`:
  1. `t = 0 ms`: `beat = 'anticipation'`, `<video>` plays (`object-fit: cover`, `z-index: 1`).
  2. `t = Math.max(50, videoRevealAtMs - 140)`: `.c3d-video-flash-veil` (`z-index: 8`, `#ffffff` for `whiteout`, `#03050c` for `fade`) transitions to `data-flash="peak"` (`opacity: 1` over `120 ms ease-in`, reaching full white at `videoRevealAtMs - 20 ms`).
  3. `t = videoRevealAtMs` (`rankBreakEndMs`): `beat` switches to `'impact'` — **SchoolJudge renders the `AC` / `ACCEPTED` UI** AND `.c3d-video-scrim` (`z-index: 2`) fades in a dark radial vignette (`280 ms ease-out`) to guarantee text contrast over the aftermath video.
  4. `t = videoRevealAtMs + 90 ms`: flash veil switches to `data-flash="fade"` (`opacity: 0` over `380 ms ease-out`), revealing the `AC` UI + aftermath scene cleanly.
  5. `t = videoRevealAtMs + 480 ms`: flash veil resets to `data-flash="none"`.
  6. `t = impactEndMs -> resolvedVideoTotal`: `beat = 'exit'`, overlay closes cleanly.

### D. Verified Audio, Safety & Accessibility Invariants
- **Audio:** `Celebration3D.tsx:3112` skips `playCutsceneAudio()` whenever `videoUrl` is truthy. `<video>` uses `muted={burst.videoMuted}` and `el.volume = burst.videoVolume`. If unmuted `.play()` is rejected by browser autoplay policy, `onLoadedMetadata` automatically sets `el.muted = true` and retries `.play()`.
- **Exam Suppression (Mandatory):** `videoUrl` is forced to `null` when `payload.isOfficialExam` is true (and `Celebration3D` suppresses all overlays/audio when `isOfficialExam === true` or `document.documentElement.dataset.examFocus === 'true'`).
- **Reduced Motion (Mandatory):** `videoUrl` is forced to `null` when `reduced === true`, skipping straight to calm `beat = 'impact'`.
- **Error Fallback (Mandatory):** `<video onError={() => setVideoFailed(true)} />` immediately unmounts the broken `<video>` and falls back to the Canvas/WebGL renderer.
- **Instant Skip:** `Esc` / click-to-skip remains functional throughout playback.

---

## 2. Planned Addition for Bundled Default Videos (Stage 5 Pattern)
> **Status:** *Not yet implemented in codebase — add only during production integration.*

To ship built-in pre-rendered signature cutscenes (starting with `ac_anime_gojo_purple`) without breaking user/teacher overrides:
1. Create a static registry `src/components/VfxStudio/bundledCutsceneVideos.ts` mapping `acEffectId -> { videoUrl, revealAtMs, totalDurationMs, endFlashMode, label }` (using relative `./cutscenes/<file>.mp4` so it works under both Vite dev `http://localhost:5173` and Electron packaged `file://`!).
2. Insert `bundledDefault` strictly as **Tier 4** in `Celebration3D.tsx`:
   `payload.videoUrl -> localBinding -> serverMatch -> bundledDefault -> Canvas/WebGL fallback`.
3. Never overwrite or block `localBinding` (student) or `serverMatch` (teacher LAN).
4. Add/extend tests in `tests/cutscene-videos.test.cjs` to verify Tier 1–4 precedence, `revealAtMs` bounds, `isOfficialExam` suppression, and `reducedMotion` suppression.
