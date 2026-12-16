# Cinematic Language for SchoolJudge Anime AC Cutscenes

This reference defines the anime cinematography rules for pre-rendered AC cutscenes played inside SchoolJudge's `Celebration3D` overlay (`1280×720`, 16:9).

## 1. The 4-Beat Emotional Arc
Every signature AC cutscene (`totalDurationMs` typically `3800–5200 ms`, minimum `>= 3000 ms` for `rankOrder >= 4`) follows a strict 4-beat cadence aligned with `Celebration3D.tsx`:

| Beat | Typical Share | Purpose | Camera & Light Behavior |
|---|---|---|---|
| **1. Anticipation** | `0% – 28%` | Establish world stage & twin/core energy source | Slow push-in (`1.00× -> 1.06×`), subtle roll (`±1.5°`), low-key atmospheric lighting, focal point off-center or symmetrical pair |
| **2. Buildup / Convergence** | `28% – 52%` | Escalate tension & spatial distortion | Exponential zoom (`power3.in`), rising micro-shake, inward speed lines, gravitational lensing / chromatic edge split |
| **3. Climax & Impact (`shougeki-e`)** | `52% – 58%` | Payoff frame + seamless handoff to `AC` UI | 1–2 frames of high-contrast monochrome/inverted **Impact Frame**, explosive radial bloom, peak brightness into whiteout right at `videoRevealAtMs - 140 ms` |
| **4. Aftermath Hold** | `58% – 100%` | Clean, luminous backdrop for SchoolJudge's `ACCEPTED` UI | Damped spring settle, low-frequency floating embers/dust, darker calm center (`30–45%` luminance) so `AC` seal & metrics pop with WCAG contrast |

## 2. Composition & Visual Hierarchy
- **Safe Center Zone for UI Handoff:** SchoolJudge renders the `AC` seal, title, score, and runtime metrics in the center `45% × 45%` of the viewport starting at `videoRevealAtMs`.
  - During **Beats 1–3**, the focal action should dominate the center.
  - During **Beat 4 (Aftermath)**, push bright landmarks/flares toward the outer thirds (rule-of-thirds perimeter) and calm the center so the UI overlay reads effortlessly.
- **No Embedded Text or UI:** Never bake `AC`, `ACCEPTED`, scores, subtitles, or watermarks into video frames. SchoolJudge renders localized UI independently.
- **Silhouette Readability:** Every key beat must remain recognizable if squint-tested or viewed in grayscale (clear dark/mid/bright value separation).

## 3. Camera Grammar
- **Zoom Curves:** Use `easeInExpo` / `power4.in` into impact (never linear), followed by a crisp snap-back (`1.18× -> 1.02×`) on detonation, then slow `easeOutCubic` drift during aftermath.
- **Camera Shake:**
  - *Charging rumble:* high frequency (`18–26 Hz`), tiny amplitude (`1.5–4 px`), gradually ramping up.
  - *Impact punch:* damped harmonic decay `A * exp(-k * t) * sin(2π f t)` starting at `14–24 px` for `220–320 ms`, decaying smoothly to `0 px` before aftermath text settles.
- **Roll & Framing Margin:** Whenever rotating the camera (`±θ`), pre-overscan or zoom by at least `hypot(W, H) / min(W, H)` for full spins, or `1.08×` for mild `±4°` dutch tilts, so black corners never appear.

## 4. Impact Frames (`Shougeki-e`) & Whiteout Handoff
- **Impact Frames (2 frames = `33.3 ms` at 60 FPS):** Placed `2–4 frames` before whiteout peak. Strip midtones via thresholded high-contrast B&W + radial ink streaks + optional 1-frame color inversion. This tricks the eye into perceiving extreme kinetic force.
- **Whiteout Timing vs. AC Reveal (Verified Contract):**
  - `Celebration3D.tsx` begins fading `.c3d-video-flash-veil` to white at `videoRevealAtMs - 140 ms` (`120 ms ease-in`), triggers the `AC` UI (`beat = 'impact'`) at `videoRevealAtMs`, holds white until `videoRevealAtMs + 90 ms`, and fades the veil out over `380 ms`.
  - Therefore, the video's own detonation flash should ramp sharply from `videoRevealAtMs - 200 ms` to peak white at `videoRevealAtMs - 40 ms`, and switch to the calm aftermath scene while covered by full white at `videoRevealAtMs`.
