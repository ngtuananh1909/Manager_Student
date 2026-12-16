# Video Encoding & Delivery Standards for SchoolJudge (Electron / Chromium)

## 1. Codec & Container Recommendations
SchoolJudge runs on Electron (Chromium) and LAN web browsers. All bundled cutscene videos must decode cleanly with hardware acceleration on Windows 10/11 and low-end school PCs.

| Target | Recommended Setting | Why |
|---|---|---|
| **Primary Container / Codec** | **MP4 (H.264 / `libx264`)** | Universal hardware decode across Electron, Chrome, Edge, Safari, and older Intel UHD GPUs |
| **Pixel Format (Mandatory)** | `yuv420p` | Chromium/Electron `<video>` fails or shows green frames with `yuv444p` / 10-bit profiles |
| **Profile / Level** | `-profile:v high -level 4.1` | Full 1280×720 @ 60fps compatibility on all school lab GPUs |
| **Resolution & Frame Rate** | `1280×720`, `60 fps` (constant frame rate `-vsync cfr`) | Crisp on 1080p/1440p screens without unnecessary 4K decode overhead |
| **Streaming Flag (Mandatory)** | `-movflags +faststart` | Moves `moov` atom to byte 0 so `<video>` reaches `readyState >= 2` immediately on LAN/Electron |
| **Quality / Bitrate** | `-crf 20` (cap `-maxrate 4500k -bufsize 9000k`) | Sharp anime linework and bloom without blocking artifacts; keeps a `4.4 s` clip at **`1.2 – 2.4 MB`** |
| **Audio Stream** | `aac`, `48000 Hz`, stereo, `128k`–`160k` | Zero-latency sync with H.264 in MP4; avoids autoplay decode quirks |
| **Optional Alt Codec** | **WebM (`libvpx-vp9` + `libopus`)** | Smaller file size if needed, but slower offline encode; H.264 MP4 is preferred for universal lab PC hardware decode |

## 2. Reference FFmpeg Command (Raw RGB24 Pipe + WAV Audio)
```bash
ffmpeg -y \
  -f rawvideo -pix_fmt rgb24 -s 1280x720 -r 60 -i - \
  -i cutscene_audio.wav \
  -c:v libx264 -preset slow -profile:v high -level 4.1 -pix_fmt yuv420p \
  -crf 20 -maxrate 4500k -bufsize 9000k \
  -c:a aac -b:a 128k -ar 48000 -ac 2 \
  -movflags +faststart -shortest \
  public/cutscenes/<skin_id>.mp4
```

## 3. Packaging & Size Budget (Recommended Targets)
- **Per-clip target size:** `<= 2.5 MB` (hard ceiling `4.0 MB` for a `4–5 s` clip) so the Electron installer (`release/ChauCaoJudge_Setup_*.exe`) stays lean even as more signature cutscenes are added.
- **Asset placement:** Static bundled videos go in `public/cutscenes/<file>.mp4` (served at `./cutscenes/<file>.mp4` / `/cutscenes/<file>.mp4`, copied automatically by Vite into `dist/cutscenes/` and packaged by `electron-builder` via `"files": ["dist/**/*", ...]`).
- **Verify after encode:** Inspect output stream metadata (`codec_name=h264`, `pix_fmt=yuv420p`, `r_frame_rate=60/1`, `duration`, `audio stream present`, `file size <= 2.5 MB`).
