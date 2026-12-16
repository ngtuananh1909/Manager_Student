# Shadow Monarch: ARISE (`ac_anime_sololeveling_arise`) — Cutscene Storyboard

- **Output:** `public/cutscenes/arise.mp4` (`1280×720`, `60 fps`, `H.264 High@4.1`, `yuv420p`, `+faststart`, `AAC 48 kHz stereo`)
- **Duration:** `4400 ms` (`264` frames)
- **Reveal / Flash Handoff:** `revealAtMs: 2400`, `endFlashMode: 'whiteout'`
- **Embedded Text / UI:** ZERO (SchoolJudge `Celebration3D` renders `AC`/`ACCEPTED` over Beat 4)

## Visual Plates
- Opening plate (`0.00–2.40s`): `scripts/cutscene_assets/arise/bg_opening.jpg` (verified `sololeveling-abyss.jpg` obsidian gothic throne cathedral)
- Aftermath plate (`2.40–4.40s`): `scripts/cutscene_assets/arise/bg_aftermath.jpg` (verified `cm-eclipse-aurora.jpg` dark starry sanctuary with calm center dimming)

## 4-Beat Shot List
1. **Beat 1 (`0.00–1.15s`) — Cathedral Awakening:** Slow ominous push-in (`1.00x -> 1.07x`) with subtle dutch roll (`±1.35°`). Rising electric cobalt-violet shadow flames with dark obsidian smoke rims lick upward across the cathedral floor; cobalt and violet embers ascend.
2. **Beat 2 (`1.15–2.25s`) — Abyssal Shadow Vortex & Monarch Pillar:** Accelerating push-in (`1.07x -> 1.24x`) and rising tremor shake. Inward shadow vortex + upward heat/void `cv2.remap` distortion pulls the hall inward before a towering electric indigo-cyan & monarch-violet energy pillar erupts floor-to-ceiling, wrapped in dark shadow aura, ascending shockwave rings, and branching cobalt-violet anime lightning (on twos).
3. **Beat 3 (`2.25–2.40s`) — `Shougeki-e` Impact Frame & Whiteout:** Pillar surges with horizontal cyan-violet anamorphic flare -> 2-frame stark cobalt/black/white `shougeki-e` impact strobe (`2332–2372 ms`, `7.5 px` RGB aberration) -> blinding whiteout (`2372–2400 ms`) synchronized with `.c3d-video-flash-veil`.
4. **Beat 4 (`2.40–4.40s`) — Sanctuary Aftermath:** Smooth damped spring settle (`1.07x -> 1.00x`), 150ms residual whiteout tail, calm uncluttered dark center (`30–42%` luminance) for `AC` UI legibility, and slow rising cyan-violet shadow wisps along the outer perimeter.

## 4-Layer 48 kHz Stereo SFX
1. Deep gothic abyssal drone (`42 Hz` sub + `63 Hz` fifth + cathedral minor organ swell, `0.00–2.30s`)
2. Rising shadow flame whoosh (`140–2900 Hz` sweeping stereo bandpass) + alternating L/R electric arc crackles (`2400–9800 Hz`, `1.12–2.27s`)
3. `60 ms` pre-impact vacuum drop (`2300–2360 ms`) -> sub-bass Monarch eruption boom (`164 -> 34 Hz` tanh-saturated sub + stereo air-tear at `2360 ms`)
4. Crystalline victory chord (`E-major-9th` stereo-detuned shimmer at `2440 ms`) + `250 ms` clean tail fade (`4150–4400 ms`).
