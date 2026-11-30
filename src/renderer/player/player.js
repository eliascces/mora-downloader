'use strict';

const api = window.mora;

const LS_MODE = 'mora.player.mode';
const LS_CLEAN = 'mora.player.clean';
const LS_VOLUME = 'mora.player.volume';

const els = {
  player: document.getElementById('player'),
  video: document.getElementById('video'),
  empty: document.getElementById('empty'),
  audioStage: document.getElementById('audioStage'),
  audioTitle: document.getElementById('audioTitle'),
  audioSub: document.getElementById('audioSub'),
  controls: document.getElementById('controls'),
  btnPrev: document.getElementById('btnPrev'),
  btnPlay: document.getElementById('btnPlay'),
  btnNext: document.getElementById('btnNext'),
  btnBack: document.getElementById('btnBack'),
  btnFwd: document.getElementById('btnFwd'),
  timeNow: document.getElementById('timeNow'),
  timeTotal: document.getElementById('timeTotal'),
  seek: document.getElementById('seek'),
  btnSingle: document.getElementById('btnSingle'),
  btnMixed: document.getElementById('btnMixed'),
  btnMute: document.getElementById('btnMute'),
  volume: document.getElementById('volume'),
  btnQueue: document.getElementById('btnQueue'),
  btnFullscreen: document.getElementById('btnFullscreen'),
  queueTitle: document.getElementById('queueTitle'),
  queueCount: document.getElementById('queueCount'),
  queueList: document.getElementById('queueList'),
  nowName: document.getElementById('nowName'),
};

const state = {
  all: [],
  items: [],
  index: -1,
  anchorFormat: 'video',
  mode: localStorage.getItem(LS_MODE) === 'mixed' ? 'mixed' : 'single',
  clean: localStorage.getItem(LS_CLEAN) === '1',
  fullscreen: false,
  dragging: false,
  lang: 'es',
};

let idleTimer = null;

function t(key, params) {
  const dict = window.I18N[state.lang] || window.I18N.es;
  let s = dict[key] || window.I18N.es[key] || key;
  if (params) {
    for (const k of Object.keys(params)) s = s.split(`{${k}}`).join(params[k]);
  }
  return s;
}

function applyTexts() {
  document.title = t('playerTitle');
  els.btnPrev.title = t('playerPrev');
  els.btnPrev.setAttribute('aria-label', t('playerPrev'));
  els.btnNext.title = t('playerNext');
  els.btnNext.setAttribute('aria-label', t('playerNext'));
  els.btnBack.title = t('playerBack10');
  els.btnBack.setAttribute('aria-label', t('playerBack10'));
  els.btnFwd.title = t('playerFwd10');
  els.btnFwd.setAttribute('aria-label', t('playerFwd10'));
  els.btnSingle.textContent = t('playerModeSingle');
  els.btnSingle.title = t('playerModeSingleHint');
  els.btnMixed.textContent = t('playerModeMixed');
  els.btnMixed.title = t('playerModeMixedHint');
  els.queueTitle.textContent = t('playerQueue');
  els.btnFullscreen.title = state.fullscreen ? t('playerExitFullscreen') : t('playerFullscreen');
  els.btnFullscreen.setAttribute('aria-label', els.btnFullscreen.title);
  updatePlayIcon();
  updateMuteIcon();
  updateQueueButton();
  updateFullscreenIcon();
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function fmtDuration(sec) {
  if (sec == null || isNaN(sec) || !isFinite(sec)) return '0:00';
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function fileUrl(p) {
  const parts = String(p).replace(/\\/g, '/').split('/');
  return 'file:///' + parts.map((seg, i) => (i === 0 ? seg : encodeURIComponent(seg))).join('/');
}

function currentItem() {
  return state.items[state.index] || null;
}

function buildQueue(anchorId, anchorFormat) {
  const filtered = state.mode === 'mixed'
    ? state.all.slice()
    : state.all.filter((i) => i.format === anchorFormat);
  state.items = filtered.length ? filtered : state.all.slice();
  const idx = state.items.findIndex((i) => i.id === anchorId);
  state.index = idx >= 0 ? idx : 0;
}

function play() {
  const item = currentItem();
  if (!item) {
    els.empty.style.display = '';
    return;
  }
  els.empty.style.display = 'none';
  const isAudio = item.format === 'audio';

  els.video.src = item.url || fileUrl(item.path);
  els.video.classList.toggle('hidden', isAudio);
  els.audioStage.classList.toggle('hidden', !isAudio);
  els.audioTitle.textContent = item.name;
  els.audioSub.textContent = `${isAudio ? 'MP3' : t('playerVideo')} · ${fmtDuration(item.duration)}`;

  els.video.play().catch(() => {});
  els.nowName.textContent = item.name;
  updatePlayIcon();
  updateTime();
  renderQueue();
  poke();
}

function syncDuration() {
  const d = els.video.duration;
  if (!Number.isFinite(d)) return;
  const item = currentItem();
  if (!item) return;
  item.duration = d;
  const li = els.queueList.children[state.index];
  if (li) {
    const q = li.querySelector('.q-time');
    if (q) q.textContent = fmtDuration(d);
  }
  const isAudio = item.format === 'audio';
  els.audioSub.textContent = `${isAudio ? 'MP3' : t('playerVideo')} · ${fmtDuration(d)}`;
}

function renderQueue() {
  els.queueList.innerHTML = '';
  els.queueCount.textContent = String(state.items.length);
  state.items.forEach((item, i) => {
    const li = document.createElement('li');
    li.className = i === state.index ? 'active' : '';
    li.innerHTML = `
      <span class="q-icon">${item.format === 'audio' ? '♪' : '🎬'}</span>
      <span class="q-name">${esc(item.name)}</span>
      <span class="q-time">${fmtDuration(item.duration)}</span>`;
    li.addEventListener('click', () => {
      state.index = i;
      play();
    });
    els.queueList.appendChild(li);
  });
  const active = els.queueList.querySelector('.active');
  if (active) active.scrollIntoView({ block: 'nearest' });
}

function togglePlay() {
  if (!currentItem()) return;
  if (els.video.paused) els.video.play().catch(() => {});
  else els.video.pause();
}

function updatePlayIcon() {
  const paused = els.video.paused;
  els.btnPlay.querySelector('.icon-play').classList.toggle('hidden', !paused);
  els.btnPlay.querySelector('.icon-pause').classList.toggle('hidden', paused);
  const label = paused ? t('playerPlay') : t('playerPause');
  els.btnPlay.title = label;
  els.btnPlay.setAttribute('aria-label', label);
}

function go(delta) {
  if (!state.items.length) return;
  state.index = (state.index + delta + state.items.length) % state.items.length;
  play();
}

function skip(seconds) {
  const d = els.video.duration;
  if (!isFinite(d) || d <= 0) return;
  els.video.currentTime = Math.min(Math.max(0, els.video.currentTime + seconds), d - 0.05);
  updateTime();
}

function setVolume(value) {
  const v = Math.min(1, Math.max(0, value));
  els.video.volume = v;
  els.volume.value = String(Math.round(v * 100));
  if (v > 0) els.video.muted = false;
  localStorage.setItem(LS_VOLUME, String(v));
  updateMuteIcon();
}

function toggleMute() {
  els.video.muted = !els.video.muted;
  updateMuteIcon();
}

function updateMuteIcon() {
  const muted = els.video.muted || els.video.volume === 0;
  els.btnMute.querySelector('.icon-sound').classList.toggle('hidden', muted);
  els.btnMute.querySelector('.icon-muted').classList.toggle('hidden', !muted);
  const label = muted ? t('playerUnmute') : t('playerMute');
  els.btnMute.title = label;
  els.btnMute.setAttribute('aria-label', label);
}

function updateTime() {
  const d = els.video.duration;
  const c = els.video.currentTime || 0;
  els.timeNow.textContent = fmtDuration(c);
  els.timeTotal.textContent = fmtDuration(d);
  if (!state.dragging && isFinite(d) && d > 0) {
    els.seek.value = String(Math.round((c / d) * 1000));
  }
}

function setMode(mode) {
  if (state.mode === mode) return;
  const item = currentItem();
  state.mode = mode;
  localStorage.setItem(LS_MODE, mode);
  buildQueue(item ? item.id : null, item ? item.format : state.anchorFormat);
  updateModeButtons();
  renderQueue();
}

function updateModeButtons() {
  els.btnSingle.classList.toggle('active', state.mode === 'single');
  els.btnMixed.classList.toggle('active', state.mode === 'mixed');
  els.btnSingle.setAttribute('aria-pressed', String(state.mode === 'single'));
  els.btnMixed.setAttribute('aria-pressed', String(state.mode === 'mixed'));
}

function setClean(on) {
  state.clean = on;
  localStorage.setItem(LS_CLEAN, on ? '1' : '0');
  els.player.classList.toggle('clean', on);
  updateQueueButton();
  if (on) poke();
  else document.body.classList.remove('idle');
}

function updateQueueButton() {
  const label = state.clean ? t('playerShowQueue') : t('playerHideQueue');
  els.btnQueue.title = label;
  els.btnQueue.setAttribute('aria-label', label);
  els.btnQueue.classList.toggle('active', state.clean);
}

function poke() {
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  if (!state.clean) return;
  idleTimer = setTimeout(() => {
    if (state.clean && !els.video.paused) document.body.classList.add('idle');
  }, 2500);
}

async function toggleFullscreen() {
  try {
    const on = await api.invoke('player:fullscreen');
    updateFullscreenIcon(!!on);
  } catch {
    // La ventana puede estar cerrándose; no hacemos nada.
  }
}

function updateFullscreenIcon(on = state.fullscreen) {
  state.fullscreen = !!on;
  els.btnFullscreen.querySelector('.icon-enter').classList.toggle('hidden', state.fullscreen);
  els.btnFullscreen.querySelector('.icon-exit').classList.toggle('hidden', !state.fullscreen);
  const label = state.fullscreen ? t('playerExitFullscreen') : t('playerFullscreen');
  els.btnFullscreen.title = label;
  els.btnFullscreen.setAttribute('aria-label', label);
  poke();
}

// ---- Eventos del reproductor ----

els.video.addEventListener('play', () => { updatePlayIcon(); poke(); });
els.video.addEventListener('pause', () => { updatePlayIcon(); document.body.classList.remove('idle'); });
els.video.addEventListener('timeupdate', updateTime);
els.video.addEventListener('loadedmetadata', () => { updateTime(); syncDuration(); });
els.video.addEventListener('durationchange', () => { updateTime(); syncDuration(); });
els.video.addEventListener('volumechange', updateMuteIcon);
els.video.addEventListener('ended', () => {
  if (state.index < state.items.length - 1) {
    state.index += 1;
    play();
  } else {
    updatePlayIcon();
    document.body.classList.remove('idle');
  }
});

els.video.addEventListener('click', togglePlay);
els.video.addEventListener('dblclick', toggleFullscreen);
els.audioStage.addEventListener('click', togglePlay);

els.btnPrev.addEventListener('click', () => go(-1));
els.btnNext.addEventListener('click', () => go(1));
els.btnPlay.addEventListener('click', togglePlay);
els.btnBack.addEventListener('click', () => skip(-10));
els.btnFwd.addEventListener('click', () => skip(10));

els.seek.addEventListener('pointerdown', () => { state.dragging = true; });
window.addEventListener('pointerup', () => { state.dragging = false; });
els.seek.addEventListener('input', () => {
  const d = els.video.duration;
  if (isFinite(d) && d > 0) els.video.currentTime = (Number(els.seek.value) / 1000) * d;
  updateTime();
});

els.btnSingle.addEventListener('click', () => setMode('single'));
els.btnMixed.addEventListener('click', () => setMode('mixed'));

els.btnMute.addEventListener('click', toggleMute);
els.volume.addEventListener('input', () => setVolume(Number(els.volume.value) / 100));

els.btnQueue.addEventListener('click', () => setClean(!state.clean));
els.btnFullscreen.addEventListener('click', toggleFullscreen);
api.on('player:fullscreen-changed', (on) => updateFullscreenIcon(!!on));

document.addEventListener('mousemove', poke);
document.addEventListener('mouseleave', () => {
  if (state.clean && !els.video.paused) document.body.classList.add('idle');
});

document.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  switch (e.key) {
    case ' ':
    case 'k':
    case 'K':
      e.preventDefault();
      togglePlay();
      break;
    case 'ArrowLeft':
      e.preventDefault();
      skip(-10);
      break;
    case 'ArrowRight':
      e.preventDefault();
      skip(10);
      break;
    case 'ArrowUp':
      e.preventDefault();
      setVolume(els.video.volume + 0.05);
      break;
    case 'ArrowDown':
      e.preventDefault();
      setVolume(els.video.volume - 0.05);
      break;
    case 'n':
    case 'N':
    case 'PageDown':
      e.preventDefault();
      go(1);
      break;
    case 'p':
    case 'P':
    case 'PageUp':
      e.preventDefault();
      go(-1);
      break;
    case 'f':
    case 'F':
      toggleFullscreen();
      break;
    case 'h':
    case 'H':
      setClean(!state.clean);
      break;
    case 'm':
    case 'M':
      toggleMute();
      break;
    default:
      break;
  }
});

// ---- Entrada de la ventana principal ----

api.on('player:list', ({ items, startId }) => {
  state.all = items || [];
  const start = state.all.find((i) => i.id === startId) || state.all[0];
  state.anchorFormat = start ? start.format : 'video';
  buildQueue(start ? start.id : null, state.anchorFormat);
  updateModeButtons();
  if (!state.all.length) {
    els.empty.style.display = '';
    return;
  }
  play();
});

// ---- Arranque ----

(async function init() {
  const rawVolume = localStorage.getItem(LS_VOLUME);
  const savedVolume = rawVolume == null ? 1 : Number(rawVolume);
  setVolume(Number.isFinite(savedVolume) ? savedVolume : 1);
  setClean(state.clean);
  updateModeButtons();
  try {
    const settings = await api.invoke('settings:get');
    state.lang = settings && settings.language === 'en' ? 'en' : 'es';
  } catch {
    state.lang = 'es';
  }
  applyTexts();
})();
