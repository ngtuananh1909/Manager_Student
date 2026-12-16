# Malevolent Shrine: Dismantle (`ac_anime_sukuna_shrine`) — Storyboard & Render Notes

## Technical Spec
- **Output:** `public/cutscenes/sukuna_shrine.mp4`
- **Format:** `1280x720`, `60 fps`, `H.264 High@L4.1`, `yuv420p`, `+faststart`, `AAC-LC 48 kHz stereo 128 kbps`
- **Duration:** `4400 ms` (`264` frames) · **`revealAtMs`:** `2400 ms` · **`endFlashMode`:** `'whiteout'`
- **File Size:** `2.10 MB` (`<= 2.5 MB` budget)
- **Embedded Text / UI:** None (zero text in video; AC badge & metrics rendered live by `Celebration3D.tsx`)

## 4-Beat Shot List
1. **Beat 1 (`0.00–1.10s`) — Blood Moon Shrine:** Overscanned `bg_opening.jpg` with slow looming dolly push (`1.00x -> 1.07x`), drifting twin-layer scrolling crimson mist, pulsing blood-moon aura, rising cursed embers, and late hairline slash telegraph glint (`0.86–1.09s`).
2. **Beat 2 (`1.10–2.25s`) — Dismantle / Cleave Lattice + Black Flash:** 25-event escalating crisscross spatial slash lattice with per-axis `cv2.remap` shear offsets along each slash normal, authentic Black Flash (*Hắc Thiểm*) pitch-black ink lightning wrapped in blazing crimson glow (animated on twos), peripheral speed lines, and rising camera shake.
3. **Beat 3 (`2.25–2.40s`) — `Shougeki-e` Cross-Slash & Whiteout:** Supreme center X-cross Cleave convergence -> 2-frame inverted stark crimson/black/white `shougeki-e` cross-slash impact (`2330–2366ms`) with `7.5px` chromatic aberration -> blinding whiteout peak (`2365–2400ms`).
4. **Beat 4 (`2.40–4.40s`) — Crimson Rift Aftermath:** Damped spring settle (`1.07x -> 1.00x`) over `bg_aftermath.jpg` with `160ms` residual whiteout tail, dark calm center dimming (`30–40%` luminance) for crisp `ACCEPTED` UI legibility, slow drifting ground crimson mist, and peripheral crimson ash motes.

## 4-Layer Stereo SFX (`48 kHz`)
1. **Ominous Low Brass & Sub-Drone (`0.00–2.30s`):** Rising `41–61 Hz` sub-drone + dissonant dark low-brass chord (`C2/C#2/G2`, low-pass filtered).
2. **Razor Slashes & Black Flash Crackle (`1.08–2.29s`):** Stereo-panned metallic blade swipes locked to each slash timestamp + high-frequency Black Flash electric crackle snaps (`2.6–12.5 kHz`).
3. **Pre-Impact Vacuum Drop (`2.30–2.36s`):** `60 ms` silence duck (`0.04x`) synced with the 2-frame `shougeki-e` impact.
4. **Cleave Detonation (`2.36s`) + Crystalline AC Chord (`2.44s`):** Sub-bass slam + metallic shatter roar followed by a crisp stereo-detuned E-major-9 crystalline victory chord and `250 ms` clean tail fade (`-1.5 dBFS` peak).
