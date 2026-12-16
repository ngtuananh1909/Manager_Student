---
name: anime-vfx-cutscenes
description: >-
  Guides Anime VFX Cutscene Engineering, offline 60 FPS video cutscene production, SFX audio
  synchronization, sculpted 3D emblems/frames, and Celebration3D integration in SchoolJudge
  (ChauCaoJudge). Use when designing, reworking, rendering, integrating, or auditing AC
  cutscenes, Celebration3D, Takeover, Gacha, emblems, or viewport VFX.
---

# Anime VFX Cutscene Engineering (SchoolJudge `Celebration3D`)

> **Scope:** Strictly for SchoolJudge's `Celebration3D` & VFX Studio system (Electron + React/TypeScript + Node LAN OJ). Not a Roblox or general game-engine skill.

## Quick Navigation (Progressive Disclosure)
Read only the reference or template needed for your current stage:

- **References (`references/`):**
  - [cinematic-language.md](./references/cinematic-language.md) — 4-beat anime arc, camera grammar, `shougeki-e` impact frames, whiteout handoff.
  - [anime-vfx-techniques.md](./references/anime-vfx-techniques.md) — Multi-layer optical stack (L0–L7), gravitational lensing, 3-pass cel glow, linear bloom.
  - [sfx-audio-design.md](./references/sfx-audio-design.md) — Verified `Celebration3D` audio rule, 4-layer stereo SFX synthesis, pre-impact vacuum drop.
  - [offline-rendering.md](./references/offline-rendering.md) — Python (`NumPy` + `OpenCV` + `SciPy` + `Pillow` + `FFmpeg`) 60 FPS raw-pipe & contact-sheet workflow.
  - [video-encoding.md](./references/video-encoding.md) — Chromium/Electron H.264 `yuv420p` `+faststart` encoding targets (`<= 2.5 MB`).
  - [schooljudge-integration.md](./references/schooljudge-integration.md) — Verified `Celebration3D.tsx` playback priority, exact whiteout vs. AC reveal timing, exam/a11y invariants.
  - [visual-quality-standards.md](./references/visual-quality-standards.md) — 4-pillar QA gates (Visual Contact Sheet, Audio/Timing, Performance, Accessibility).
- **Templates (`templates/`):**
  - [storyboard-template.md](./templates/storyboard-template.md)
  - [render-script-template.py](./templates/render-script-template.py)
  - [cutscene-config-template.ts](./templates/cutscene-config-template.ts)
  - [qa-checklist.md](./templates/qa-checklist.md)
- **Worked Example (`examples/hollow-purple/`):**
  - [storyboard.md](./examples/hollow-purple/storyboard.md) · [rendering-notes.md](./examples/hollow-purple/rendering-notes.md) · [quality-report.md](./examples/hollow-purple/quality-report.md)

---

## Core End-to-End Workflow (For Any New or Reworked AC Cutscene)
1. **Verify Architecture First:** Never assume features exist — check [schooljudge-integration.md](./references/schooljudge-integration.md) and inspect `Celebration3D.tsx` before editing.
2. **Design Storyboard:** Copy [storyboard-template.md](./templates/storyboard-template.md). Define exact `totalDurationMs`, `videoRevealAtMs`, 4-beat shot list, and audio cues. **Zero embedded text (`AC`/`ACCEPTED`) in the video.**
3. **Generate Key Visual Plates:** Use `image-generator` (max **3 parallel calls/wave**, 16:9, zero text, zero characters obscuring center) for opening and calm aftermath plates.
4. **Render Offline 60 FPS Video + Synchronized SFX:**
   - Prefer offline pre-rendered MP4 (`1280×720`, 60fps, `h264`, `yuv420p`, `+faststart`, `aac 48 kHz`, `<= 2.5 MB`) for signature Anime / LGM AC effects.
   - Start from [render-script-template.py](./templates/render-script-template.py); run `--preview` first, inspect the `3×2` contact sheet via `read_file`, iterate until spotless, then run `--full`.
5. **Integrate Safely into `Celebration3D`:**
   - Preserve playback priority: `payload.videoUrl -> local IndexedDB -> teacher LAN -> bundled default -> WebGL/Canvas fallback`.
   - Sync detonation whiteout with `.c3d-video-flash-veil` (`videoRevealAtMs - 140 ms` peak → `videoRevealAtMs` AC UI reveal → `+90 ms` to `+480 ms` fade).
6. **Verify Against All QA Gates:** Complete [qa-checklist.md](./templates/qa-checklist.md) and run `node --test tests/cutscene-config.test.cjs tests/cutscene-videos.test.cjs`, `npm run typecheck`, `npx oxlint`, and `npm run build`.

---

## Non-Negotiable Invariants
- **Never overwrite user/teacher custom videos** (IndexedDB or LAN server clips always outrank bundled defaults).
- **Official Exam Suppression:** Unconditionally suppress all overlays, `<video>`, and audio when `isOfficialExam === true` or `data-exam-focus="true"`.
- **Reduced Motion & User Opt-Out:** Skip `<video>` under `reducedMotion` (`beat = 'impact'` summary only) and respect `vfxSettings.preset === 'off'` / `data-ui-3d="off"`.
- **Functional Fallback:** Keep `<video onError>` cleanly falling back to WebGL/Canvas; keep instant `Esc` / click-to-skip active.
- **Duration & Clean Copy:** Enforce `totalDurationMs >= 3000 ms` for `rankOrder >= 4`, keep `videoRevealAtMs` in `[300, totalDurationMs - 700]`, and use clean metrics (`ACCEPTED`, ms, MB) with zero AI-slop copy.
- **Offline Emblems:** For sculpted 3D emblems, generate on solid `#000000`, extract `256×256` RGBA PNGs via [extract_clean_png.py](./scripts/extract_clean_png.py), inspect via `read_file`, and register in `emblemAssets.ts`.
