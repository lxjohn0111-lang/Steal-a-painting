import * as THREE from 'three';

// Procedural canvas textures (floors, walls, wood, fabric, stone...). No image assets needed.

let _seed = 1;
const rnd = () => { _seed = (_seed * 16807) % 2147483647; return _seed / 2147483647; };
const cache = new Map();
let maxAniso = 4;
export function setMaxAnisotropy(a) { maxAniso = a; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.generateMipmaps = true;
  return t;
}
function noise(g, w, h, amt, n = 4000, size = 2) {
  for (let i = 0; i < n; i++) {
    const v = rnd() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${amt * rnd()})`;
    g.fillRect(rnd() * w, rnd() * h, size * rnd() + 0.5, size * rnd() + 0.5);
  }
}
function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return '#' + c.getHexString();
}

const MAKERS = {
  // large dark slate tiles with soft grout (classic gallery)
  slate(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    const base = o.color || '#4a4c55';
    g.fillStyle = shade(base, 0.6); g.fillRect(0, 0, 512, 512);
    const n = 2, s = 512 / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const f = 0.9 + rnd() * 0.16;
      const gr = g.createLinearGradient(x * s, y * s, x * s + s, y * s + s);
      gr.addColorStop(0, shade(base, f * 1.06)); gr.addColorStop(1, shade(base, f * 0.94));
      g.fillStyle = gr;
      g.fillRect(x * s + 5, y * s + 5, s - 10, s - 10);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(x * s + 5, y * s + 5, s - 10, 3);
    }
    noise(g, 512, 512, 0.06, 6000, 2);
    return tex(c, o.repeat);
  },
  // white/grey marble with veins
  marble(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    const base = o.color || '#ecebe7';
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(120,120,130,${0.05 + rnd() * 0.12})`;
      g.lineWidth = 0.5 + rnd() * 2.5;
      g.beginPath();
      let x = rnd() * 512, y = rnd() * 512;
      g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (rnd() - 0.3) * 120; y += (rnd() - 0.5) * 120; g.lineTo(x, y); }
      g.stroke();
    }
    const n = o.tiles || 2, s = 512 / n;
    g.strokeStyle = 'rgba(80,80,90,0.25)'; g.lineWidth = 2;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke(); }
    noise(g, 512, 512, 0.03, 3000, 2);
    return tex(c, o.repeat);
  },
  // Mediterranean geometric mosaic tiles
  mosaic(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    const A = o.a || '#c96a3a', B = o.b || '#efe2c4', C = o.c || '#2f6f78', D = o.d || '#8a3a2a';
    g.fillStyle = B; g.fillRect(0, 0, 512, 512);
    const s = 128;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * s + s / 2, cy = y * s + s / 2;
      g.save(); g.translate(cx, cy);
      g.fillStyle = (x + y) % 2 ? A : D;
      g.beginPath(); g.moveTo(0, -s / 2); g.lineTo(s / 2, 0); g.lineTo(0, s / 2); g.lineTo(-s / 2, 0); g.closePath(); g.fill();
      g.fillStyle = B;
      g.beginPath(); g.moveTo(0, -s / 3); g.lineTo(s / 3, 0); g.lineTo(0, s / 3); g.lineTo(-s / 3, 0); g.closePath(); g.fill();
      g.fillStyle = C;
      g.beginPath(); g.arc(0, 0, s / 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = B;
      for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(0, -s / 9, s / 30, s / 14, 0, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    g.strokeStyle = 'rgba(60,40,30,0.35)'; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke(); }
    noise(g, 512, 512, 0.06, 5000, 2);
    return tex(c, o.repeat);
  },
  checker(o) {
    const c = canvas(256, 256), g = c.getContext('2d');
    const A = o.a || '#f0eee8', B = o.b || '#2b2b30';
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? B : A; g.fillRect(x * 128, y * 128, 128, 128); }
    g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256); g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128);
    noise(g, 256, 256, 0.05, 2000, 2);
    return tex(c, o.repeat);
  },
  // herringbone parquet
  parquet(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    const base = o.color || '#b07a46';
    g.fillStyle = shade(base, 0.7); g.fillRect(0, 0, 512, 512);
    const L = 128, W = 32;
    for (let y = -2; y < 10; y++) for (let x = -2; x < 10; x++) {
      const f = 0.85 + rnd() * 0.25;
      const px = x * W * 2, py = y * L / 2 + x * W;
      g.fillStyle = shade(base, f);
      g.save(); g.translate(px, py); g.fillRect(1, 1, W - 2, L / 2 * 1 - 2 + W); g.restore();
      g.fillStyle = shade(base, f * 0.92);
      g.save(); g.translate(px + W, py + W); g.fillRect(1, 1, W - 2, L / 2 + W - 2); g.restore();
    }
    for (let i = 0; i < 300; i++) { g.strokeStyle = `rgba(60,30,10,${rnd() * 0.12})`; g.lineWidth = 1; const x = rnd() * 512, y = rnd() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 3, y + 20 + rnd() * 40); g.stroke(); }
    return tex(c, o.repeat);
  },
  planks(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    const base = o.color || '#a86c3c';
    const n = 6, h = 512 / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = shade(base, 0.85 + rnd() * 0.25); g.fillRect(0, i * h, 512, h);
      for (let k = 0; k < 30; k++) { g.strokeStyle = `rgba(70,35,10,${0.08 + rnd() * 0.1})`; g.lineWidth = 1 + rnd(); const y = i * h + rnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + rnd() * 6 - 3, 340, y + rnd() * 6 - 3, 512, y); g.stroke(); }
      g.fillStyle = 'rgba(40,20,5,0.5)'; g.fillRect(0, i * h, 512, 2);
      g.fillRect(((i * 197) % 400) + 50, i * h, 2, h);
    }
    return tex(c, o.repeat);
  },
  carpet(o) {
    const c = canvas(256, 256), g = c.getContext('2d');
    const base = o.color || '#3d5aa8';
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    noise(g, 256, 256, 0.12, 9000, 1.5);
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 256; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); }
    return tex(c, o.repeat);
  },
  concrete(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = o.color || '#9a9a96'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 40; i++) { const r = 20 + rnd() * 80; const gr = g.createRadialGradient(rnd() * 512, rnd() * 512, 0, rnd() * 512, rnd() * 512, r); }
    noise(g, 512, 512, 0.1, 12000, 2);
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`; g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 10 + rnd() * 60, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512);
    return tex(c, o.repeat);
  },
  asphalt(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#4a4a4e'; g.fillRect(0, 0, 512, 512);
    noise(g, 512, 512, 0.18, 30000, 2);
    return tex(c, o.repeat);
  },
  // colourful stained-glass-like terrazzo (loading area/garden)
  terrazzo(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = o.color || '#e8e2d6'; g.fillRect(0, 0, 512, 512);
    const cols = o.cols || ['#d9534f', '#5bc0de', '#f0ad4e', '#5cb85c', '#8a6ad6', '#2f2f35'];
    for (let i = 0; i < 900; i++) {
      g.fillStyle = cols[Math.floor(rnd() * cols.length)];
      g.globalAlpha = 0.6 + rnd() * 0.4;
      g.beginPath();
      const x = rnd() * 512, y = rnd() * 512, r = 1.5 + rnd() * 5;
      g.moveTo(x + r, y);
      for (let k = 1; k < 6; k++) { const a = k / 6 * Math.PI * 2; const rr = r * (0.6 + rnd() * 0.6); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.fill();
    }
    g.globalAlpha = 1;
    return tex(c, o.repeat);
  },
  // painted wall with soft damask motif
  damask(o) {
    const c = canvas(256, 256), g = c.getContext('2d');
    const base = o.color || '#8e1f26';
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    g.fillStyle = shade(base, 1.1);
    g.globalAlpha = 0.5;
    const motif = (x, y, s) => {
      g.save(); g.translate(x, y); g.scale(s, s);
      g.beginPath();
      g.moveTo(0, -40); g.bezierCurveTo(22, -28, 24, -6, 0, 6); g.bezierCurveTo(-24, -6, -22, -28, 0, -40);
      g.moveTo(0, 8); g.bezierCurveTo(30, 10, 34, 40, 0, 44); g.bezierCurveTo(-34, 40, -30, 10, 0, 8);
      g.fill();
      g.beginPath(); g.arc(0, -16, 5, 0, Math.PI * 2); g.fillStyle = shade(base, 0.88); g.fill(); g.fillStyle = shade(base, 1.1);
      g.restore();
    };
    motif(64, 64, 0.9); motif(192, 192, 0.9); motif(192, 64, 0.5); motif(64, 192, 0.5);
    g.globalAlpha = 1;
    noise(g, 256, 256, 0.04, 2500, 2);
    return tex(c, o.repeat);
  },
  paint(o) {
    const c = canvas(128, 128), g = c.getContext('2d');
    g.fillStyle = o.color || '#c9c9c9'; g.fillRect(0, 0, 128, 128);
    noise(g, 128, 128, 0.03, 1200, 2);
    return tex(c, o.repeat);
  },
  brick(o) {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#d8cfc2'; g.fillRect(0, 0, 512, 512);
    const bh = 32, bw = 96;
    for (let y = 0; y < 512 / bh; y++) for (let x = -1; x < 512 / bw + 1; x++) {
      const ox = (y % 2) * bw / 2;
      g.fillStyle = shade(o.color || '#a84a3a', 0.8 + rnd() * 0.3);
      g.fillRect(x * bw + ox + 3, y * bh + 3, bw - 6, bh - 6);
    }
    noise(g, 512, 512, 0.08, 6000, 2);
    return tex(c, o.repeat);
  },
  tilesWall(o) {
    const c = canvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#b9c2c8'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = shade(o.color || '#e7eef2', 0.95 + rnd() * 0.08); g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29); }
    return tex(c, o.repeat);
  },
  wood(o) {
    const c = canvas(256, 256), g = c.getContext('2d');
    const base = o.color || '#8a5a32';
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 60; k++) { g.strokeStyle = `rgba(50,25,8,${0.05 + rnd() * 0.12})`; g.lineWidth = 0.5 + rnd() * 2; const y = rnd() * 256; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + rnd() * 10 - 5, 170, y + rnd() * 10 - 5, 256, y); g.stroke(); }
    return tex(c, o.repeat);
  },
  velvet(o) {
    const c = canvas(128, 128), g = c.getContext('2d');
    g.fillStyle = o.color || '#2f6b45'; g.fillRect(0, 0, 128, 128);
    noise(g, 128, 128, 0.08, 4000, 1.5);
    return tex(c, o.repeat);
  },
  stone(o) {
    const c = canvas(256, 256), g = c.getContext('2d');
    g.fillStyle = o.color || '#d9d3c7'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? 90 : 255},${rnd() < 0.5 ? 85 : 250},80,${rnd() * 0.08})`; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 2 + rnd() * 18, 0, Math.PI * 2); g.fill(); }
    noise(g, 256, 256, 0.08, 6000, 1.5);
    return tex(c, o.repeat);
  },
  stripesFloor(o) {
    const c = canvas(256, 256), g = c.getContext('2d');
    g.fillStyle = o.a || '#d64aa0'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = o.b || '#c23c8e';
    for (let i = 0; i < 4; i++) g.fillRect(0, i * 64, 256, 32);
    noise(g, 256, 256, 0.04, 2000, 2);
    return tex(c, o.repeat);
  },
};

export function makeTexture(kind, opts = {}) {
  const key = kind + JSON.stringify(opts);
  if (cache.has(key)) return cache.get(key);
  _seed = 1000 + key.length * 31 + key.charCodeAt(0);
  const t = MAKERS[kind](opts);
  cache.set(key, t);
  return t;
}

const matCache = new Map();
export function texMat(kind, opts = {}, matOpts = {}) {
  const key = kind + JSON.stringify(opts) + JSON.stringify(matOpts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ map: makeTexture(kind, opts), roughness: 0.8, ...matOpts });
  matCache.set(key, m);
  return m;
}
export function colorMat(color, rough = 0.7, metal = 0, extra = {}) {
  const key = 'c' + color + rough + metal + JSON.stringify(extra);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  matCache.set(key, m);
  return m;
}
