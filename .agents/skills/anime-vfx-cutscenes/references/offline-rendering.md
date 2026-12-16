# Offline Video Rendering Pipeline (Python + NumPy + OpenCV + FFmpeg)

This reference defines the reproducible offline rendering pipeline for SchoolJudge AC cutscenes on Windows.

## 1. Verified Local Environment (Windows)
- **Already Installed:** `Python`, `NumPy`, `OpenCV (cv2)`, `SciPy`, `Pillow (PIL)`, `imageio`, `Node.js`.
- **Encoder Requirement:** Standard `ffmpeg` CLI is not on `PATH` by default on this machine; install `imageio-ffmpeg` (`pip install imageio-ffmpeg`) or `Gyan.FFmpeg` (`winget install Gyan.FFmpeg`) before encoding `.mp4` / `.webm`. Always check encoder availability at script startup and fail with a clear actionable message if missing.

## 2. Production Workflow
1. **Generate Static 16:9 Art Plates (`image-generator`):**
   - Max 3 parallel calls per wave.
   - Prompts must specify: `16:9 widescreen, anime key visual background, no characters, no text, no UI, high contrast atmospheric lighting`.
   - Save working plates under a scratch or `scripts/cutscene_assets/<name>/` directory (do not ship raw uncompressed 4K plates in `public/`).
2. **Author Deterministic Render Script (`scripts/render_<name>_cutscene.py`):**
   - Define a single `CONFIG` dict at top of file: `width=1280`, `height=720`, `fps=60`, `duration_ms=4400`, `reveal_at_ms=2450`, `seed=42`.
   - Support `--preview` (fast `640×360 @ 30fps` draft + contact sheet in `< 8s`) and `--full` (`1280×720 @ 60fps` final master).
   - Pipe raw `RGB24` frames directly into `ffmpeg` stdin (`-f rawvideo -pix_fmt rgb24 -s 1280x720 -r 60 -i -`) so zero temporary PNG frame dumps bloat disk space.
3. **Synthesize Synchronized Stereo WAV (`48000 Hz`):**
   - Generate the exact `duration_ms` WAV file using the same `CONFIG` timestamps (`anticipation_end_ms`, `climax_ms`, `reveal_at_ms`) so audio and video are sample-accurate (`< 1 ms` drift).
   - Mux video + audio in a single `ffmpeg` pass.
4. **Auto-Generate QA Contact Sheet:**
   - During rendering, capture 6 key timestamps (e.g., `t=0.35s, 1.30s, 2.15s, 2.35s [impact], 2.50s [whiteout/reveal], 3.40s [aftermath]`) and stitch them into a `3×2` labeled PNG contact sheet (`contact_sheet.png`) using Pillow.
   - Visually inspect `contact_sheet.png` via `read_file` before integrating the video into SchoolJudge.

## 3. Performance Tips for Fast Python 60 FPS Rendering
- **Vectorize Everything in NumPy:** Precompute normalized coordinate grids (`X`, `Y`, `R`, `THETA`) once at startup (`float32`). Never loop pixel-by-pixel in Python.
- **Downsampled Bloom Pyramid:** Compute wide Gaussian blurs (`sigma >= 32`) on a `1/4` resolution buffer (`320×180`), then `cv2.resize(..., interpolation=cv2.INTER_LINEAR)` back to `1280×720` — identical visual quality at **12× faster speed**!
- **Memory Discipline:** Reuse pre-allocated `float32` frame buffers per frame to keep RAM under `500 MB`.
