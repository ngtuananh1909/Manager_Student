# Nhật Thực Trảm Không — Eclipse Sever (`ac_anime_eclipse_sever`) Storyboard

## Technical Specification
- **Resolution / FPS:** `1280x720` @ `60 fps` (264 frames)
- **Duration:** `4400 ms` (`revealAtMs: 2450`, `endFlashMode: 'whiteout'`)
- **Encoding:** H.264 (`libx264`, High@L4.1, `yuv420p`, `+faststart`), AAC 48 kHz stereo `128 kbps`
- **Output:** `public/cutscenes/eclipse_sever.mp4` (`2.07 MB <= 2.5 MB`)
- **Zero Embedded Text / UI:** All `AC` / `ACCEPTED` UI is rendered by `Celebration3D.tsx`.

## 4-Beat Shot List
1. **Beat 1 (`0.00–1.15s`) — Eclipse & Midnight Rain:**
   - Slow push-in (`1.00x -> 1.07x`) on the crimson-gold total solar eclipse suspended in midnight rain over dark mirror water (`bg_opening.jpg`).
   - Live animated solar corona streamers, diamond-ring Baily's bead flare aligned to `-28°`, diagonal midnight rain streaks, and water-surface rain ripples.
2. **Beat 2 (`1.15–2.28s`) — Meridian Blade Charge & Space Shear:**
   - Diagonal golden-crimson meridian blade (`-28°`) slices across the eclipse center.
   - `cv2.remap` space-splitting shear offsets opposite halves of reality along the slash plane.
   - Time-dilated rain ignites in crimson-gold; branching crimson & molten-gold lightning arcs on twos; peripheral manga speed lines and an expanding shockwave ring escalate with tension micro-shake.
3. **Beat 3 (`2.28–2.45s`) — `Shougeki-e` Impact Frame -> Seamless Whiteout:**
   - `2280–2322ms`: 2-frame stark red/black/white `shougeki-e` impact frame featuring a bisected solar eclipse silhouette split cleanly by the diagonal crimson-white meridian void and razor manga speed needles (Frame 1 white/black/crimson -> Frame 2 inverted black/crimson/white).
   - `2330–2450ms`: Explosive diagonal meridian bloom ramping into pure seamless whiteout at `2430–2450ms`.
4. **Beat 4 (`2.45–4.40s`) — Calm Obsidian-Crimson Twilight Aftermath:**
   - 160ms whiteout tail decay blending with `.c3d-video-flash-veil` at `revealAtMs: 2450`.
   - Damped spring camera settle (`1.07x -> 1.00x`) over `bg_aftermath.jpg`, center-dimmed to calm deep obsidian-crimson twilight (`30–42%` luminance) with drifting golden-red embers so SchoolJudge's `ACCEPTED / AC` UI pops cleanly.

## 4-Layer 48 kHz Stereo SFX
1. **Tension Bed (`0.00–2.35s`):** Stereo midnight rain curtain, low wind swell, and deep eclipse sub-drone (`46Hz -> 72Hz`).
2. **Meridian Blade (`1.12–2.35s`):** Metallic katana unsheathe (`shing!` @ `1.12s` with resonant steel partials `2.42–8.92 kHz`), escalating meridian plasma hum, and crimson-gold lightning crackles.
3. **Vacuum Drop & Detonation (`2.35–2.41s+`):** Exact `60 ms` pre-impact vacuum drop (`2350–2410ms`) -> massive sub-bass boom (`182Hz -> 34Hz`) at `2410ms` + wide stereo spatial-sever air-tear + steel resonance tail.
4. **Victory Chord (`2.49–4.40s`):** Crystalline E-major-9 shimmer chord (`E5, B5, D#6, F#6`) blooming at `2490ms` + clean `250 ms` tail fade-out (`-1.5 dBFS` peak).
