/* ============================================================
   ProCut — Captions
   Beautiful caption styles keyed to video type.
   ============================================================ */

const Captions = (() => {
  // Style presets per video type -> caption style + color + animation
  const TYPE_PRESETS = {
    auto:       { style: 'highlight', color: '#ffffff', desc: 'Auto-detect style' },
    vlog:       { style: 'highlight', color: '#ffffff', desc: 'Poppy word-highlight vlog style' },
    gaming:     { style: 'kinetic',   color: '#ff0055', desc: 'Fast kinetic gaming captions' },
    tutorial:   { style: 'subtitle',  color: '#ffffff', desc: 'Clean tutorial subtitles' },
    cinematic:  { style: 'minimal',   color: '#ffffff', desc: 'Elegant cinematic subtitles' },
    news:       { style: 'subtitle',  color: '#ffd700', desc: 'News ticker style' },
    lyric:      { style: 'karaoke',   color: '#ff00ff', desc: 'Karaoke music captions' },
    minimal:    { style: 'minimal',   color: '#ffffff', desc: 'Clean minimal' },
  };

  // Mock "AI transcription" — splits sample text into word-timed segments.
  // In production this connects to faster-whisper / on-device ASR.
  const SAMPLE_TRANSCRIPT = {
    vlog: "Hey everyone welcome back to my channel today we're trying something completely new and I'm really excited to show you",
    gaming: "Clutch moment incoming can we pull this off let's go nothing can stop us now",
    tutorial: "First open the settings menu then tap on display and select dark mode",
    cinematic: "In a world where nothing is as it seems one person stands between order and chaos",
    news: "Breaking news developments overnight as authorities respond to the situation",
    lyric: "I can feel it coming in the air tonight oh lord and I've been waiting",
    minimal: "Simple clean text for your video",
  };

  // ---------- Public API ----------
  function init() {
    // wire caption panel
    const panel = document.getElementById('panel-captions');
    if (!panel) return;
  }

  // Generate captions for the current timeline based on video type
  function generateCaptions() {
    const vt = document.getElementById('caption-videotype').value || 'auto';
    App.state.videoType = vt;
    const preset = TYPE_PRESETS[vt] || TYPE_PRESETS.auto;

    // Build a pseudo-transcript aligned to timeline duration
    const dur = App.state.duration || 10;
    const baseText = SAMPLE_TRANSCRIPT[vt] || SAMPLE_TRANSCRIPT.minimal;
    const words = baseText.split(' ');
    const wordsPerSec = 2.5; // natural speaking pace
    const totalWords = Math.floor(dur * wordsPerSec);

    // Clear existing caption clips + captions
    App.state.captions = [];
    const ctrack = App.state.tracks.find(t => t.type === 'caption');
    if (ctrack) ctrack.clips = [];

    let t = 0;
    let wi = 0;
    while (t < dur && wi < words.length) {
      // group 2-3 words per caption chunk
      const chunkSize = Math.min(3, words.length - wi);
      const chunk = words.slice(wi, wi + chunkSize).join(' ');
      const chunkDur = chunkSize / wordsPerSec;
      const cap = {
        id: 'cap_' + Date.now() + '_' + Math.random().toString(36).slice(2,5),
        start: t,
        end: Math.min(t + chunkDur, dur),
        text: chunk,
        style: preset.style,
        color: preset.color,
        videotype: vt,
        anim: 'pop',
      };
      App.state.captions.push(cap);

      // caption clip on timeline
      const cclip = {
        id: 'cclip_' + cap.id,
        mediaId: null,
        media: null,
        start: cap.start,
        end: cap.end,
        duration: cap.end - cap.start,
        caption: cap,
        type: 'caption',
      };
      ctrack.clips.push(cclip);

      t += chunkDur;
      wi += chunkSize;
    }

    App.state.duration = Math.max(App.state.duration, dur);
    App.renderAll();
    toast(`Captions generated (${preset.desc})`);
    renderCaptionList();
  }

  function renderCaptionList() {
    const el = document.getElementById('caption-list');
    if (!el) return;
    el.innerHTML = '';
    App.state.captions.forEach(cap => {
      const div = document.createElement('div');
      div.className = 'caption-item';
      div.innerHTML = `
        <div>
          <div style="font-weight:600">${escapeHtml(cap.text)}</div>
          <div class="caption-time">${formatTime(cap.start)} → ${formatTime(cap.end)} · ${cap.style}</div>
        </div>
        <span style="color:var(--text-muted);font-size:11px">⋮</span>
      `;
      div.addEventListener('click', () => {
        document.querySelectorAll('.caption-item').forEach(x => x.classList.remove('selected'));
        div.classList.add('selected');
        loadCaptionEditor(cap);
      });
      el.appendChild(div);
    });
  }

  function loadCaptionEditor(cap) {
    const ta = document.getElementById('caption-text');
    const styleSel = document.getElementById('caption-style');
    const colorIn = document.getElementById('caption-color');
    ta.value = cap.text;
    styleSel.value = cap.style;
    colorIn.value = cap.color;
    window._currentCaption = cap;
  }

  function applyCaptionEdit() {
    const cap = window._currentCaption;
    if (!cap) { toast('Select a caption first'); return; }
    cap.text = document.getElementById('caption-text').value || cap.text;
    cap.style = document.getElementById('caption-style').value;
    cap.color = document.getElementById('caption-color').value;
    App.renderAll();
    renderCaptionList();
    toast('Caption updated');
  }

  // ---------- Drawing ----------
  function drawCaption(ctx, cap, cw, ch) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const y = ch * 0.84;
    const style = cap.style || 'highlight';
    const color = cap.color || '#ffffff';

    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;

    if (style === 'highlight') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.roundRect(cw * 0.08, y - 44, cw * 0.84, 84, 20);
      ctx.fill();
    } else if (style === 'subtitle') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.roundRect(cw * 0.1, y - 36, cw * 0.8, 68, 16);
      ctx.fill();
    } else if (style === 'minimal') {
      // no box
    } else if (style === 'kinetic' || style === 'karaoke') {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.roundRect(cw * 0.06, y - 48, cw * 0.88, 92, 24);
      ctx.fill();
      // accent bar
      ctx.fillStyle = color;
      ctx.fillRect(cw * 0.06, y - 48, 8, 92);
    }

    ctx.fillStyle = color;
    ctx.font = 'bold 42px Inter';
    ctx.fillText(cap.text, cw / 2, y);
    ctx.restore();
  }

  // Expose drawCaption for app render loop
  window.Captions = { init, generateCaptions, renderCaptionList, drawCaption, TYPE_PRESETS };

  // hook into app render
  const _origDrawCaption = null;
  return { init, generateCaptions, renderCaptionList, drawCaption };
})();

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0') + '.' + String(cs).padStart(2,'0');
}

function escapeHtml(t) {
  return String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// Wire generate captions button (app.js already binds, but ensure list renders)
window.addEventListener('load', () => {
  // nothing yet; app.js calls renderCaptionList after gen
});
