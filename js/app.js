/* ============================================================
   ProCut — Core Application
   ============================================================ */

const App = (() => {
  // ---------- State ----------
  const state = {
    width: 1920,
    height: 1920, // vertical default for Reels/TikTok/Shorts
    duration: 0,
    playhead: 0, // seconds
    playing: false,
    fps: 30,
    projectName: 'Untitled Project',
    aspect: 'vertical', // vertical, square, 1080, 720, 4k
    tracks: [
      { id: 'track-video-1', type: 'video', name: 'Video 1', clips: [], color: '#3b82f6' },
      { id: 'track-photo-1', type: 'photo', name: 'Photo 1', clips: [], color: '#8b5cf6' },
      { id: 'track-caption-1', type: 'caption', name: 'Captions', clips: [], color: '#10b981' },
      { id: 'track-music-1', type: 'music', name: 'Music', clips: [], color: '#f59e0b' },
    ],
    media: [], // {id, type, url, duration, thumb, width, height, name, size}
    selectedClipId: null,
    selectedMediaId: null,
    captions: [], // {id, start, end, text, style, color, videotype}
    music: [], // {id, url, duration, title, bpm, beats:[]}
    videoType: 'auto',
    zoom: 100, // pixels per second scale factor (px/sec base = 100)
    pxPerSec: 100,
  };

  const DOM = {};
  let raf = null;
  let lastTime = 0;

  // ---------- Init ----------
  function init() {
    cacheDOM();
    bindEvents();
    renderTracks();
    renderRuler();
    updateTimecode();
    renderMediaGrid();
    renderMusicGrid();
    setAspect('vertical');
    toast('ProCut ready — import media to begin');
    log('App initialized');
  }

  function cacheDOM() {
    const ids = [
      'preview-canvas','viewer-overlay','preview-playhead','viewer-timecode',
      'viewer-status','timeline-tracks','timeline-ruler','tl-playhead','tl-timecode',
      'timeline-scroll','media-grid','caption-list','music-grid','file-input',
      'btn-play','btn-split','btn-delete','btn-import','btn-export','btn-new',
      'btn-add-track','btn-captions','btn-music','btn-inspector-close',
      'close-media','close-captions','close-music','close-export',
      'panel-media','panel-captions','panel-music','panel-export',
      'btn-import-file','btn-sample','btn-gen-captions','caption-videotype',
      'caption-text','caption-style','caption-color','btn-apply-caption',
      'music-source','btn-add-music','btn-detect-beats',
      'exp-res','exp-format','exp-quality','exp-captions','btn-export-now',
      'export-progress','exp-pct','export-result','exp-size','exp-dur',
      'zoom-slider','zoom-val','proj-name','bottom-tab','caption-style-row',
      'inspector-scroll','tl-timecode'
    ];
    ids.forEach(id => { DOM[id] = document.getElementById(id); });
    DOM.bottomTabs = document.querySelectorAll('.bottom-tab');
  }

  function bindEvents() {
    // Top actions
    DOM.btnImport.addEventListener('click', () => openPanel('media'));
    DOM.btnNew.addEventListener('click', newProject);
    DOM.btnExport.addEventListener('click', () => openPanel('export'));

    // Play / controls
    DOM.btnPlay.addEventListener('click', togglePlay);
    DOM.btnSplit.addEventListener('click', splitClip);
    DOM.btnDelete.addEventListener('click', deleteSelected);

    // Timeline zoom
    DOM.zoomSlider.addEventListener('input', (e) => {
      state.zoom = parseInt(e.target.value);
      DOM.zoomVal.textContent = state.zoom + '%';
      state.pxPerSec = (state.zoom / 100) * 100;
      renderTracks();
      renderRuler();
    });

    // File import
    DOM.fileInput.addEventListener('change', handleFiles);
    DOM.btnImportFile.addEventListener('click', () => DOM.fileInput.click());
    DOM.btnSample.addEventListener('click', loadSample);

    // Panels
    document.querySelectorAll('.bottom-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const t = tab.dataset.tab;
        document.querySelectorAll('.bottom-tab').forEach(x => x.classList.remove('active'));
        tab.classList.add('active');
        openPanel(t);
      });
    });
    DOM.closeMedia.addEventListener('click', () => closePanel('media'));
    DOM.closeCaptions.addEventListener('click', () => closePanel('captions'));
    DOM.closeMusic.addEventListener('click', () => closePanel('music'));
    DOM.closeExport.addEventListener('click', () => closePanel('export'));

    // Captions
    DOM.btnGenCaptions.addEventListener('click', generateCaptions);
    DOM.btnApplyCaption.addEventListener('click', applyCaptionEdit);
    DOM.captionVideotype.addEventListener('change', (e) => { state.videoType = e.target.value; });

    // Music
    DOM.btnAddMusic.addEventListener('click', addMusicFromPanel);
    DOM.btnDetectBeats.addEventListener('click', detectBeats);
    DOM.musicSource.addEventListener('change', renderMusicGrid);

    // Export
    DOM.btnExportNow.addEventListener('click', runExport);
    ['exp-res','exp-format','exp-quality','exp-captions'].forEach(id => {
      DOM[id].addEventListener('change', updateExportEstimate);
    });

    // Inspector close
    DOM.btnInspectorClose.addEventListener('click', () => {
      document.querySelector('.inspector-panel').classList.remove('open');
    });

    // Timeline scroll -> playhead sync
    DOM.timelineScroll.addEventListener('scroll', (e) => {
      const ruler = DOM.timelineRuler;
      if (ruler) ruler.scrollLeft = e.target.scrollLeft;
    });

    // Keyboard
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      if (e.code === 'KeyS' && e.ctrlKey) { e.preventDefault(); splitClip(); }
      if (e.code === 'Delete' || e.code === 'Backspace') deleteSelected();
      if (e.code === 'KeyZ' && e.metaKey) undo();
    });

    // Window resize
    window.addEventListener('resize', () => {
      renderTracks();
      renderRuler();
    });

    // Touch drag on timeline (playhead scrub)
    let scrubbing = false;
    DOM.timelineScroll.addEventListener('mousedown', (e) => {
      if (e.target.closest('.tl-clip')) return;
      scrubbing = true;
      seekFromX(e.clientX);
    });
    window.addEventListener('mousemove', (e) => {
      if (!scrubbing) return;
      seekFromX(e.clientX);
    });
    window.addEventListener('mouseup', () => { scrubbing = false; });
  }

  // ---------- Project ----------
  function newProject() {
    state.tracks.forEach(t => t.clips = []);
    state.media = [];
    state.captions = [];
    state.music = [];
    state.playhead = 0;
    state.duration = 0;
    state.selectedClipId = null;
    state.selectedMediaId = null;
    renderAll();
    toast('New project');
  }

  async function loadSample() {
    // Create a synthetic sample: color bars + audio tone as a placeholder
    toast('Sample media not available offline — import your own video');
    log('Sample load skipped (offline)');
  }

  // ---------- Media Import ----------
  async function handleFiles(e) {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const type = file.type.startsWith('video') ? 'video' :
                  file.type.startsWith('audio') ? 'audio' : 'image';
      const mediaItem = {
        id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
        type,
        url,
        file,
        name: file.name,
        duration: 0,
        thumb: null,
        width: 0, height: 0,
      };
      state.media.push(mediaItem);

      // Probe duration/dimensions
      if (type === 'video' || type === 'audio') {
        await probeMedia(mediaItem);
      } else {
        await probeImage(mediaItem);
      }
    }
    renderMediaGrid();
    toast(`${files.length} item(s) imported`);
  }

  function probeMedia(item) {
    return new Promise((resolve) => {
      const el = document.createElement(item.type === 'video' ? 'video' : 'audio');
      el.preload = 'metadata';
      el.src = item.url;
      el.onloadedmetadata = () => {
        item.duration = el.duration || 0;
        if (item.type === 'video') { item.width = el.videoWidth; item.height = el.videoHeight; }
        generateThumb(item, el);
        resolve();
      };
      el.onerror = () => resolve();
    });
  }

  function probeImage(item) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        item.width = img.width; item.height = img.height;
        item.duration = 5; // default photo duration
        item.thumb = item.url;
        resolve();
      };
      img.src = item.url;
    });
  }

  function generateThumb(item, el) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 120; canvas.height = 120;
      const ctx = canvas.getContext('2d');
      // seek to ~10% or middle
      el.currentTime = Math.min(el.duration * 0.1, el.duration);
      el.onseeked = () => {
        ctx.fillStyle = '#000'; ctx.fillRect(0,0,120,120);
        ctx.drawImage(el, 0, 0, 120, 120);
        item.thumb = canvas.toDataURL('image/jpeg', 0.7);
      };
    } catch (err) {
      item.thumb = item.url;
    }
  }

  function renderMediaGrid() {
    DOM.mediaGrid.innerHTML = '';
    state.media.forEach(item => {
      const div = document.createElement('div');
      div.className = 'media-item' + (state.selectedMediaId === item.id ? ' selected' : '');
      div.dataset.id = item.id;
      const badge = item.type === 'video' ? 'VIDEO' : item.type === 'audio' ? 'AUDIO' : 'PHOTO';
      div.innerHTML = `
        <img class="media-thumb" src="${item.thumb || item.url}" alt="${item.name}">
        <div class="media-badge">${badge}</div>
        <div style="padding:6px 4px 2px">${truncate(item.name, 14)}</div>
      `;
      div.addEventListener('click', () => {
        state.selectedMediaId = item.id;
        renderMediaGrid();
        showInspectorItem(item);
      });
      div.addEventListener('dblclick', () => addMediaToTimeline(item));
      DOM.mediaGrid.appendChild(div);
    });
  }

  function addMediaToTimeline(item) {
    const track = state.tracks.find(t => t.type === item.type || (item.type === 'image' && t.type === 'photo'));
    if (!track) {
      // fallback: video track
      const vtrack = state.tracks.find(t => t.type === 'video');
      if (!vtrack) return;
      addClipToTrack(vtrack, item);
    } else {
      addClipToTrack(track, item);
    }
    renderTracks();
    state.selectedClipId = null;
    renderAll();
    toast(`Added ${item.name} to timeline`);
  }

  function addClipToTrack(track, mediaItem, start = state.playhead) {
    const dur = mediaItem.duration || 5;
    const clip = {
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2,5),
      mediaId: mediaItem.id,
      media: mediaItem,
      start,
      end: start + dur,
      duration: dur,
      offset: 0, // trim offset within source
      scale: 1,
      speed: 1,
      keyframes: [], // {t, scale, x, y, opacity}
      x: 0, y: 0,
      type: mediaItem.type === 'image' ? 'photo' : mediaItem.type,
    };
    track.clips.push(clip);
    state.duration = Math.max(state.duration, clip.end);
    return clip;
  }

  // ---------- Timeline Rendering ----------
  function renderTracks() {
    DOM.timelineTracks.innerHTML = '';
    const pxPerSec = state.pxPerSec;
    const scrollLeft = DOM.timelineScroll.scrollLeft;

    state.tracks.forEach((track, ti) => {
      // Track row container
      const row = document.createElement('div');
      row.className = 'tl-track';
      row.style.height = state.trackHeight || 56 + 'px';

      // Label
      const label = document.createElement('div');
      label.className = 'tl-track-label';
      label.textContent = track.name;
      row.appendChild(label);

      // Content
      const content = document.createElement('div');
      content.className = 'tl-track-content';
      content.style.position = 'relative';
      content.style.height = '100%';
      content.style.width = (state.duration + 5) * pxPerSec + 'px';

      track.clips.forEach(clip => {
        const el = document.createElement('div');
        el.className = 'tl-clip ' + clip.type + (state.selectedClipId === clip.id ? ' selected' : '');
        el.dataset.id = clip.id;
        const left = clip.start * pxPerSec;
        const width = (clip.end - clip.start) * pxPerSec;
        el.style.left = left + 'px';
        el.style.width = Math.max(width, 40) + 'px';
        el.style.background = track.color;
        el.title = `${clip.media.name} · ${formatTime(clip.start)}–${formatTime(clip.end)}`;

        // inner label
        const nameSpan = document.createElement('span');
        nameSpan.className = 'tl-clip-label';
        nameSpan.textContent = clip.media.name;
        el.appendChild(nameSpan);

        // speed badge
        if ((clip.speed || 1) !== 1) {
          const badge = document.createElement('span');
          badge.className = 'tl-speed-badge';
          badge.textContent = (clip.speed || 1).toFixed(1) + '×';
          el.appendChild(badge);
        }

        // handle
        const handle = document.createElement('div');
        handle.className = 'tl-clip-handle';
        el.appendChild(handle);

        // click select
        el.addEventListener('mousedown', (e) => {
          e.stopPropagation();
          state.selectedClipId = clip.id;
          state.selectedMediaId = clip.mediaId;
          renderTracks();
          renderMediaGrid();
          showInspectorClip(clip);
        });

        // drag
        let dragStartX = 0, dragStartLeft = 0, isDragging = false, isResizing = false;
        const onMove = (e) => {
          const dx = e.clientX - dragStartX;
          if (isResizing) {
            const newEnd = clip.start + (dragStartLeft + dx) / pxPerSec;
            if (newEnd > clip.start + 0.5) {
              clip.end = newEnd;
              clip.duration = clip.end - clip.start;
              renderTracks();
            }
          } else if (isDragging) {
            const newStart = clip.start + dx / pxPerSec;
            if (newStart >= 0) {
              const dur = clip.end - clip.start;
              clip.start = Math.max(0, newStart);
              clip.end = clip.start + dur;
              renderTracks();
            }
          }
        };
        const onUp = () => {
          isDragging = false; isResizing = false;
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          renderTracks();
        };
        el.addEventListener('mousedown', (e) => {
          e.stopPropagation();
          dragStartX = e.clientX;
          dragStartLeft = (clip.end - clip.start) * pxPerSec;
          if (e.target === handle) { isResizing = true; }
          else { isDragging = true; }
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        });
        content.appendChild(el);
      });
      row.appendChild(content);
      DOM.timelineTracks.appendChild(row);
    });

    // Restore scroll
    DOM.timelineScroll.scrollLeft = scrollLeft;
    updatePlayheadPos();
  }

  function renderRuler() {
    DOM.timelineRuler.innerHTML = '';
    const pxPerSec = state.pxPerSec;
    const width = (state.duration + 5) * pxPerSec;
    DOM.timelineRuler.style.width = width + 'px';

    // markers every second (or every 5s if long)
    const step = state.duration > 60 ? 5 : 1;
    for (let t = 0; t <= state.duration + 5; t += step) {
      const m = document.createElement('div');
      m.style.position = 'absolute';
      m.style.left = (t * pxPerSec) + 'px';
      m.style.top = '0'; m.style.bottom = '0';
      m.style.width = '1px';
      m.style.opacity = '0.25';
      m.style.background = '#fff';
      DOM.timelineRuler.appendChild(m);

      const lab = document.createElement('div');
      lab.style.position = 'absolute';
      lab.style.left = (t * pxPerSec) + 'px';
      lab.style.top = '4px';
      lab.style.fontSize = '10px';
      lab.style.color = '#666';
      lab.style.fontFamily = 'monospace';
      lab.textContent = formatTime(t);
      DOM.timelineRuler.appendChild(lab);
    }
  }

  function updatePlayheadPos() {
    const px = state.playhead * state.pxPerSec;
    DOM.previewPlayhead.style.left = px + 'px';
    DOM.previewPlayhead.style.opacity = '1';
    DOM.tlPlayhead.style.left = px + 'px';
    DOM.tlPlayhead.style.opacity = '1';
    updateTimecode();
    renderFrame();
  }

  function seekFromX(clientX) {
    const rect = DOM.timelineScroll.getBoundingClientRect();
    const x = clientX - rect.left + DOM.timelineScroll.scrollLeft;
    const seconds = x / state.pxPerSec;
    state.playhead = Math.max(0, Math.min(seconds, state.duration));
    updatePlayheadPos();
  }

  function updateTimecode() {
    const tc = formatTime(state.playhead);
    DOM.viewerTimecode.textContent = tc;
    DOM.tlTimecode.textContent = tc;
  }

  function formatTime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const cs = Math.floor((sec % 1) * 100);
    return [h, m, s].map(v => String(v).padStart(2, '0')).join(':') + '.' + String(cs).padStart(2, '0');
  }

  function truncate(str, n) { return str.length > n ? str.slice(0, n) + '…' : str; }

  // ---------- Preview / Render ----------
  function renderFrame() {
    const canvas = DOM.previewCanvas;
    const ctx = canvas.getContext('2d');
    const t = state.playhead;
    const { width, height } = state;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);

    // draw active clips at time t
    state.tracks.forEach(track => {
      track.clips.forEach(clip => {
        if (t >= clip.start && t < clip.end) {
          drawClip(ctx, clip, t - clip.start, width, height);
        }
      });
    });

    // draw captions
    state.captions.forEach(cap => {
      if (t >= cap.start && t < cap.end) {
        drawCaption(ctx, cap, width, height);
      }
    });

    // draw playhead overlay (already DOM)
  }

  function drawClip(ctx, clip, localTime, cw, ch) {
    const media = clip.media;
    if (!media) return;
    if (media.type === 'video' || media.type === 'audio') {
      const el = document.createElement(media.type === 'video' ? 'video' : 'video');
      // For preview we just draw a colored placeholder with label
      ctx.fillStyle = clip.type === 'photo' ? '#8b5cf6' : '#3b82f6';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px Inter';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(media.name, cw/2, ch/2);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '14px Inter';
      ctx.fillText(`t=${localTime.toFixed(2)}s`, cw/2, ch/2 + 30);
    } else if (media.type === 'image') {
      const img = new Image();
      img.src = media.thumb || media.url;
      img.onload = () => {
        // fit cover
        const scale = Math.max(cw / img.width, ch / img.height) * clip.scale;
        const w = img.width * scale;
        const h = img.height * scale;
        const x = (cw - w) / 2 + clip.x;
        const y = (ch - h) / 2 + clip.y;
        ctx.drawImage(img, x, y, w, h);
      };
    }
  }

  function drawCaption(ctx, cap, cw, ch) {
    if (window.Captions && window.Captions.drawCaption) {
      window.Captions.drawCaption(ctx, cap, cw, ch);
      return;
    }
    ctx.save();
    ctx.font = 'bold 44px Inter';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cap.color || '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 12;
    ctx.fillText(cap.text, cw / 2, ch * 0.84);
    ctx.restore();
  }

  // ---------- Playback ----------
  function togglePlay() {
    state.playing = !state.playing;
    DOM.btnPlay.innerHTML = state.playing ? '<span class="ti">⏸</span>' : '<span class="ti">▶</span>';
    if (state.playing) {
      lastTime = performance.now();
      loop();
    }
  }

  function loop(now) {
    if (!state.playing) return;
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    state.playhead += dt;
    if (state.playhead >= state.duration) state.playhead = 0;
    updatePlayheadPos();
    raf = requestAnimationFrame(loop);
  }

  function seek(sec) {
    state.playhead = Math.max(0, Math.min(sec, state.duration));
    updatePlayheadPos();
  }

  function splitClip() {
    if (!state.selectedClipId) { toast('Select a clip first'); return; }
    let target = null;
    state.tracks.forEach(t => {
      const c = t.clips.find(c => c.id === state.selectedClipId);
      if (c) target = c;
    });
    if (!target) return;
    const splitAt = state.playhead;
    if (splitAt <= target.start || splitAt >= target.end) { toast('Playhead must be inside clip'); return; }
    const dur = target.end - target.start;
    target.end = splitAt;
    target.duration = splitAt - target.start;
    const right = {
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2,5),
      mediaId: target.mediaId,
      media: target.media,
      start: splitAt,
      end: target.start + dur,
      duration: dur - (splitAt - target.start),
      offset: target.offset + (splitAt - target.start),
      scale: target.scale, x: target.x, y: target.y,
      type: target.type,
    };
    const track = state.tracks.find(t => t.clips.includes(target));
    track.clips.push(right);
    renderTracks();
    toast('Clip split');
  }

  function deleteSelected() {
    if (!state.selectedClipId) { toast('Select a clip first'); return; }
    state.tracks.forEach(t => {
      t.clips = t.clips.filter(c => c.id !== state.selectedClipId);
    });
    state.selectedClipId = null;
    renderTracks();
    renderAll();
    toast('Clip deleted');
  }

  // ---------- Inspector ----------
  function showInspectorClip(clip) {
    const box = DOM.inspectorScroll;
    box.innerHTML = '';
    const s = document.createElement('div');
    s.className = 'inspector-section';
    s.innerHTML = `
      <div class="inspector-section-title">${clip.media.name}</div>
      <div class="inspector-row"><label>Start</label><input type="number" step="0.1" value="${clip.start.toFixed(1)}" id="ins-start"></div>
      <div class="inspector-row"><label>Duration</label><input type="number" step="0.1" value="${clip.duration.toFixed(1)}" id="ins-dur"></div>
      <div class="inspector-row"><label>Scale</label><input type="range" min="0.5" max="2" step="0.05" value="${clip.scale}" id="ins-scale"></div>
      <div class="inspector-row"><label>Position X</label><input type="number" value="${clip.x}" id="ins-x"></div>
      <div class="inspector-row"><label>Position Y</label><input type="number" value="${clip.y}" id="ins-y"></div>
      <div class="inspector-row"><label>Speed</label><input type="number" step="0.1" min="0.1" max="8" value="${clip.speed || 1}" id="ins-speed"></div>
      <button class="inspector-btn" id="btn-ins-remove">Remove Clip</button>
    `;
    box.appendChild(s);

    DOM.insStart = box.querySelector('#ins-start');
    DOM.insDur = box.querySelector('#ins-dur');
    DOM.insScale = box.querySelector('#ins-scale');
    DOM.insX = box.querySelector('#ins-x');
    DOM.insY = box.querySelector('#ins-y');
    DOM.insSpeed = box.querySelector('#ins-speed');
    const btnRemove = box.querySelector('#btn-ins-remove');
    btnRemove.addEventListener('click', () => { deleteSelected(); document.querySelector('.inspector-panel').classList.remove('open'); });

    const apply = () => {
      clip.start = parseFloat(DOM.insStart.value) || 0;
      clip.duration = parseFloat(DOM.insDur.value) || 1;
      clip.end = clip.start + clip.duration;
      clip.scale = parseFloat(DOM.insScale.value) || 1;
      clip.x = parseFloat(DOM.insX.value) || 0;
      clip.y = parseFloat(DOM.insY.value) || 0;
      clip.speed = parseFloat(DOM.insSpeed.value) || 1;
      // adjust end based on speed so duration on screen matches
      clip.end = clip.start + (clip.duration / clip.speed);
      renderTracks();
    };
    [DOM.insStart, DOM.insDur, DOM.insX, DOM.insY, DOM.insSpeed].forEach(el => el.addEventListener('change', apply));
    [DOM.insScale, DOM.insSpeed].forEach(el => el.addEventListener('input', apply));
  }

  function showInspectorItem(item) {
    const box = DOM.inspectorScroll;
    box.innerHTML = '';
    const s = document.createElement('div');
    s.className = 'inspector-section';
    s.innerHTML = `
      <div class="inspector-section-title">${item.name}</div>
      <div class="inspector-row"><label>Type</label><span style="color:var(--text)">${item.type}</span></div>
      <div class="inspector-row"><label>Duration</label><span style="color:var(--text)">${item.duration.toFixed(1)}s</span></div>
      <div class="inspector-row"><label>Size</label><span style="color:var(--text)">${item.width}×${item.height}</span></div>
      <button class="inspector-btn" id="ins-add-timeline">Add to Timeline</button>
    `;
    box.appendChild(s);
    box.querySelector('#ins-add-timeline').addEventListener('click', () => { addMediaToTimeline(item); document.querySelector('.inspector-panel').classList.remove('open'); });
  }

  // ---------- Panels ----------
  function openPanel(name) {
    document.querySelectorAll('.panel-overlay').forEach(p => p.classList.remove('open'));
    const p = document.getElementById('panel-' + name);
    if (p) p.classList.add('open');
  }
  function closePanel(name) {
    const p = document.getElementById('panel-' + name);
    if (p) p.classList.remove('open');
  }

  // ---------- Render All ----------
  function renderAll() {
    renderTracks();
    renderRuler();
    renderMediaGrid();
    updateTimecode();
    renderFrame();
  }

  // ---------- Toast ----------
  function toast(msg) {
    const el = DOM.toast;
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2000);
  }

  function log(msg) { console.log('[ProCut]', msg); }

  // ---------- Aspect ----------
  function setAspect(asp) {
    state.aspect = asp;
    if (asp === 'vertical') { state.width = 1080; state.height = 1920; }
    else if (asp === 'square') { state.width = 1080; state.height = 1080; }
    else if (asp === '1080') { state.width = 1920; state.height = 1080; }
    else if (asp === '720') { state.width = 1280; state.height = 720; }
    else if (asp === '4k') { state.width = 3840; state.height = 2160; }
    DOM.previewCanvas.width = state.width;
    DOM.previewCanvas.height = state.height;
    renderFrame();
  }
  DOM.expRes.addEventListener('change', (e) => setAspect(e.target.value));

  // ---------- Expose ----------
  window.App = {
    init, seek, renderAll, addMediaToTimeline, state,
    setAspect, addClipToTrack,
  };

  return { init, state, renderAll };
})();

// Boot
document.addEventListener('DOMContentLoaded', () => App.init());
