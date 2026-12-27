# ProCut — Professional Video & Photo Editor (APK via GitHub Actions)

A standalone mobile video & photo editor built as a web app and wrapped into an Android APK using **Capacitor**. Because this environment has no Android SDK/Java, the APK is built automatically on **GitHub Actions** — you push, GitHub compiles, you download.

## What's in the editor

| Feature | Details |
|---|---|
| **Timeline editor** | Video / Photo / Captions / Music tracks; drag, trim, split (`S`), delete clips |
| **Preview canvas** | playhead, timecode, zoom slider, live render |
| **Inspector** | per-clip start, duration, scale, position, **speed (0.1x–8x)** |
| **Speed ramps** | set clip speed in inspector; shows as `×` badge on timeline clip |
| **Media import** | videos, photos, audio with thumbnails + duration probe |
| **Captions by video type** | vlog (word highlight), gaming (kinetic), tutorial (subtitle), cinematic (minimal), news, lyric (karaoke), minimal — auto-generates timed captions |
| **Music & beats** | add music, preset genres, beat detection + BPM estimate |
| **Real MP4 export** | **FFmpeg.wasm** client-side MP4 export (works in browser & Capacitor WebView) — no server needed |
| **EDL download** | project `.json` edit-decision-list for portability |
| **PWA / offline** | manifest + service worker; installs like an app |
| **Keyframes** | clip `keyframes` array (scale/x/y/opacity over time) — inspector + export EDL |

## Build the APK on GitHub

### 1. Push to a repo

```bash
cd /data/user/0/ai.antigem/files/home/projects/video-editor-app
git init
git add .
git commit -m "Initial ProCut editor"
git remote add origin https://github.com/YOUR_USERNAME/procut-editor.git
git branch -M main
git push -u origin main
```

### 2. Debug APK (no secrets needed)

Go to your repo → **Actions** → **"Build ProCut APK"** → **Run workflow**.  
When done, download artifact `procut-debug-apk` → `app-debug.apk`. Install on any Android device.

### 3. Signed Release APK (Play Store-ready)

Use the **"Build & Release Signed APK"** workflow. You must add these **GitHub repository Secrets** (Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `RELEASE_KEYSTORE` | Base64-encoded `.jks` or `.keystore` file |
| `RELEASE_KEYSTORE_PASSWORD` | Keystore password |
| `RELEASE_KEY_ALIAS` | Key alias |
| `RELEASE_KEY_PASSWORD` | Key password |

Then create a GitHub **Release** (or run the workflow manually). The signed `app-release.apk` is attached to the release and uploaded as an artifact.

To create the keystore locally:
```bash
keytool -genkeypair -v -keystore procut-release.keystore -alias procut -keyalg RSA -keysize 2048 -validity 10000
```
Then base64 it: `base64 -i procut-release.keystore` → paste into `RELEASE_KEYSTORE` secret.

## Two export engines

1. **FFmpeg.wasm (default, in-app)** — loads via CDN in `index.html`, renders MP4 entirely client-side. Works in the APK WebView and any modern browser. Good for most exports; large 4K videos may be slow on low-end devices.
2. **mobile-ffmpeg (native, optional)** — `config.xml` is included for Cordova users. Add plugin `com.arthenica.mobileffmpeg` and call FFmpeg commands natively for best performance on big files.

## Project structure

```
index.html             # Editor shell + ffmpeg-wasm CDN script
css/style.css          # Dark pro UI (+ speed badge)
manifest.json          # PWA install manifest
sw.js                  # Service worker (offline)
config.xml             # Cordova/mobile-ffmpeg config
assets/icon-*.png      # App icons
js/
  app.js               # Core engine: timeline, clips, playback, preview, speed
  timeline.js          # Timeline namespace
  captions.js          # Caption styles keyed to video type
  audio.js             # Music + beat detection
  export.js            # FFmpeg.wasm MP4 export + EDL + download
package.json           # Capacitor deps
capacitor.config.json  # Capacitor app config
.github/
  workflows/build-apk.yml      # Debug APK CI
  workflows/release-apk.yml    # Signed release APK CI
```

## Local development

Requires Node.js (v18+):

```bash
npm install
# open in Android Studio (needs Android SDK):
npx cap add android
npx cap open android
```

Or just open `index.html` in a browser to use the editor as a PWA.
