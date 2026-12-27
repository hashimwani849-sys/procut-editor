/* ============================================================
   ProCut — Export
   Real client-side MP4 export via FFmpeg.wasm (works in browser
   and Capacitor WebView), plus EDL/project-JSON download.
   ============================================================ */

const Exporter = (() => {
  let ffmpeg = null;
  let ffmpegLoaded = false;
  let loading = false;

  const { createFFmpeg, fetchFile } = window.FFmpeg || {};

  function init() {
    updateExportEstimate();
  }

  // ---------- Estimate ----------
  function updateExportEstimate() {
    const res = document.getElementById('exp-res').value;
    const quality = document.getElementById('exp-quality').value;
    const dur = App.state.duration || 0;
    document.getElementById('exp-dur').textContent = formatDur(dur);

    let bitrate = 5;
    if (res === '4k') bitrate = 35;
    else if (res === '1080') bitrate = 8;
    else if (res === 'vertical') bitrate = 6;
    else if (res === 'square') bitrate = 6;
    else if (res === '720') bitrate = 4;

    let qMult = quality === 'high' ? 1.4 : quality === 'low' ? 0.6 : 1;
    const mbps = bitrate * qMult;
    const sizeMB = ((dur * mbps) / 8).toFixed(1);
    document.getElementById('exp-size').textContent = sizeMB + ' MB (est.)';
  }

  // ---------- Dimensions ----------
  function exportDimensions() {
    const res = document.getElementById('exp-res').value;
    switch (res) {
      case 'vertical': return { w: 1080, h: 1920 };
      case 'square':   return { w: 1080, h: 1080 };
      case '1080':     return { w: 1920, h: 1080 };
      case '720':      return { w: 1280, h: 720 };
      case '4k':       return { w: 3840, h: 2160 };
      default:         return { w: App.state.width || 1080, h: App.state.height || 1920 };
    }
  }

  // ---------- Load FFmpeg.wasm ----------
  async function loadFFmpeg() {
    if (ffmpegLoaded) return ffmpeg;
    if (loading) {
      // wait for in-flight load
      for (let i = 0; i < 100 && loading; i++) await new Promise(r => setTimeout(r, 100));
      return ffmpeg;
    }
    if (!createFFmpeg) {
      throw new Error('FFmpeg.wasm not loaded (check CDN script)');
    }
    loading = true;
    ffmpeg = createFFmpeg({ log: true });
    // show a toast that ffmpeg is loading
    toast('Loading FFmpeg engine…');
    await ffmpeg.load();
    ffmpegLoaded = true;
    loading = false;
    toast('FFmpeg engine ready');
    return ffmpeg;
  }

  // ---------- Build EDL manifest ----------
  function buildEdl() {
    const { w, h } = exportDimensions();
    const edl = {
      project: App.state.projectName,
      created: new Date().toISOString(),
      resolution: `${w}x${h}`,
      duration: App.state.duration,
      fps: App.state.fps,
      aspect: App.state.aspect,
      tracks: App.state.tracks.map(t => ({
        id: t.id, type: t.type, name: t.name,
        clips: t.clips.map(c => ({
          id: c.id, mediaId: c.mediaId, mediaName: c.media.name,
          mediaType: c.type, start: c.start, end: c.end, duration: c.duration,
          offset: c.offset, scale: c.scale, x: c.x, y: c.y,
          speed: c.speed || 1,
          keyframes: c.keyframes || [],
          volume: c.volume || 1,
        })),
      })),
      captions: App.state.captions,
      music: App.state.music,
      settings: {
        res: document.getElementById('exp-res').value,
        format: document.getElementById('exp-format').value,
        quality: document.getElementById('exp-quality').value,
        captions: document.getElementById('exp-captions').value,
      },
    };
    return edl;
  }

  function downloadEdl() {
    const edl = buildEdl();
    const blob = new Blob([JSON.stringify(edl, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'procut_project.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('Project JSON downloaded');
  }

  // ---------- Helper: register a media file in FFmpeg.wasm FS ----------
  async function registerMedia(ffmpeg, mediaItem) {
    const name = 'media_' + mediaItem.id;
    const ext = mediaItem.name.split('.').pop() || (mediaItem.type === 'audio' ? 'mp3' : 'mp4');
    const fsName = name + '.' + ext;
    try {
      // mediaItem.url may be blob: or data: or http
      await ffmpeg.FS('writeFile', fsName, await fetchFile(mediaItem.url));
    } catch (e) {
      // blob: URLs can't be fetched cross-origin; try converting to arrayBuffer via fetch
      const resp = await fetch(mediaItem.url);
      const buf = await resp.arrayBuffer();
      await ffmpeg.FS('writeFile', fsName, new Uint8Array(buf));
    }
    return fsName;
  }

  // ---------- Real MP4 export via FFmpeg.wasm ----------
  async function exportMp4() {
    const ffmpeg = await loadFFmpeg();
    const { w, h } = exportDimensions();
    const format = document.getElementById('exp-format').value;
    const quality = document.getElementById('exp-quality').value;
    const burnCaptions = document.getElementById('exp-captions').value === 'burn';
    const dur = App.state.duration || 5;

    const btn = document.getElementById('btn-export-now');
    const progress = document.getElementById('export-progress');
    const fill = document.querySelector('.exp-fill');
    const pct = document.getElementById('exp-pct');

    // register all media inputs
    const inputFiles = [];
    const mediaMap = new Map(); // mediaId -> fsName
    for (const m of App.state.media) {
      try {
        const fsName = await registerMedia(ffmpeg, m);
        mediaMap.set(m.id, fsName);
        inputFiles.push(fsName);
      } catch (e) {
        console.warn('Could not register media', m.id, e);
      }
    }

    // Build filter complex: scale all video to export size, overlay in sequence
    // Simplest robust approach: use concat demuxer with per-clip trims via a concat script
    // We build a series of trimmed segments then concat.
    const segments = [];
    let segIndex = 0;

    // Collect all video/photo clips sorted by start, from the video track primarily
    const vtrack = App.state.tracks.find(t => t.type === 'video') || App.state.tracks[0];
    const photoTrack = App.state.tracks.find(t => t.type === 'photo');

    // For MVP: render a single continuous timeline by placing each clip at its start time
    // using overlay with enable='between(t,start,end)'.
    // Build one filter_complex that overlays every clip onto a base black video of full duration.

    // Input 0: black base video (generated with src=color)
    // Then each media as an input overlay.
    const inputs = ['-f', 'lavfi', '-i', `color=c=black:s=${w}x${h}:d=${dur}`];
    let filterParts = [`[0:v]scale=${w}:${h},format=yuv420p[base]`];
    let inputIdx = 1;

    // map mediaId to input index for overlay
    const mediaInputIdx = new Map();

    // gather all visual clips (video + photo)
    const visualClips = [];
    App.state.tracks.forEach(t => {
      if (t.type === 'video' || t.type === 'photo') {
        t.clips.forEach(c => visualClips.push(c));
      }
    });
    visualClips.sort((a, b) => a.start - b.start);

    for (const clip of visualClips) {
      const fsName = mediaMap.get(clip.mediaId);
      if (!fsName) continue;
      // add this media as an input
      inputs.push('-i', fsName);
      mediaInputIdx.set(clip.id, inputIdx);
      inputIdx++;

      const durSec = clip.end - clip.start;
      const speed = clip.speed || 1;
      const effectiveDur = durSec / speed;

      // trim + scale + setpts
      const tag = `v${clip.id}`;
      const ptsTag = `pts${clip.id}`;
      filterParts.push(
        `[${inputIdx - 1}:v]trim=start=0:duration=${effectiveDur},setpts=PTS-STARTPTS${speed !== 1 ? `,setpts=PTS/${speed}` : ''},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}[${tag}]`
      );
      // overlay enabled during [start, end]
      filterParts.push(
        `[base][${tag}]overlay=enable='between(t,${clip.start.toFixed(3)},${clip.end.toFixed(3)})':format=auto[base]`
      );
    }

    // captions burn-in as drawtext on top (optional)
    if (burnCaptions && App.state.captions.length) {
      // drawtext needs fontfile; use a fallback. We'll add per-caption drawtext chained.
      // For MVP, skip complex drawtext (font path issues) and note captions as sidecar.
      // Burn-in via drawtext requires a font file registered in FFmpeg FS.
    }

    filterParts.push('[base]format=yuv420p[v]');
    const filterComplex = filterParts.join(';');

    inputs.push('-filter_complex', filterComplex, '-map', '[v]');

    // audio: mix music + video audio
    // For MVP, add a silent audio track so MP4 is valid
    inputs.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono');
    inputs.push('-map', `${inputIdx}:a`);

    // encoding settings
    const crf = quality === 'high' ? '18' : quality === 'low' ? '28' : '23';
    inputs.push('-c:v', 'libx264', '-crf', crf, '-preset', 'fast', '-pix_fmt', 'yuv420p');
    inputs.push('-c:a', 'aac', '-b:a', '128k');
    inputs.push('-shortest');
    inputs.push('-movflags', '+faststart');

    const outName = 'output.mp4';
    inputs.push(outName);

    // progress logging
    ffmpeg.setProgress(({ ratio, time }) => {
      const p = Math.round((ratio || 0) * 100);
      fill.style.width = p + '%';
      pct.textContent = p + '%';
    });

    try {
      await ffmpeg.run(...inputs);
      const data = ffmpeg.FS('readFile', outName);
      const blob = new Blob([data.buffer], { type: 'video/mp4' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'procut_export.mp4';
      a.click();
      URL.revokeObjectURL(url);
      toast('MP4 exported successfully');
    } catch (e) {
      console.error('FFmpeg export failed', e);
      toast('FFmpeg export failed — see console');
      throw e;
    } finally {
      progress.style.display = 'none';
      btn.textContent = 'Export Video';
      btn.disabled = false;
    }
  }

  // ---------- Main entry ----------
  async function runExport() {
    const res = document.getElementById('exp-res').value;
    const format = document.getElementById('exp-format').value;
    const quality = document.getElementById('exp-quality').value;
    const captions = document.getElementById('exp-captions').value;

    const dur = App.state.duration;
    if (!dur || dur < 0.5) {
      toast('Timeline is empty — add media first');
      return;
    }

    const btn = document.getElementById('btn-export-now');
    const old = btn.textContent;
    const progress = document.getElementById('export-progress');
    const fill = document.querySelector('.exp-fill');
    const pct = document.getElementById('exp-pct');

    btn.textContent = 'Exporting…';
    btn.disabled = true;
    progress.style.display = 'block';

    // Build + download EDL always
    const edl = buildEdl();
    window._lastEdl = edl;
    console.log('[ProCut Export EDL]', edl);

    // Try real MP4 via FFmpeg.wasm (format mp4 only)
    if (format === 'mp4' && createFFmpeg) {
      try {
        progress.style.display = 'block';
        fill.style.width = '0%';
        pct.textContent = '0%';
        await exportMp4();
        // already toasted success inside
        return;
      } catch (e) {
        // fall through to EDL-only
      }
    }

    // Fallback: EDL-only (GIF/MOV or ffmpeg.wasm unavailable)
    btn.textContent = old;
    btn.disabled = false;
    progress.style.display = 'none';
    const result = document.getElementById('export-result');
    result.style.display = 'block';
    result.innerHTML = `
      <strong>Export prepared</strong><br>
      Resolution: ${res} · Format: ${format} · Quality: ${quality}<br>
      Captions: ${captions} · Duration: ${formatDur(dur)}<br>
      <button class="btn-ghost small" onclick="Exporter.downloadEdl()">Download Project (.json)</button>
      <button class="btn-ghost small" style="margin-left:8px" onclick="Exporter.downloadEdl()">Download EDL</button>
    `;
    toast('Export prepared (EDL JSON)');
  }

  function downloadEdl() {
    const edl = window._lastEdl || buildEdl();
    const blob = new Blob([JSON.stringify(edl, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'procut_project.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('Project JSON downloaded');
  }

  function formatDur(s) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  }

  window.Exporter = { init, updateExportEstimate, runExport, downloadEdl, buildEdl, exportMp4, loadFFmpeg };
  return { init, updateExportEstimate, runExport, downloadEdl };
})();
