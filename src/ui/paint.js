// Finger-painting forgery minigame: reference photo, palette from the photo, brushes, undo/redo, live likeness.
import { sfx } from '../audio.js';

const $ = (s, r = document) => r.querySelector(s);
let current = null;

function rgb2lab(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  r = r > 0.04045 ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
  g = g > 0.04045 ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
  b = b > 0.04045 ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const GW = 16, GH = 20;
function gridLab(src, w, h) {
  const gw = w > h ? GH : GW, gh = w > h ? GW : GH;
  const c = document.createElement('canvas'); c.width = gw; c.height = gh;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, gw, gh);
  const d = g.getImageData(0, 0, gw, gh).data;
  const out = [];
  for (let i = 0; i < gw * gh; i++) out.push(rgb2lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]));
  return out;
}
function similarity(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const dl = a[i][0] - b[i][0], da = a[i][1] - b[i][1], db = a[i][2] - b[i][2];
    const dE = Math.sqrt(dl * dl * 0.7 + da * da + db * db);
    s += Math.max(0, 1 - dE / 55);
  }
  return s / a.length;
}

function kmeansPalette(img, k = 9) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 80;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, 64, 80);
  const d = g.getImageData(0, 0, 64, 80).data;
  const px = [];
  for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  // init: spread over luminance
  px.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
  let cent = Array.from({ length: k }, (_, i) => px[Math.floor((i + 0.5) / k * px.length)].slice());
  for (let it = 0; it < 8; it++) {
    const sum = cent.map(() => [0, 0, 0, 0]);
    for (const p of px) {
      let bi = 0, bd = 1e9;
      for (let j = 0; j < k; j++) { const q = cent[j]; const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (dd < bd) { bd = dd; bi = j; } }
      const s = sum[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    cent = cent.map((q, j) => sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : q);
  }
  const hex = (q) => '#' + q.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const out = [];
  for (const q of cent) { if (!out.some(o => (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2 + (o[2] - q[2]) ** 2 < 300)) out.push(q); }
  const extra = [[250, 248, 242], [22, 20, 24], [214, 48, 49], [246, 200, 40], [46, 104, 200]];
  for (const q of extra) if (!out.some(o => (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2 + (o[2] - q[2]) ** 2 < 2500)) out.push(q);
  return out.slice(0, 14).map(hex);
}

const BRUSHES = [{ id: 'thin', name: 'THIN', size: 5 }, { id: 'normal', name: 'NORMAL', size: 13 }, { id: 'thick', name: 'THICK', size: 30 }, { id: 'eraser', name: 'ERASER', size: 22 }];
const BASE = '#f7f2e6';

export function closePaint() { if (current) current.close(null); }

export function openPaint({ photos, steady = 0, tracing = false, onDone }) {
  const root = $('#paint');
  let photoI = 0;
  let ref = photos[0];
  let W = ref.canvas.width, H = ref.canvas.height;
  root.innerHTML = `
    <div class="p-wrap">
      <div class="p-title">PAINT A FAKE</div>
      <div class="p-cols">
        <div class="p-left">
          <div class="p-lbl">REFERENCE PHOTO</div>
          <div class="p-photo"><img class="p-ref"><div class="p-ptitle"></div></div>
          <button class="p-btn p-change">CHANGE <small></small></button>
        </div>
        <div class="p-center">
          <div class="p-easel"><canvas class="p-canvas"></canvas><img class="p-trace"></div>
        </div>
        <div class="p-right">
          <div class="p-lbl">COLORS</div>
          <div class="p-pal"></div>
          <div class="p-lbl">BRUSH</div>
          <div class="p-brushes"></div>
          <div class="p-row"><button class="p-btn p-undo">↶ UNDO</button><button class="p-btn p-redo">REDO ↷</button></div>
          <button class="p-btn p-clear">CLEAR ALL</button>
        </div>
      </div>
      <div class="p-bottom">
        <div class="p-like"><span class="p-lbl">LIKENESS</span><div class="p-bar"><div class="p-fill"></div></div><b class="p-pct">0%</b></div>
        <div class="p-actions"><button class="p-btn p-cancel">CANCEL</button><button class="p-btn p-finish">FINISH</button></div>
      </div>
    </div>`;
  root.classList.add('on');
  const cv = $('.p-canvas', root);
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = BASE; g.fillRect(0, 0, W, H);
  // canvas grain
  for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.035)`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  const trace = $('.p-trace', root);
  trace.style.display = tracing ? 'block' : 'none';
  let refLab, baseSim;
  let palette = [], color = '#222', brush = BRUSHES[1];
  const undo = [], redo = [];
  let likeness = 0;

  const setRef = () => {
    ref = photos[photoI];
    if (ref.canvas.width !== W || ref.canvas.height !== H) {
      W = ref.canvas.width; H = ref.canvas.height; cv.width = W; cv.height = H;
      g.fillStyle = BASE; g.fillRect(0, 0, W, H); undo.length = 0; redo.length = 0;
    }
    $('.p-ref', root).src = ref.canvas.toDataURL('image/jpeg', 0.85);
    trace.src = $('.p-ref', root).src;
    $('.p-ptitle', root).textContent = ref.title;
    $('.p-change small', root).textContent = photos.length > 1 ? `${photoI + 1}/${photos.length}` : '';
    $('.p-change', root).disabled = photos.length < 2;
    refLab = gridLab(ref.canvas, ref.canvas.width, ref.canvas.height);
    const blank = document.createElement('canvas'); blank.width = W; blank.height = H;
    const bg = blank.getContext('2d'); bg.fillStyle = BASE; bg.fillRect(0, 0, W, H);
    baseSim = similarity(refLab, gridLab(blank, W, H));
    palette = kmeansPalette(ref.canvas);
    const pal = $('.p-pal', root);
    pal.innerHTML = palette.map(c => `<button class="p-sw" style="background:${c}" data-c="${c}"></button>`).join('');
    pal.querySelectorAll('.p-sw').forEach(b => b.onclick = () => { color = b.dataset.c; if (brush.id === 'eraser') selBrush(BRUSHES[1]); updateSel(); sfx.click(); });
    color = palette[Math.min(2, palette.length - 1)];
    updateSel();
    computeLikeness();
  };
  const updateSel = () => {
    root.querySelectorAll('.p-sw').forEach(b => b.classList.toggle('sel', b.dataset.c === color && brush.id !== 'eraser'));
    root.querySelectorAll('.p-br').forEach(b => b.classList.toggle('sel', b.dataset.id === brush.id));
  };
  const selBrush = (b) => { brush = b; updateSel(); };
  $('.p-brushes', root).innerHTML = BRUSHES.map(b => `<button class="p-br" data-id="${b.id}"><span style="width:${Math.min(26, 4 + b.size * 0.7)}px;height:${Math.min(26, 4 + b.size * 0.7)}px"></span>${b.name}</button>`).join('');
  root.querySelectorAll('.p-br').forEach(b => b.onclick = () => { selBrush(BRUSHES.find(x => x.id === b.dataset.id)); sfx.click(); });

  const computeLikeness = () => {
    const sim = similarity(refLab, gridLab(cv, W, H));
    let l = Math.max(0, (sim - baseSim) / (1 - baseSim));
    l = Math.pow(l, 0.85);
    if (l > 0.15) l += steady * 0.03;
    likeness = Math.max(0, Math.min(0.99, l));
    const pct = Math.round(likeness * 100);
    $('.p-pct', root).textContent = pct + '%';
    const f = $('.p-fill', root);
    f.style.width = pct + '%';
    f.style.background = pct >= 70 ? '#5fd35a' : pct >= 40 ? '#ffd23a' : '#ff7a4a';
  };
  let likeT = 0;
  const scheduleLike = () => { clearTimeout(likeT); likeT = setTimeout(computeLikeness, 120); };

  // painting with fingers
  let drawing = false, last = null;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  const stamp = (x0, y0, x1, y1) => {
    const sz = brush.size;
    const col = brush.id === 'eraser' ? BASE : color;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.globalAlpha = 0.92;
    g.strokeStyle = col; g.lineWidth = sz;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    if (brush.id !== 'eraser') {
      // finger ridges: lighter + darker streaks give an impasto feel
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l, ny = dx / l;
      for (let k = -1; k <= 1; k += 2) {
        g.globalAlpha = 0.06;
        g.strokeStyle = k < 0 ? '#ffffff' : '#000000';
        g.lineWidth = Math.max(1, sz * 0.12);
        const o = sz * 0.28 * k;
        g.beginPath(); g.moveTo(x0 + nx * o, y0 + ny * o); g.lineTo(x1 + nx * o, y1 + ny * o); g.stroke();
      }
    }
    g.globalAlpha = 1;
  };
  const down = (e) => {
    e.preventDefault();
    cv.setPointerCapture?.(e.pointerId);
    undo.push(g.getImageData(0, 0, W, H)); if (undo.length > 30) undo.shift();
    redo.length = 0;
    drawing = true; last = pos(e);
    stamp(last[0], last[1], last[0] + 0.01, last[1]);
    sfx.paintDab();
  };
  const move = (e) => {
    if (!drawing) return;
    const p = pos(e);
    stamp(last[0], last[1], p[0], p[1]);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 25 && Math.random() < 0.3) sfx.paintDab();
    last = p;
  };
  const up = () => { if (drawing) { drawing = false; scheduleLike(); } };
  cv.addEventListener('pointerdown', down);
  cv.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });

  $('.p-undo', root).onclick = () => { if (!undo.length) return; redo.push(g.getImageData(0, 0, W, H)); g.putImageData(undo.pop(), 0, 0); scheduleLike(); sfx.click(); };
  $('.p-redo', root).onclick = () => { if (!redo.length) return; undo.push(g.getImageData(0, 0, W, H)); g.putImageData(redo.pop(), 0, 0); scheduleLike(); sfx.click(); };
  $('.p-clear', root).onclick = () => { undo.push(g.getImageData(0, 0, W, H)); g.fillStyle = BASE; g.fillRect(0, 0, W, H); scheduleLike(); sfx.click(); };
  $('.p-change', root).onclick = () => { photoI = (photoI + 1) % photos.length; setRef(); sfx.click(); };
  const keys = (e) => {
    if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); (e.shiftKey ? $('.p-redo', root) : $('.p-undo', root)).click(); }
    if (e.code === 'Digit1') selBrush(BRUSHES[0]); if (e.code === 'Digit2') selBrush(BRUSHES[1]); if (e.code === 'Digit3') selBrush(BRUSHES[2]); if (e.code === 'Digit4') selBrush(BRUSHES[3]);
    if (e.code === 'Escape') close(null);
  };
  window.addEventListener('keydown', keys);

  const close = (res) => {
    window.removeEventListener('pointerup', up);
    window.removeEventListener('keydown', keys);
    root.classList.remove('on');
    root.innerHTML = '';
    current = null;
    onDone(res);
  };
  current = { close };
  $('.p-cancel', root).onclick = () => { sfx.click(); close(null); };
  $('.p-finish', root).onclick = () => {
    computeLikeness();
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    out.getContext('2d').drawImage(cv, 0, 0);
    sfx.pickup();
    close({ canvas: out, likeness, paintingId: ref.id });
  };
  setRef();
}
