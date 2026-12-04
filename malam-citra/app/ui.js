// Slots, overlays, video player and keyboard control for the Malam Citra backdrop.
import { sortVideos } from './videos.js';
import { drumroll, ting } from './sfx.js';

// Teks yang mungkin perlu ditukar: ubah di sini sahaja.
export const CONFIG = {
  ribbon: 'Hari Keluarga Selamat Legend 2026',
  badgeDay: 'SABTU',
  badgeTime: '7.30 malam',
  place: 'Pentas Utama',
  place2: 'Dewan Kg Sayang Resort, Sedili',
  time: '7.30 – 11.00 malam',
  date: 'Sabtu, 6 Disember 2026',
  drawUrl: 'https://qrbertuah.ajamlab.my',
  // Live leaderboard of the best-video vote (needs internet). The admin key is never kept here:
  // log in once on the live page (⚙ → Masuk admin) and this browser remembers it.
  voteUrl: 'https://qrbertuah.ajamlab.my/undian/live',
  cats: {
    kumpulan: { name: 'Kategori Kumpulan', items: ['Video Keluarga Terbaik', 'Pakaian Keluarga Bertema Terbaik'] },
    individu: { name: 'Kategori Individu', items: ['Terpaling Mengikut Tema', 'Terpaling Sporting', 'Terpaling Lawak', 'Terpaling Havoc'] },
  },
};

const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z" fill="#d71f30"/></svg>';
const BURST = '<svg class="burst" viewBox="-50 -50 100 100" aria-hidden="true"><polygon points="' + Array.from({ length: 24 }, (_, i) => { const r = i % 2 ? 32 : 48, a = i / 24 * 6.283; return (r * Math.cos(a)).toFixed(1) + ',' + (r * Math.sin(a)).toFixed(1); }).join(' ') + '" fill="#f6a623" stroke="#fff6e6" stroke-width="4"/><path d="M0-18l5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z" fill="#d71f30"/></svg>';
const PLAY = '<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="25" fill="#fff6e6" stroke="#d71f30" stroke-width="3"/><path d="M22 17v20l16-10z" fill="#d71f30"/></svg>';
const VOTE_ICON = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="4" y="13" width="4" height="7" fill="currentColor"/><rect x="10" y="8" width="4" height="12" fill="currentColor"/><rect x="16" y="4" width="4" height="16" fill="currentColor"/></svg>';
const THUMB = [['#4fa8c2', '#a9dfe2'], ['#f6a623', '#ffd36b'], ['#d71f30', '#f4a08a'], ['#2a6fa3', '#4fa8c2']];

function fillText() {
  const map = { cRibbon: 'ribbon', cBadgeDay: 'badgeDay', cBadgeTime: 'badgeTime', cPlace: 'place', cPlace2: 'place2', cTime: 'time', cDate: 'date' };
  for (const [id, k] of Object.entries(map)) $(id).textContent = CONFIG[k];
  $('slotDraw').href = CONFIG.drawUrl;
}

function drawSvgDecor() {
  const pts = [];
  for (let i = 0; i < 32; i++) { const r = i % 2 ? 78 : 96, a = i / 32 * Math.PI * 2; pts.push((r * Math.cos(a)).toFixed(1) + ',' + (r * Math.sin(a)).toFixed(1)); }
  $('star').setAttribute('points', pts.join(' '));
  const rays = $('rays');
  for (let i = 0; i < 18; i++) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M-14-150L0-215L14-150z'); p.setAttribute('fill', i % 2 ? '#f6a623' : '#ffc94d'); p.setAttribute('transform', 'rotate(' + i * 20 + ')'); rays.appendChild(p); }
  const bulbs = $('bulbs'), BC = ['#ffd36b', '#d71f30', '#4fa8c2', '#fff6e6', '#f08a24'];
  for (let i = 0; i < 24; i++) { const x = i * 70 + 10, y = 40 + Math.abs(Math.sin((x + 20) / 440 * Math.PI)) * 55; const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y + 8); c.setAttribute('r', 8); c.setAttribute('fill', BC[i % 5]); c.setAttribute('class', 'bulb'); c.style.animationDelay = (-(i % 5) * 0.32) + 's'; bulbs.appendChild(c); }
}

/* 2D confetti burst drawn above the overlay */
function makeBurst(canvas, reduced) {
  const g = canvas.getContext('2d'), parts = [], CC = ['#d71f30', '#f6a623', '#4fa8c2', '#ffd36b', '#fff6e6'];
  let W = 0, H = 0, running = false;
  const size = () => { const r = devicePixelRatio || 1; W = innerWidth; H = innerHeight; canvas.width = W * r; canvas.height = H * r; g.setTransform(r, 0, 0, r, 0, 0); };
  addEventListener('resize', size); size();
  const spark = (x, y, r, a, c) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r * 2.4); g.quadraticCurveTo(x, y, x + r * 2.4, y); g.quadraticCurveTo(x, y, x, y + r * 2.4); g.quadraticCurveTo(x, y, x - r * 2.4, y); g.quadraticCurveTo(x, y, x, y - r * 2.4); g.fill(); };
  function frame() {
    g.clearRect(0, 0, W, H);
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.18; p.vx *= 0.985; p.l -= 0.009; if (p.l <= 0) { parts.splice(i, 1); continue; } spark(p.x, p.y, p.r, p.l, p.c); }
    g.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(frame); else running = false;
  }
  return () => {
    if (reduced) return;
    for (let i = 0; i < 180; i++) { const a = Math.random() * 6.283, v = 3 + Math.random() * 10; parts.push({ x: W / 2, y: H * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, l: 1, c: CC[i % 5], r: 2 + Math.random() * 3.5 }); }
    if (!running) { running = true; requestAnimationFrame(frame); }
  };
}

export function initUI({ onOverlay = () => {}, reducedMotion = false } = {}) {
  fillText();
  drawSvgDecor();
  const layer = $('layer'), view = $('view'), fx = $('fx');
  fx.style.position = 'fixed'; fx.style.zIndex = 22;
  const burst = makeBurst(fx, reducedMotion);
  let stack = [], videos = [], serverDown = false;
  loadVideos();

  async function loadVideos() {
    try {
      const res = await fetch('/api/videos', { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      videos = sortVideos(await res.json()); serverDown = false;
    } catch (e) { videos = []; serverDown = true; }
  }

  function render(s) {
    if (s.v === 'list') {
      const c = CONFIG.cats[s.k];
      view.innerHTML = '<div class="panel"><p class="kick">' + esc(c.name) + '</p><div class="list">' + c.items.map((it, i) => '<button class="cat" type="button" data-i="' + i + '">' + STAR + '<span>' + esc(it) + '</span></button>').join('') + '</div></div>';
      view.querySelector('.cat')?.focus();
    } else if (s.v === 'reveal') {
      const c = CONFIG.cats[s.k];
      // Title shows at once, with the ting and burst on the same frame (no waiting).
      view.innerHTML = '<div class="panel reveal">' + BURST + '<p class="kick" style="margin:0">' + esc(c.name) + '</p><h2 class="big">' + esc(c.items[s.i]) + '</h2></div>';
      drumroll(350); ting(); burst();
    } else if (s.v === 'video') {
      view.innerHTML = '<div class="panel"><p class="kick">Tayangan Video Keluarga</p><div id="vbox"></div>' +
        '<div class="votego"><button class="chip" type="button" id="goVote">' + VOTE_ICON + '<span>Live Undian Video Terbaik</span><span aria-hidden="true">→</span></button></div></div>';
      // Same window (kiosk has no tabs): the live page shows a "Backdrop" button that brings us back here.
      $('goVote').addEventListener('click', () => { location.href = CONFIG.voteUrl + '?back=' + encodeURIComponent(location.origin + '/#video'); });
      const draw = () => {
        const box = $('vbox'); if (!box || stack[stack.length - 1] !== s) return;
        if (serverDown) {
          box.innerHTML = '<div class="pick"><p style="margin:0;max-width:34em">Server tak jalan. Tutup Chrome dan buka semula <b>Mula Backdrop.bat</b>.</p><button class="chip" type="button" id="reload">Cuba lagi</button></div>';
          $('reload').addEventListener('click', () => loadVideos().then(draw));
          return;
        }
        if (!videos.length) {
          box.innerHTML = '<div class="pick"><p style="margin:0;max-width:34em">Belum ada video. Letak fail dalam folder <b>malam-citra\\videos</b>, lepas tu tekan Muat semula.</p><button class="chip" type="button" id="reload">Muat semula</button></div>';
          $('reload').addEventListener('click', () => loadVideos().then(draw));
          return;
        }
        box.innerHTML = '<div class="vids">' + videos.map((v, i) => { const h = THUMB[i % 4]; return '<button class="vid" type="button" data-i="' + i + '"><div class="thumb" style="background:linear-gradient(135deg,' + h[0] + ',' + h[1] + ')">' + PLAY + '</div><div class="cap">' + esc(v.title) + '<small>' + (i + 1) + ' / ' + videos.length + '</small></div></button>'; }).join('') + '</div>';
      };
      // Draw the list we already have straight away, then refresh it quietly in case files changed.
      draw();
      const before = JSON.stringify(videos);
      loadVideos().then(() => { if (JSON.stringify(videos) !== before) draw(); });
    } else if (s.v === 'play') {
      const v = videos[s.i];
      view.innerHTML = '<div class="player"><p class="kick" style="margin:0">' + esc(v.title) + '</p><video id="vp" controls autoplay playsinline></video></div>';
      const vp = $('vp');
      vp.src = v.url;
      const bad = () => { if (!vp.isConnected) return; vp.pause(); vp.outerHTML = '<div class="pick"><p style="margin:0">Video ini tak boleh dimainkan dalam pelayar. Tukar ke MP4.</p></div>'; };
      vp.addEventListener('error', bad);
      // iPhone HEVC .mov: Chrome may play only the sound with a black picture and never fire "error".
      vp.addEventListener('loadedmetadata', () => { if (vp.videoWidth === 0) bad(); });
      vp.addEventListener('ended', () => { if (stack[stack.length - 1] === s) pop(); });
      vp.play().then(() => vp.requestFullscreen?.().catch(() => {})).catch(() => {});
    }
  }
  function stopVideo() { const vp = $('vp'); if (vp) { vp.pause(); vp.removeAttribute('src'); vp.load(); } }
  function show() {
    const open = stack.length > 0;
    layer.classList.toggle('show', open);
    document.querySelector('.stage').inert = open;
    onOverlay(open);
    if (open) render(stack[stack.length - 1]); else view.innerHTML = '';
  }
  function push(s) { stopVideo(); stack.push(s); show(); }
  function pop() { stopVideo(); if (document.fullscreenElement && document.fullscreenElement.tagName === 'VIDEO') document.exitFullscreen().catch(() => {}); stack.pop(); show(); }
  function home() { stopVideo(); stack = []; show(); }
  function openSlot(n) {
    if (n === 1) push({ v: 'video' });
    else if (n === 2) push({ v: 'list', k: 'kumpulan' });
    else if (n === 3) push({ v: 'list', k: 'individu' });
    else if (n === 4) window.open(CONFIG.drawUrl, '_blank', 'noopener');
  }
  function toggleFs() {
    try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p?.catch?.(() => {}); } catch (e) { /* not allowed */ }
  }

  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => openSlot({ video: 1, kumpulan: 2, individu: 3 }[b.dataset.go])));
  view.addEventListener('click', e => {
    const top = stack[stack.length - 1]; if (!top) return;
    const cat = e.target.closest('.cat'); if (cat && top.v === 'list') { push({ v: 'reveal', k: top.k, i: +cat.dataset.i }); return; }
    const vid = e.target.closest('.vid'); if (vid && top.v === 'video') push({ v: 'play', i: +vid.dataset.i });
  });
  // Coming back from the live vote page (…/#video): reopen the video list.
  if (location.hash === '#video') { history.replaceState(null, '', location.pathname); openSlot(1); }
  $('back').addEventListener('click', pop);
  $('home').addEventListener('click', home);
  $('fs').addEventListener('click', toggleFs);
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea')) return;
    if (e.key === 'Escape' && stack.length) { e.preventDefault(); pop(); }
    else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey) toggleFs();
    else if (!stack.length && /^[1-4]$/.test(e.key)) openSlot(+e.key);
  });
}
