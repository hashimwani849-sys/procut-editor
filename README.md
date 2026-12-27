# ProCut — Professional Video & Photo Editor (APK via GitHub Actions)

This is a standalone mobile video & photo editor built as a web app and wrapped into an Android APK using **Capacitor**. Because this environment has no Android SDK/Java, the APK is built automatically on **GitHub Actions** — you push the code, GitHub compiles the APK, and you download it.

## What's in the editor

- **Timeline editor** — Video / Photo / Captions / Music tracks; drag, trim, split (`S`), delete clips
- **Preview canvas** — playhead, timecode, zoom slider
- **Inspector** — per-clip start, duration, scale, position
- **Media import** — videos, photos, audio with thumbnails
- **Captions by video type** — vlog (word highlight), gaming (kinetic), tutorial (subtitle), cinematic (minimal), news, lyric (karaoke), minimal — auto-generates timed captions
- **Music & beats** — add music, preset genres, beat detection + BPM estimate
- **Export** — 1080×1920 (Reels/TikTok/Shorts), square, 1080p, 4K; burn-in or sidecar captions; downloads project JSON (EDL)
- **PWA / offline** — manifest + service worker; installs like an app

## How to build the APK on GitHub

### 1. Create a GitHub repository

```bash
cd /data/user/0/ai.antigem/files/home/projects/video-editor-app
git init
git add .
git commit -m "Initial ProCut editor"
```

Create an empty repo on GitHub (e.g. `procut-editor`), then:

```bash
git remote add origin https://github.com/YOUR_USERNAME/procut-editor.git
git branch -M main
git push -u origin main
```

### 2. Run the build

- Go to your repo → **Actions** tab → select **"Build ProCut APK"** → **Run workflow**
- Or it builds automatically on every push to `main`

### 3. Download the APK

When the run finishes, go to the run summary → **Artifacts** → download `procut-debug-apk`. Inside is `app-debug.apk`.

### 4. Install on any Android device

Transfer `app-debug.apk` to your phone, open it, and install (enable "Install unknown apps" for your browser/file manager if prompted). Works on any Android device.

## Project structure

```
index.html          # Editor shell (Premiere/CapCut-style UI)
css/style.css       # Dark pro UI
manifest.json       # PWA install manifest
sw.js               # Service worker (offline)
assets/             # App icons
js/
  app.js            # Core engine: timeline, clips, playback, preview
  captions.js       # Caption styles keyed to video type
  audio.js          # Music + beat detection
  export.js         # EDL manifest + project JSON download
package.json        # Capacitor deps
capacitor.config.json  # Capacitor app config
.github/workflows/build-apk.yml   # CI that builds the APK
```

## Next steps for a signed release APK

The workflow above builds a **debug** APK. For the Play Store, add a release signing config in `capacitor.config.json` and a `release` build step in the workflow, then sign with your keystore.

## Requirements to run locally (development)

- Node.js (v18+)
- `npm install` then `npx cap open android` to open in Android Studio
