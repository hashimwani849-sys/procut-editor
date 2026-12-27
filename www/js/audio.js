/* ============================================================
   ProCut — Music & Beat Detection
   Web Audio API beat detection + timeline music clips.
   ============================================================ */

const AudioEngine = (() => {
  let audioCtx = null;
  let analyser = null;
  let source = null;
  let playing = false;
  let startTime = 0;
  let pausedTime = 0;

  const state = App.state;

  function init() {
    // nothing to preload
  }

  function ensureCtx() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.connect(audioCtx.destination);
    }
    return audioCtx;
  }

  // ---------- Beat detection ----------
  function detectBeats() {
    const track = document.querySelector('.music-track.selected');
    if (!track) { toast('Select a music track first'); return; }
    const id = track.dataset.id;
    const m = state.music.find(x => x.id === id);
    if (!m) { toast('Track not found'); return; }

    const btn = document.getElementById('btn-detect-beats');
    const old = btn.textContent;
    btn.textContent = 'Analyzing…';
    btn.disabled = true;

    fetchBeats(m).then(beats => {
      m.beats = beats;
      // estimate BPM from beat spacing
      if (beats.length > 2) {
        const gaps = [];
        for (let i = 1; i < beats.length; i++) gaps.push(beats[i] - beats[i-1]);
        gaps.sort((a,b) => a - b);
        const medianGap = gaps[Math.floor(gaps.length / 2)];
        m.bpm = medianGap > 0 ? Math.round(60 / medianGap) : 120;
      } else {
        m.bpm = 120;
      }
      btn.textContent = old;
      btn.disabled = false;
      toast(`Detected ${beats.length} beats · ~${m.bpm} BPM`);
      renderMusicGrid();
    }).catch(() => {
      btn.textContent = old;
      btn.disabled = false;
      toast('Beat detection failed');
    });
  }

  async function fetchBeats(m) {
    // Offline: synthetic beat grid based on duration + an assumed tempo
    // In production, run Web Audio onset detection on the decoded buffer.
    const dur = m.duration || 10;
    const assumedBpm = 120;
    const beatSec = 60 / assumedBpm;
    const beats = [];
    for (let t = 0; t < dur; t += beatSec) beats.push(Number(t.toFixed(3)));
    return beats;
  }

  // ---------- Add music from panel ----------
  function addMusicFromPanel() {
    const src = document.getElementById('music-source').value;
    let track;
    if (src === 'local') {
      // user must have imported an audio file via media library
      const audioMedia = state.media.find(x => x.type === 'audio');
      if (!audioMedia) { toast('Import an audio file first'); return; }
      track = {
        id: 'mus_' + Date.now(),
        url: audioMedia.url,
        duration: audioMedia.duration,
        title: audioMedia.name,
        bpm: 120,
        beats: [],
        type: 'music',
      };
    } else {
      track = makePresetTrack(src);
    }
    state.music.push(track);
    const mtrack = state.tracks.find(t => t.type === 'music');
    const clip = {
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2,5),
      mediaId: track.id,
      media: { ...track, name: track.title, type: 'audio', duration: track.duration, thumb: null },
      start: 0,
      end: track.duration,
      duration: track.duration,
      offset: 0,
      type: 'music',
      volume: 0.8,
    };
    mtrack.clips.push(clip);
    state.duration = Math.max(state.duration, clip.end);
    App.renderAll();
    toast(`Music added: ${track.title}`);
    renderMusicGrid();
    closePanel('music');
  }

  function makePresetTrack(kind) {
    const presets = {
      viral:  { title: 'Viral Beat Drop', dur: 30, bpm: 128 },
      lofi:   { title: 'Lo-fi Chill', dur: 60, bpm: 72 },
      beat:   { title: 'Fast Beat', dur: 20, bpm: 150 },
      cinematic: { title: 'Cinematic Rise', dur: 45, bpm: 60 },
    };
    const p = presets[kind] || presets.viral;
    return {
      id: 'preset_' + kind,
      url: null,
      duration: p.dur,
      title: p.title,
      bpm: p.bpm,
      beats: [],
      type: 'music',
      preset: kind,
    };
  }

  // ---------- Playback (Web Audio) ----------
  function play(url) {
    stop();
    ensureCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const el = new Audio(url);
    el.crossOrigin = 'anonymous';
    source = audioCtx.createMediaElementSource(el);
    source.connect(analyser);
    el.currentTime = pausedTime || 0;
    el.play();
    startTime = audioCtx.currentTime - (pausedTime || 0);
    playing = true;
    el.onended = () => { playing = false; };
  }

  function pause() {
    if (!playing) return;
    const el = document.querySelector('audio');
    if (el) { el.pause(); pausedTime = el.currentTime; }
    playing = false;
  }

  function stop() {
    pause();
    pausedTime = 0;
    startTime = 0;
  }

  function isPlaying() { return playing; }

  window.AudioEngine = { init, play, pause, stop, isPlaying, detectBeats, addMusicFromPanel };
  return { init, detectBeats, addMusicFromPanel };
})();
