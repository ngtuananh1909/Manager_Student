# Cutscene QA Checklist — SchoolJudge `Celebration3D`

Complete every item before declaring a pre-rendered AC cutscene ready to ship.

## 1. Visual Quality (Contact Sheet Inspected via `read_file`)
- [ ] `3×2` contact sheet generated covering Anticipation, Buildup, Pre-Climax, Impact Frame, Whiteout Handoff, and Aftermath.
- [ ] Zero embedded text (`AC`, `ACCEPTED`, subtitles, watermarks) anywhere in the video.
- [ ] Zero black corners during camera rotation/zoom/shake.
- [ ] Clear value hierarchy & luminous anime cel/specular contrast (no muddy gray wash or blown-out clipping).
- [ ] Crisp 1–2 frame `shougeki-e` impact frame right before detonation whiteout.
- [ ] Aftermath center zone (`45% × 45%`) is calm and dark enough for `>= 4.5:1` contrast behind SchoolJudge's `ACCEPTED` UI.

## 2. Timing & Audio Synchronization
- [ ] `totalDurationMs >= 3000 ms` (for `rankOrder >= 4`) and `<= 20000 ms`.
- [ ] `revealAtMs` strictly inside `[300, totalDurationMs - 700]`.
- [ ] Video whiteout ramp starts around `revealAtMs - 200 ms` and peaks cleanly with `.c3d-video-flash-veil` (`revealAtMs - 140 ms` → `revealAtMs + 90 ms`).
- [ ] Embedded stereo audio track (`aac`, `48 kHz`) is present and synced within `±30 ms` of visual detonation.
- [ ] Smooth `250 ms` audio fade-out tail (zero pop/click on exit) and peak `<= -1.0 dBFS`.

## 3. Video Encoding & Delivery
- [ ] Resolution `1280×720`, `60 fps` CFR, `h264`, `pix_fmt=yuv420p`, `-movflags +faststart`.
- [ ] File size `<= 2.5 MB` (hard ceiling `4.0 MB`).
- [ ] Stored in `public/cutscenes/<slug>.mp4` and referenced via relative `./cutscenes/<slug>.mp4`.

## 4. SchoolJudge Integration, Accessibility & Exam Safety
- [ ] Priority preserved: `payload.videoUrl -> local IndexedDB -> teacher LAN -> bundled default -> Canvas/WebGL`.
- [ ] Student or teacher custom video overrides still take precedence over bundled default.
- [ ] `isOfficialExam === true` or `data-exam-focus="true"` suppresses video, overlay, and audio completely.
- [ ] `prefers-reduced-motion: reduce` / `data-reduced-motion="true"` skips video and renders calm impact summary only.
- [ ] `onError` cleanly falls back to real-time Canvas/WebGL renderer.
- [ ] `Esc` / click-to-skip immediately aborts playback and cleans up timers.
- [ ] Automated checks pass: `node --test tests/cutscene-config.test.cjs tests/cutscene-videos.test.cjs`, `npm run typecheck`, `npx oxlint`, `npm run build`.
