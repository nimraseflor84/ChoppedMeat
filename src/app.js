// ═══════════════════════════════════════
// CHOPPED MEAT – Video Editor (Electron)
// ═══════════════════════════════════════

const state = {
  mediaPool: [],
  tracks: [],
  selectedClip: null,
  selectedTrack: null,
  isPlaying: false,
  currentTime: 0,
  totalDuration: 0,
  zoom: 100,
  pps: 100, // pixels per second
  projectRes: '1920x1080',
  projectFPS: 30,
};

let mediaIdCounter = 0, trackIdCounter = 0, clipIdCounter = 0;
let animFrame = null;
let activeMedia = null; // 'video' or 'audio'

const $video = document.getElementById('previewVideo');
const $audio = document.getElementById('previewAudio');

// ─── UTILITY ───
function fmt(sec) {
  if (!sec || isNaN(sec)) return '00:00.00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2,'0')}:${s.toFixed(2).padStart(5,'0')}`;
}

function toast(msg, type = '') {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

function waveformSVG(w, h, color) {
  let d = `M0,${h/2}`;
  const n = Math.max(15, Math.floor(w / 3));
  for (let i = 0; i <= n; i++) {
    d += ` L${(i/n)*w},${h/2 + (Math.random()-.5)*h*.8}`;
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.5"/></svg>`;
}

// ═══════════════════════════════════════
// FILE IMPORT (native Electron dialog)
// ═══════════════════════════════════════
async function importFiles() {
  try {
    const files = await window.api.openFiles();
    if (!files || files.length === 0) return;

    for (const f of files) {
      const id = ++mediaIdCounter;
      state.mediaPool.push({
        id,
        name: f.name,
        path: f.path,
        type: f.type,
        duration: f.duration || 0,
        width: f.width || 0,
        height: f.height || 0,
        hasAudio: f.hasAudio || false,
        codec: f.codec || '',
        bitrate: f.bitrate || 0,
        fps: f.fps || 0,
        size: f.size || 0,
      });
    }
    renderMediaPool();
    updateProjectInfo();
    toast(`${files.length} Datei(en) importiert.`, 'success');
  } catch (err) {
    console.error('Import error:', err);
    toast('Fehler beim Importieren: ' + err.message);
  }
}

// Drag & drop from OS
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', async e => {
  e.preventDefault();
  const files = e.dataTransfer.files;
  if (!files || files.length === 0) return;

  let imported = 0;
  for (const file of files) {
    // In Electron, file.path gives the real filesystem path
    const filePath = file.path;
    if (!filePath) continue;
    try {
      const info = await window.api.getMediaInfo(filePath);
      const id = ++mediaIdCounter;
      state.mediaPool.push({
        id, name: info.name, path: info.path, type: info.type,
        duration: info.duration || 0, width: info.width || 0, height: info.height || 0,
        hasAudio: info.hasAudio || false, codec: info.codec || '', fps: info.fps || 0, size: info.size || 0,
      });
      imported++;
    } catch (err) {
      console.warn('Failed to probe:', filePath, err);
    }
  }
  if (imported > 0) {
    renderMediaPool();
    updateProjectInfo();
    toast(`${imported} Datei(en) importiert.`, 'success');
  }
});

// ═══════════════════════════════════════
// MEDIA POOL
// ═══════════════════════════════════════
function renderMediaPool() {
  const list = document.getElementById('mediaList');
  list.innerHTML = '';
  state.mediaPool.forEach(m => {
    const div = document.createElement('div');
    div.className = 'media-item';
    div.draggable = true;
    div.dataset.mediaId = m.id;

    div.addEventListener('dragstart', e => {
      state.dragData = { type: 'media', mediaId: m.id };
      e.dataTransfer.effectAllowed = 'copy';
    });
    div.addEventListener('dblclick', () => previewMedia(m));

    const icon = m.type === 'video' ? '🎬' : m.type === 'audio' ? '🎵' : '🖼';
    const dur = m.duration ? fmt(m.duration) : '—';
    const res = m.width ? `${m.width}×${m.height}` : '';
    const sizeStr = m.size ? ` · ${(m.size / 1048576).toFixed(1)} MB` : '';

    div.innerHTML = `
      <div class="media-thumb"><span class="th-icon">${icon}</span></div>
      <div class="media-info">
        <div class="media-name" title="${m.name}">${m.name}</div>
        <div class="media-meta">${m.type.toUpperCase()} · ${dur}${res ? ' · '+res : ''}${sizeStr}</div>
      </div>
      <button class="media-remove" onclick="event.stopPropagation();removeMedia(${m.id})" title="Entfernen">✕</button>
    `;
    list.appendChild(div);
  });
}

function removeMedia(id) {
  state.mediaPool = state.mediaPool.filter(m => m.id !== id);
  renderMediaPool();
}

// ═══════════════════════════════════════
// PREVIEW
// ═══════════════════════════════════════
function previewMedia(media) {
  pausePlayback();
  const placeholder = document.getElementById('previewPlaceholder');
  const controls = document.getElementById('previewControls');

  if (media.type === 'video') {
    activeMedia = 'video';
    $audio.pause(); $audio.src = '';
    $video.src = 'file://' + media.path;
    $video.volume = document.getElementById('volumeSlider').value / 100;
    $video.muted = false;
    $video.style.display = 'block';
    placeholder.style.display = 'none';
    controls.style.display = 'flex';
    $video.load();
    $video.play().then(() => {
      state.isPlaying = true;
      updatePlayBtn();
      startPlayLoop();
    }).catch(() => {
      state.isPlaying = false;
      updatePlayBtn();
    });
  } else if (media.type === 'audio') {
    activeMedia = 'audio';
    $video.pause(); $video.src = ''; $video.style.display = 'none';
    $audio.src = 'file://' + media.path;
    $audio.volume = document.getElementById('volumeSlider').value / 100;
    $audio.muted = false;
    placeholder.innerHTML = `<span style="font-size:48px">🎵</span><span style="color:#42a5f5">${media.name}</span>`;
    placeholder.style.display = 'flex';
    controls.style.display = 'flex';
    $audio.load();
    $audio.play().then(() => {
      state.isPlaying = true;
      updatePlayBtn();
      startPlayLoop();
    }).catch(() => {
      state.isPlaying = false;
      updatePlayBtn();
    });
  }
}

function getMedia() {
  if (activeMedia === 'video' && $video.src) return $video;
  if (activeMedia === 'audio' && $audio.src) return $audio;
  if ($video.src && $video.src !== 'file://') return $video;
  if ($audio.src && $audio.src !== 'file://') return $audio;
  return $video;
}

// ═══════════════════════════════════════
// PLAYBACK
// ═══════════════════════════════════════
function togglePlayback() {
  state.isPlaying ? pausePlayback() : startPlayback();
}

function startPlayback() {
  const m = getMedia();
  if (!m.src || m.src === 'file://') {
    toast('Kein Medium geladen. Doppelklicke ein Medium im Pool.', '');
    return;
  }
  state.isPlaying = true;
  updatePlayBtn();
  m.volume = document.getElementById('volumeSlider').value / 100;
  m.muted = false;
  m.play().catch(() => { state.isPlaying = false; updatePlayBtn(); });
  startPlayLoop();
}

function pausePlayback() {
  state.isPlaying = false;
  updatePlayBtn();
  try { $video.pause(); } catch(e) {}
  try { $audio.pause(); } catch(e) {}
  cancelAnimationFrame(animFrame);
}

function updatePlayBtn() {
  document.getElementById('playBtn').textContent = state.isPlaying ? '⏸' : '▶';
}

function startPlayLoop() {
  cancelAnimationFrame(animFrame);
  (function loop() {
    if (!state.isPlaying) return;
    const m = getMedia();
    if (m && m.readyState >= 2) {
      state.currentTime = m.currentTime;
      const d = m.duration || 1;
      document.getElementById('progressFill').style.width = (state.currentTime/d*100)+'%';
      document.getElementById('timeDisplay').textContent = `${fmt(state.currentTime)} / ${fmt(d)}`;
      document.getElementById('playhead').style.left = (170 + state.currentTime * state.pps) + 'px';
    }
    animFrame = requestAnimationFrame(loop);
  })();
}

// Progress bar click/drag
const progBar = document.getElementById('progressBar');
let seeking = false;
progBar.addEventListener('mousedown', e => { seeking = true; seekTo(e); });
document.addEventListener('mousemove', e => { if (seeking) seekTo(e); });
document.addEventListener('mouseup', () => seeking = false);

function seekTo(e) {
  const rect = progBar.getBoundingClientRect();
  const r = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const m = getMedia();
  if (m && m.duration && isFinite(m.duration)) {
    m.currentTime = r * m.duration;
    state.currentTime = m.currentTime;
    document.getElementById('playhead').style.left = (170 + m.currentTime * state.pps) + 'px';
  }
}

function setVolume(val) {
  const v = val / 100;
  $video.volume = v; $audio.volume = v;
  $video.muted = v === 0; $audio.muted = v === 0;
  document.getElementById('volIcon').textContent = v === 0 ? '🔇' : v < .5 ? '🔉' : '🔊';
}

function toggleMute() {
  const sl = document.getElementById('volumeSlider');
  if (parseFloat(sl.value) > 0) { sl.dataset.prev = sl.value; sl.value = 0; }
  else { sl.value = sl.dataset.prev || 100; }
  setVolume(sl.value);
}

// Media ended
$video.addEventListener('ended', () => { state.isPlaying = false; updatePlayBtn(); cancelAnimationFrame(animFrame); });
$audio.addEventListener('ended', () => { state.isPlaying = false; updatePlayBtn(); cancelAnimationFrame(animFrame); });

// ═══════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════
function jumpToStart() {
  state.currentTime = 0;
  const m = getMedia();
  if (m && m.readyState >= 1) m.currentTime = 0;
  document.getElementById('playhead').style.left = '170px';
  document.getElementById('progressFill').style.width = '0%';
  const d = (m && m.duration && isFinite(m.duration)) ? m.duration : state.totalDuration;
  document.getElementById('timeDisplay').textContent = `${fmt(0)} / ${fmt(d)}`;
  document.getElementById('timelineScroll').scrollLeft = 0;
}

function jumpToEnd() {
  calcDuration();
  const end = state.totalDuration;
  state.currentTime = end;
  const m = getMedia();
  if (m && m.readyState >= 1 && m.duration) m.currentTime = Math.min(end, m.duration);
  document.getElementById('playhead').style.left = (170 + end * state.pps) + 'px';
  document.getElementById('progressFill').style.width = '100%';
  const d = (m && m.duration && isFinite(m.duration)) ? m.duration : state.totalDuration;
  document.getElementById('timeDisplay').textContent = `${fmt(end)} / ${fmt(d)}`;
  const sc = document.getElementById('timelineScroll');
  sc.scrollLeft = Math.max(0, end * state.pps - sc.clientWidth + 200);
}

// ═══════════════════════════════════════
// TRACKS
// ═══════════════════════════════════════
function addTrack(type) {
  const id = ++trackIdCounter;
  const names = { video: 'Video', audio: 'Audio', overlay: 'Overlay' };
  state.tracks.push({
    id, name: `${names[type]} ${id}`, type, clips: [],
    muted: false, solo: false, loop: false, removeAudio: false
  });
  renderTracks();
  updateProjectInfo();
  toast(`${names[type]}-Spur hinzugefügt.`, 'info');
}

function removeTrack(tid) {
  state.tracks = state.tracks.filter(t => t.id !== tid);
  renderTracks();
  updateProjectInfo();
}

function toggleProp(tid, prop) {
  const t = state.tracks.find(t => t.id === tid);
  if (t) { t[prop] = !t[prop]; renderTracks(); updateLoopGhosts(); }
}

function renderTracks() {
  const cont = document.getElementById('tracksContainer');
  const empty = document.getElementById('emptyTimeline');
  if (state.tracks.length === 0) { cont.style.display = 'none'; empty.style.display = 'flex'; return; }
  cont.style.display = 'block'; empty.style.display = 'none';

  const ph = document.getElementById('playhead');
  cont.innerHTML = ''; cont.appendChild(ph);

  state.tracks.forEach(track => {
    const row = document.createElement('div');
    row.className = 'track-row';
    row.dataset.trackId = track.id;
    row.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    row.addEventListener('drop', e => {
      e.preventDefault();
      if (state.dragData && state.dragData.type === 'media') {
        addClipToTrack(track.id, state.dragData.mediaId, e);
        state.dragData = null;
      }
    });

    const colors = { video: 'var(--tv)', audio: 'var(--ta)', overlay: 'var(--to)' };
    const badges = { video: 'VID', audio: 'AUD', overlay: 'OVR' };
    const mu = track.muted ? ' on mute' : '';
    const so = track.solo ? ' on solo' : '';
    const lo = track.loop ? ' on loop' : '';
    const ra = track.removeAudio ? ' on rm-audio' : '';
    const loopInfo = track.loop ? `<div class="loop-info">⟳ Loop aktiv</div>` : '';

    row.innerHTML = `
      <div class="track-header">
        <div class="track-title-row">
          <div class="track-dot" style="background:${colors[track.type]}"></div>
          <span class="track-name">${track.name}</span>
          <span class="track-badge ${track.type}">${badges[track.type]}</span>
        </div>
        <div class="track-controls">
          <button class="track-btn${mu}" onclick="toggleProp(${track.id},'muted')" title="Stumm">M</button>
          <button class="track-btn${so}" onclick="toggleProp(${track.id},'solo')" title="Solo">S</button>
          <button class="track-btn${lo}" onclick="toggleProp(${track.id},'loop')" title="Loop">⟳</button>
          ${track.type==='video'?`<button class="track-btn${ra}" onclick="toggleProp(${track.id},'removeAudio')" title="Audio entfernen">🔇</button>`:''}
          <button class="track-btn" onclick="removeTrack(${track.id})" title="Spur löschen" style="margin-left:auto">✕</button>
        </div>
        ${loopInfo}
      </div>
      <div class="track-content" data-track-id="${track.id}"></div>
    `;
    cont.appendChild(row);
    renderClips(track, row.querySelector('.track-content'));
  });

  updateTimeRuler();
  updatePlayheadH();
  updateLoopGhosts();
}

function addClipToTrack(trackId, mediaId, event) {
  const track = state.tracks.find(t => t.id === trackId);
  const media = state.mediaPool.find(m => m.id === mediaId);
  if (!track || !media) return;

  const tc = document.querySelector(`.track-content[data-track-id="${trackId}"]`);
  let ox = 0;
  if (event && tc) { ox = Math.max(0, event.clientX - tc.getBoundingClientRect().left); }
  const st = ox / state.pps;

  track.clips.push({
    id: ++clipIdCounter, mediaId: media.id, name: media.name, type: media.type,
    filePath: media.path, startTime: st, duration: media.duration || 5,
    originalDuration: media.duration || 5, volume: 100, speed: 100,
  });
  renderTracks(); updateProjectInfo(); calcDuration();

  if (media.type === 'video' || media.type === 'audio') previewMedia(media);
  toast(`"${media.name}" hinzugefügt.`, 'success');
}

function renderClips(track, container) {
  track.clips.forEach(clip => {
    const el = document.createElement('div');
    el.className = `clip ${clip.type}-clip`;
    el.dataset.clipId = clip.id;
    if (state.selectedClip && state.selectedClip.id === clip.id) el.classList.add('selected');

    const l = clip.startTime * state.pps;
    const w = Math.max(16, clip.duration * state.pps);
    el.style.left = l+'px'; el.style.width = w+'px';

    const wc = clip.type==='video' ? '#e53935' : clip.type==='audio' ? '#42a5f5' : '#ab47bc';
    el.innerHTML = `
      <div class="clip-wave">${waveformSVG(w, 38, wc)}</div>
      <div class="clip-inner"><span class="clip-name">${clip.name}</span><span class="clip-dur">${fmt(clip.duration)}</span></div>
      <div class="clip-resize l"></div><div class="clip-resize r"></div>
      <button class="clip-remove" onclick="event.stopPropagation();removeClip(${track.id},${clip.id})">✕</button>
    `;

    el.addEventListener('click', e => {
      if (e.target.classList.contains('clip-remove')) return;
      selectClip(track.id, clip.id);
    });

    // Drag clip
    el.addEventListener('mousedown', e => {
      if (e.target.classList.contains('clip-resize') || e.target.classList.contains('clip-remove')) return;
      let dragging = true, sx = e.clientX, orig = clip.startTime;
      el.style.zIndex = 10;
      const onM = ev => { if (!dragging) return; clip.startTime = Math.max(0, orig + (ev.clientX-sx)/state.pps); el.style.left = (clip.startTime*state.pps)+'px'; calcDuration(); updateLoopGhosts(); };
      const onU = () => { dragging = false; el.style.zIndex = ''; document.removeEventListener('mousemove',onM); document.removeEventListener('mouseup',onU); };
      document.addEventListener('mousemove',onM); document.addEventListener('mouseup',onU);
    });

    // Resize right
    el.querySelector('.clip-resize.r').addEventListener('mousedown', e => {
      e.stopPropagation(); const sx = e.clientX, od = clip.duration;
      const onM = ev => { clip.duration = Math.max(.5, od+(ev.clientX-sx)/state.pps); el.style.width = (clip.duration*state.pps)+'px'; calcDuration(); updateLoopGhosts(); };
      const onU = () => { document.removeEventListener('mousemove',onM); document.removeEventListener('mouseup',onU); renderTracks(); };
      document.addEventListener('mousemove',onM); document.addEventListener('mouseup',onU);
    });

    container.appendChild(el);
  });
}

function removeClip(tid, cid) {
  const t = state.tracks.find(t => t.id === tid);
  if (t) { t.clips = t.clips.filter(c => c.id !== cid); if (state.selectedClip?.id === cid) { state.selectedClip = null; document.getElementById('clipPropsSection').style.display = 'none'; } renderTracks(); updateProjectInfo(); calcDuration(); }
}

function selectClip(tid, cid) {
  const t = state.tracks.find(t => t.id === tid);
  if (!t) return;
  const c = t.clips.find(c => c.id === cid);
  if (!c) return;
  state.selectedClip = c; state.selectedTrack = t;

  document.querySelectorAll('.clip').forEach(el => el.classList.remove('selected'));
  document.querySelector(`[data-clip-id="${cid}"]`)?.classList.add('selected');

  const sec = document.getElementById('clipPropsSection');
  sec.style.display = 'block';
  document.getElementById('clipPropName').textContent = c.name;
  document.getElementById('clipPropDuration').textContent = fmt(c.duration);
  document.getElementById('clipPropStart').textContent = fmt(c.startTime);
  document.getElementById('clipVolume').value = c.volume;
  document.getElementById('clipVolumeVal').textContent = c.volume+'%';
  document.getElementById('clipSpeed').value = c.speed;
  document.getElementById('clipSpeedVal').textContent = (c.speed/100).toFixed(1)+'×';
}

function updateClipVolume(v) { if (state.selectedClip) { state.selectedClip.volume = +v; document.getElementById('clipVolumeVal').textContent = v+'%'; } }
function updateClipSpeed(v) { if (state.selectedClip) { state.selectedClip.speed = +v; document.getElementById('clipSpeedVal').textContent = (v/100).toFixed(1)+'×'; } }

// ═══════════════════════════════════════
// LOOP SYSTEM
// ═══════════════════════════════════════
function updateLoopGhosts() {
  document.querySelectorAll('.clip.loop-ghost').forEach(g => g.remove());
  calcDuration();
  const maxDur = state.totalDuration;
  if (maxDur <= 0) return;

  state.tracks.forEach(track => {
    if (!track.loop || track.clips.length === 0) return;
    const tc = document.querySelector(`.track-content[data-track-id="${track.id}"]`);
    if (!tc) return;

    let trackEnd = 0;
    track.clips.forEach(c => { const e = c.startTime + c.duration; if (e > trackEnd) trackEnd = e; });
    if (trackEnd <= 0 || trackEnd >= maxDur) return;

    let off = trackEnd, safe = 0;
    while (off < maxDur && safe < 80) {
      track.clips.forEach(c => {
        const gs = off + c.startTime;
        if (gs >= maxDur) return;
        const gd = Math.min(c.duration, maxDur - gs);
        if (gd <= 0) return;
        const ghost = document.createElement('div');
        ghost.className = `clip ${c.type}-clip loop-ghost`;
        ghost.style.left = (gs * state.pps) + 'px';
        ghost.style.width = (gd * state.pps) + 'px';
        const wc = c.type==='video'?'#e53935':c.type==='audio'?'#42a5f5':'#ab47bc';
        ghost.innerHTML = `<div class="clip-wave">${waveformSVG(gd*state.pps,38,wc)}</div><div class="clip-inner"><span class="clip-name">⟳ ${c.name}</span></div>`;
        tc.appendChild(ghost);
      });
      off += trackEnd; safe++;
    }
  });
}

// ═══════════════════════════════════════
// ZOOM & RULER
// ═══════════════════════════════════════
function setZoom(val) {
  state.zoom = Math.max(1, parseFloat(val));
  state.pps = state.zoom;
  document.getElementById('zoomLabel').textContent = state.zoom < 10 ? state.zoom.toFixed(1)+' px/s' : Math.round(state.zoom)+' px/s';
  document.getElementById('zoomSlider').value = val;
  renderTracks();
}

function zoomTimeline(dir) {
  let v = state.zoom;
  if (v < 10) v += dir * 2; else if (v < 50) v += dir * 10; else v += dir * 20;
  setZoom(Math.max(1, Math.min(500, v)));
}

function fitTimeline() {
  calcDuration();
  if (state.totalDuration <= 0) { setZoom(100); return; }
  const sc = document.getElementById('timelineScroll');
  const w = sc.clientWidth - 190;
  setZoom(Math.min(500, Math.max(1, w / (state.totalDuration + 2))));
  sc.scrollLeft = 0;
  toast('Timeline eingepasst.', 'info');
}

function updateTimeRuler() {
  const ruler = document.getElementById('timeRuler');
  ruler.innerHTML = '';
  calcDuration();
  const dur = Math.max(30, state.totalDuration + 10);
  const tw = dur * state.pps + 170;
  ruler.style.width = tw + 'px';

  let iv = 1;
  if (state.pps < 3) iv = 60;
  else if (state.pps < 8) iv = 30;
  else if (state.pps < 15) iv = 10;
  else if (state.pps < 30) iv = 5;
  else if (state.pps < 60) iv = 2;

  for (let t = 0; t <= dur; t += iv) {
    const mk = document.createElement('div');
    mk.className = `ruler-mark ${t%(iv*5)===0?'major':''}`;
    mk.style.left = (170 + t*state.pps) + 'px';
    mk.textContent = fmt(t).replace(/\.00$/,'');
    ruler.appendChild(mk);
  }
  document.querySelectorAll('.track-content').forEach(c => c.style.minWidth = (tw-170)+'px');
}

function updatePlayheadH() {
  const c = document.getElementById('tracksContainer');
  document.getElementById('playhead').style.height = c.scrollHeight + 'px';
}

// ═══════════════════════════════════════
// PROJECT
// ═══════════════════════════════════════
function calcDuration() {
  let max = 0;
  state.tracks.forEach(t => t.clips.forEach(c => { const e = c.startTime+c.duration; if(e>max) max=e; }));
  state.totalDuration = max;
  document.getElementById('totalDuration').textContent = fmt(max);
  return max;
}

function updateProjectInfo() {
  let clips = 0;
  state.tracks.forEach(t => clips += t.clips.length);
  document.getElementById('totalTracks').textContent = state.tracks.length;
  document.getElementById('totalClips').textContent = clips;
  calcDuration();
}

function updateProjectSettings() {
  state.projectRes = document.getElementById('projectRes').value;
  state.projectFPS = +document.getElementById('projectFPS').value;
  const badge = document.getElementById('qualityBadge');
  const map = { '3840x2160':['uhd','UHD 4K'], '1920x1080':['fhd','FHD 1080p'], '1280x720':['hd','HD 720p'], '854x480':['sd','SD 480p'] };
  const [cls, txt] = map[state.projectRes] || ['sd', state.projectRes];
  badge.className = 'quality-badge ' + cls; badge.textContent = txt;
}

function updateAdjustments() {
  const b = document.getElementById('adjBrightness').value;
  const c = document.getElementById('adjContrast').value;
  const s = document.getElementById('adjSaturation').value;
  document.getElementById('adjBrightnessVal').textContent = b;
  document.getElementById('adjContrastVal').textContent = c;
  document.getElementById('adjSaturationVal').textContent = s;
  $video.style.filter = `brightness(${1+b/200}) contrast(${1+c/200}) saturate(${1+s/200})`;
}

// ═══════════════════════════════════════
// EXPORT (via ffmpeg in main process)
// ═══════════════════════════════════════
function openExportModal() {
  document.getElementById('exportModal').classList.add('show');
  document.getElementById('exportProgress').classList.remove('show');
  document.getElementById('exportBtn').disabled = false;
}
function closeExportModal() { document.getElementById('exportModal').classList.remove('show'); }

// Listen for progress from main process
if (window.api && window.api.onExportProgress) {
  window.api.onExportProgress(percent => {
    document.getElementById('exportProgressFill').style.width = percent + '%';
    document.getElementById('exportProgressText').textContent = percent >= 100 ? '✓ Abgeschlossen!' : `Exportiere... ${percent}%`;
  });
}

async function startExport() {
  const name = document.getElementById('exportFilename').value.trim() || 'Chopped_Meat_Export';
  const format = document.getElementById('exportFormat').value;
  const quality = document.getElementById('exportQuality').value;
  let resolution = document.getElementById('exportResolution').value;
  if (resolution === 'original') resolution = state.projectRes;

  document.getElementById('exportProgress').classList.add('show');
  document.getElementById('exportBtn').disabled = true;
  document.getElementById('exportProgressFill').style.width = '0%';
  document.getElementById('exportProgressText').textContent = 'Vorbereitung...';

  try {
    const result = await window.api.exportVideo({
      outputName: name, format, quality, resolution,
      fps: state.projectFPS,
      tracks: state.tracks.map(t => ({
        type: t.type, muted: t.muted, removeAudio: t.removeAudio, loop: t.loop,
        clips: t.clips.map(c => ({
          filePath: c.filePath, startTime: c.startTime, duration: c.duration,
          volume: c.volume, speed: c.speed
        }))
      })),
      totalDuration: state.totalDuration,
      brightness: +document.getElementById('adjBrightness').value,
      contrast: +document.getElementById('adjContrast').value,
      saturation: +document.getElementById('adjSaturation').value,
    });

    if (result.success) {
      toast(`✓ Export gespeichert: ${result.path}`, 'success');
      setTimeout(() => {
        closeExportModal();
        if (result.path) window.api.showInFolder(result.path);
      }, 1500);
    } else {
      if (result.reason !== 'cancelled') toast('Export fehlgeschlagen: ' + result.reason);
      document.getElementById('exportProgress').classList.remove('show');
      document.getElementById('exportBtn').disabled = false;
    }
  } catch (err) {
    toast('Export-Fehler: ' + err.message);
    document.getElementById('exportProgress').classList.remove('show');
    document.getElementById('exportBtn').disabled = false;
  }
}

// ═══════════════════════════════════════
// UNDO/REDO (placeholder)
// ═══════════════════════════════════════
function undoAction() { toast('Rückgängig', 'info'); }
function redoAction() { toast('Wiederherstellen', 'info'); }

// ═══════════════════════════════════════
// KEYBOARD SHORTCUTS
// ═══════════════════════════════════════
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); togglePlayback(); }
  if (e.code === 'Delete' || e.code === 'Backspace') {
    if (state.selectedClip && state.selectedTrack) removeClip(state.selectedTrack.id, state.selectedClip.id);
  }
  if ((e.metaKey||e.ctrlKey) && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redoAction() : undoAction(); }
  if ((e.metaKey||e.ctrlKey) && e.code === 'KeyE') { e.preventDefault(); openExportModal(); }
  if (e.code === 'Equal'||e.code === 'NumpadAdd') zoomTimeline(1);
  if (e.code === 'Minus'||e.code === 'NumpadSubtract') zoomTimeline(-1);
  if (e.code === 'KeyF') fitTimeline();
  if (e.code === 'Home') { e.preventDefault(); jumpToStart(); }
  if (e.code === 'End') { e.preventDefault(); jumpToEnd(); }
});

// ═══════════════════════════════════════
// INIT
// ═══════════════════════════════════════
updateProjectSettings();
updateProjectInfo();
renderTracks();

document.getElementById('exportModal').addEventListener('click', e => {
  if (e.target === document.getElementById('exportModal')) closeExportModal();
});
