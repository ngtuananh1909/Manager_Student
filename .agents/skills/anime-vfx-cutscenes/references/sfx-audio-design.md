# SFX & Audio Engineering for Anime AC Cutscenes

## 1. Critical Verified SchoolJudge Audio Rule
In `src/components/Celebration3D.tsx` (line 3112):
```ts
// Skip synthetic WebAudio chime when a real MP4/WebM video soundtrack is active
if (!videoUrl && cfg.soundEnabled && vfxSettings.soundEnabled && !reduced) {
  audioRef.current = playCutsceneAudio(...);
}
```
- **Verified Behavior:** Whenever `videoUrl` is active, `Celebration3D` **disables** its synthetic WebAudio chime and relies on the `<video>` element's own audio track (controlled by `burst.videoMuted` and `burst.videoVolume`).
- **Implication:** Every bundled pre-rendered AC cutscene video **must include a synchronized audio track** (AAC in `.mp4` or Opus in `.webm`) so students hear the charging, climax, and impact audio. If a video is rendered silent, students will hear nothing unless `Celebration3D` is explicitly modified.
- **Autoplay Policy Safety (Verified):** `Celebration3D.tsx` (lines 4097–4100) catches blocked unmuted `.play()` calls and automatically retries with `el.muted = true`, so embedding audio never breaks playback.

## 2. 4-Layer Anime SFX Architecture (Procedural Python / NumPy / SciPy)
When synthesizing cinema-grade SFX offline (`48000 Hz`, stereo `int16` WAV → encoded to AAC `128–160 kbps`), layer four distinct frequency bands so the sound feels massive on laptop speakers and headphones alike:

| Layer | Frequency Band | Timing Role | Synthesis Recipe |
|---|---|---|---|
| **1. Sub-Bass Impact & Rumble** | `35 – 110 Hz` | Physical weight & detonation punch | Pitch-dropping sine (`140 Hz -> 38 Hz` over `350 ms`) + gentle tanh saturation + sub-rumble during buildup |
| **2. Energy Charge & Swell** | `180 – 2400 Hz` | Anticipation & twin-orb convergence | Dual detuned sawtooth/FM harmonic risers (`220 -> 660 Hz`) through a sweeping resonant bandpass filter (`scipy.signal.butter` / `sosfilt`) |
| **3. Crackle, Whoosh & Air Tear** | `2000 – 12000 Hz` | Lightning arcs, speed lines, shockwave | Bandpass-filtered white/pink noise bursts modulated by fast envelope spikes (`5–18 ms` transients) + stereo panning |
| **4. Crystalline AC Resolution Chime** | `880 – 4500 Hz` | Aftermath victory confirmation | Shimmering major-9th / fifth bell chord (FM bell or additive harmonics with long airy tail) blooming right at `videoRevealAtMs + 40 ms` |

## 3. Audio-Visual Sync Rules (Hit-Stop & Pre-Silence)
- **The 50–80 ms Vacuum Drop ("Breath Before Boom"):** Cut ambient rumble and risers to near-silence (`-24 dB`) during the 2-frame `shougeki-e` impact window (`videoRevealAtMs - 110 ms` to `videoRevealAtMs - 40 ms`). This makes the detonation at `videoRevealAtMs - 40 ms` feel **3× louder and punchier** without clipping!
- **Peak Loudness Target (Recommended):** Normalize final stereo mix to `-1.5 dBFS` true peak and `-14 to -16 LUFS` integrated loudness so it matches SchoolJudge's UI volume slider (`vfxSettings.soundVolume`) without startling a classroom.
- **Clean Tail Fade:** Always apply a smooth `250 ms` fade-out at the end of the clip (`totalDurationMs - 250 ms` to `totalDurationMs`) to prevent clicks or pops when `<video>` unmounts.
