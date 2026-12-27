/* ============================================================
   ProCut — Export
   Builds an edit decision list (EDL) + render manifest.
   In a native APK this is handed to FFmpeg (mobile-ffmpeg).
   ============================================================ */

const Exporter = (() => {
  function init() {
    updateExportEstimate();
  }

  function updateExportEstimate() {
    const res = document.getElementById('exp-res').value;
    const quality = document.getElementById('exp-quality').value;
    const dur = App.state.duration || 0;
    document.getElementById('exp-dur').textContent = formatDur(dur);

    // rough bitrate estimate (Mbps)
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

  function runExport() {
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
    btn.textContent = 'Exporting…';
    btn.disabled = true;

    const progress = document.getElementById('export-progress');
    const fill = document.querySelector('.exp-fill');
    const pct = document.getElementById('exp-pct');
    progress.style.display = 'block';

    let p = 0;
    const iv = setInterval(() => {
      p += Math.random() * 12 + 3;
      if (p >= 100) { p = 100; clearInterval(iv); finishExport(); }
      fill.style.width = p + '%';
      pct.textContent = Math.round(p) + '%';
    }, 150);

    // build EDL manifest
    const edl = buildEdl();
    window._lastEdl = edl;
    logExport(edl);

    function finishExport() {
      btn.textContent = old;
      btn.disabled = false;
      const result = document.getElementById('export-result');
      result.style.display = 'block';
      result.innerHTML = `
        <strong>Export complete</strong><br>
        Resolution: ${res} · Format: ${format} · Quality: ${quality}<br>
        Captions: ${captions} · Duration: ${formatDur(dur)}<br>
        <button class="btn-ghost small" onclick="Exporter.downloadEdl()">Download Project (.json)</button>
      `;
      toast('Export finished (preview build)');
    }
  }

  function buildEdl() {
    const edl = {
      project: App.state.projectName,
      created: new Date().toISOString(),
      resolution: App.state.width + 'x' + App.state.height,
      duration: App.state.duration,
      fps: App.state.fps,
      aspect: App.state.aspect,
      tracks: App.state.tracks.map(t => ({
        id: t.id, type: t.type, name: t.name,
        clips: t.clips.map(c => ({
          id: c.id, mediaId: c.mediaId, mediaName: c.media.name,
          mediaType: c.type, start: c.start, end: c.end, duration: c.duration,
          offset: c.offset, scale: c.scale, x: c.x, y: c.y, volume: c.volume || 1,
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
    const edl = window._lastEdl;
    if (!edl) { toast('No export data'); return; }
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
    return String(m).padStart(2,'0') + ':' + String(sec).padStart(2,'0');
  }

  function logExport(edl) {
    console.log('[ProCut Export EDL]', edl);
  }

  window.Exporter = { init, updateExportEstimate, runExport, downloadEdl, buildEdl };
  return { init, updateExportEstimate, runExport, downloadEdl };
})();
