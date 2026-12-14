// Procedural parody "masterpieces". Every painting is drawn with bold, simple shapes
// (so it can actually be forged by finger painting) and finished with an oil-paint look.

let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const TAU = Math.PI * 2;

// ---------- drawing helpers ----------
function grad(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
  return gr;
}
function fill(g, c) { g.fillStyle = c; }
function ell(g, x, y, rx, ry, c, rot = 0) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); }
function rect(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function poly(g, pts, c) { g.fillStyle = c; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
function blob(g, x, y, r, c, wob = 0.15, n = 9) {
  g.fillStyle = c; g.beginPath();
  const pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU; const rr = r * (1 - wob / 2 + rnd() * wob); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
  g.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  g.fill();
}
function stroke(g, c, w) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; }
function eye(g, x, y, r, iris = '#5a3418', look = [0, 0]) {
  ell(g, x, y, r, r * 1.05, '#fbf8f2');
  ell(g, x + look[0] * r * 0.35, y + look[1] * r * 0.35, r * 0.58, r * 0.6, iris);
  ell(g, x + look[0] * r * 0.4, y + look[1] * r * 0.4, r * 0.3, r * 0.3, '#16100c');
  ell(g, x + look[0] * r * 0.35 - r * 0.2, y + look[1] * r * 0.35 - r * 0.25, r * 0.13, r * 0.13, '#ffffff');
}
// chunky bean person like our game characters
function person(g, x, y, s, o = {}) {
  const skin = o.skin || '#f0c49c';
  // body
  ell(g, x, y + 0.95 * s, 0.72 * s, 0.62 * s, o.shirt || '#3a5a9a');
  if (o.collar) poly(g, [x - 0.22 * s, y + 0.38 * s, x, y + 0.58 * s, x + 0.22 * s, y + 0.38 * s], o.collar);
  // head
  ell(g, x, y, 0.5 * s, 0.53 * s, skin);
  if (o.hair) {
    g.save(); g.beginPath(); g.ellipse(x, y - 0.03 * s, 0.53 * s, 0.56 * s, 0, 0, TAU); g.clip();
    rect(g, x - s, y - s, 2 * s, (o.hairLine ?? 0.72) * s, o.hair);
    g.restore();
  }
  if (o.scarf) { g.fillStyle = o.scarf; g.beginPath(); g.ellipse(x, y - 0.12 * s, 0.6 * s, 0.55 * s, 0, Math.PI, TAU); g.fill(); ell(g, x + 0.45 * s, y - 0.5 * s, 0.25 * s, 0.4 * s, o.scarf2 || o.scarf, 0.5); }
  const er = 0.13 * s * (o.eyeScale || 1);
  eye(g, x - 0.18 * s, y - 0.02 * s, er, o.iris, o.look || [0, 0]);
  eye(g, x + 0.18 * s, y - 0.02 * s, er, o.iris, o.look || [0, 0]);
  ell(g, x, y + 0.12 * s, 0.05 * s, 0.045 * s, shadeHex(skin, 0.88));
  stroke(g, o.mouth || '#6a2a22', 0.035 * s);
  g.beginPath();
  if (o.smile === 'o') { ell(g, x, y + 0.27 * s, 0.07 * s, 0.1 * s, '#5a1a1a'); }
  else if (o.smile === 'flat') { g.moveTo(x - 0.1 * s, y + 0.27 * s); g.lineTo(x + 0.1 * s, y + 0.27 * s); g.stroke(); }
  else { g.moveTo(x - 0.12 * s, y + 0.24 * s); g.quadraticCurveTo(x, y + (o.smile === 'sad' ? 0.18 : 0.33) * s, x + 0.12 * s, y + 0.24 * s); g.stroke(); }
  if (o.blush) { g.globalAlpha = 0.35; ell(g, x - 0.3 * s, y + 0.15 * s, 0.09 * s, 0.06 * s, '#e86a6a'); ell(g, x + 0.3 * s, y + 0.15 * s, 0.09 * s, 0.06 * s, '#e86a6a'); g.globalAlpha = 1; }
  if (o.mustache) { ell(g, x - 0.08 * s, y + 0.19 * s, 0.11 * s, 0.045 * s, o.mustache, -0.2); ell(g, x + 0.08 * s, y + 0.19 * s, 0.11 * s, 0.045 * s, o.mustache, 0.2); }
}
function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f) | 0, gg = Math.min(255, ((n >> 8) & 255) * f) | 0, b = Math.min(255, (n & 255) * f) | 0;
  return '#' + ((1 << 24) | (r << 16) | (gg << 8) | b).toString(16).slice(1);
}
function hills(g, W, H, y, cols) {
  cols.forEach((c, i) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(0, H);
    const yy = y + i * H * 0.1;
    g.lineTo(0, yy);
    for (let x = 0; x <= W; x += W / 4) g.quadraticCurveTo(x + W / 8, yy - H * (0.06 + rnd() * 0.08), x + W / 4, yy + (rnd() - 0.5) * H * 0.04);
    g.lineTo(W, H); g.fill();
  });
}

// ---------- the catalogue ----------
// tier: gallery (1..3, 4 = vault). rarity: 0 junk .. 5 mythic (hidden until stolen)
export const PAINTINGS = [
  // ===== Gallery 1: Pebbleton Town Museum (classics) =====
  { id: 'pearl', tier: 1, rarity: 3, a: 'p', title: 'Girl with a Pearl Burrito', artist: 'Jan Vermeh', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#1a1714');
    ell(g, W * 0.52, H * 0.95, W * 0.42, H * 0.28, '#c98a2a');
    person(g, W * 0.5, H * 0.5, W * 0.48, { skin: '#f2d0b0', scarf: '#3a5a9a', scarf2: '#e0b040', shirt: '#c98a2a', look: [-0.6, 0], smile: 'o', blush: true });
    ell(g, W * 0.73, H * 0.6, W * 0.05, W * 0.05, '#f4f1e8');
  } },
  { id: 'sunflowers', tier: 1, rarity: 1, a: 'p', title: 'Sunflowers in a Bucket', artist: 'Vincent van Goofy', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#e8c64a'); rect(g, 0, H * 0.7, W, H * 0.3, '#c9952a');
    poly(g, [W * 0.32, H * 0.6, W * 0.68, H * 0.6, W * 0.62, H * 0.92, W * 0.38, H * 0.92], '#7a8fb0');
    const fl = [[0.5, 0.3], [0.3, 0.38], [0.7, 0.36], [0.42, 0.5], [0.6, 0.52], [0.25, 0.55], [0.76, 0.56]];
    stroke(g, '#4f7a2a', W * 0.02);
    fl.forEach(([x, y]) => { g.beginPath(); g.moveTo(W * 0.5, H * 0.62); g.lineTo(W * x, H * y); g.stroke(); });
    fl.forEach(([x, y]) => { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; ell(g, W * x + Math.cos(a) * W * 0.055, H * y + Math.sin(a) * W * 0.055, W * 0.04, W * 0.018, '#f6a71a', a); } ell(g, W * x, H * y, W * 0.045, W * 0.045, '#6a3a12'); });
  } },
  { id: 'starry', tier: 1, rarity: 4, a: 'l', title: 'The Starry Snack Night', artist: 'Vincent van Goofy', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#1f3a7a');
    stroke(g, '#5a82d6', H * 0.035);
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(W * (0.2 + i * 0.17), H * (0.3 + (i % 2) * 0.1), H * 0.12, 0.3, 4.5); g.stroke(); }
    ell(g, W * 0.82, H * 0.18, H * 0.11, H * 0.11, '#f7d64a');
    for (let i = 0; i < 8; i++) ell(g, W * rnd(), H * rnd() * 0.45, H * 0.035, H * 0.035, '#f4e27a');
    hills(g, W, H, H * 0.62, ['#24456a', '#1a2f4a']);
    for (let i = 0; i < 7; i++) { rect(g, W * (0.35 + i * 0.07), H * 0.7, W * 0.05, H * 0.07, '#3a3a5a'); rect(g, W * (0.36 + i * 0.07), H * 0.72, W * 0.012, H * 0.02, '#f4d23a'); }
    g.fillStyle = '#1a2a14'; g.beginPath(); g.moveTo(W * 0.12, H); g.quadraticCurveTo(W * 0.05, H * 0.5, W * 0.16, H * 0.12); g.quadraticCurveTo(W * 0.26, H * 0.5, W * 0.22, H); g.fill();
  } },
  { id: 'wave', tier: 1, rarity: 2, a: 'l', title: 'The Great Wave of Soup', artist: 'Hokusnack', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#efe3c4');
    poly(g, [W * 0.55, H * 0.75, W * 0.7, H * 0.45, W * 0.85, H * 0.75], '#6a7a9a'); poly(g, [W * 0.64, H * 0.56, W * 0.7, H * 0.45, W * 0.76, H * 0.56], '#f4f4f4');
    g.fillStyle = '#1f4a8a'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.55); g.bezierCurveTo(W * 0.1, H * 0.15, W * 0.45, H * 0.05, W * 0.5, H * 0.35); g.bezierCurveTo(W * 0.4, H * 0.25, W * 0.3, H * 0.4, W * 0.42, H * 0.55); g.bezierCurveTo(W * 0.6, H * 0.7, W * 0.8, H * 0.8, W, H * 0.75); g.lineTo(W, H); g.fill();
    for (let i = 0; i < 9; i++) ell(g, W * (0.1 + i * 0.045), H * (0.25 - Math.sin(i / 8 * Math.PI) * 0.1), W * 0.025, W * 0.025, '#f4f4f4');
    stroke(g, '#5a8ad0', H * 0.02); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(W * (0.15 + i * 0.2), H * 0.9, W * 0.08, Math.PI, TAU); g.stroke(); }
  } },
  { id: 'duke', tier: 1, rarity: 0, a: 'p', title: 'The Grumpy Duke', artist: 'Rembrandt van Rind', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, W, H, ['#3a2a1a', '#120c08']));
    person(g, W * 0.5, H * 0.45, W * 0.44, { skin: '#e9b98f', shirt: '#1a1612', hair: '#3a2416', hairLine: 0.55, smile: 'sad', mustache: '#3a2416' });
    for (let i = 0; i < 12; i++) ell(g, W * (0.5 + Math.cos(i / 12 * Math.PI) * 0.22), H * 0.66, W * 0.07, W * 0.05, '#f4f0e4', i);
  } },
  { id: 'farmers', tier: 1, rarity: 2, a: 'p', title: 'American Goofic', artist: 'Grant Wobble', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#bcd6e8'); rect(g, 0, H * 0.6, W, H * 0.4, '#6a8a3a');
    poly(g, [W * 0.35, H * 0.45, W * 0.5, H * 0.18, W * 0.65, H * 0.45], '#f4f0e4'); rect(g, W * 0.38, H * 0.45, W * 0.24, H * 0.2, '#f4f0e4'); poly(g, [W * 0.46, H * 0.4, W * 0.5, H * 0.3, W * 0.54, H * 0.4], '#5a3a2a');
    person(g, W * 0.3, H * 0.62, W * 0.25, { skin: '#f0c8a0', shirt: '#2a2a3a', hair: '#e0c070', hairLine: 0.5, smile: 'flat' });
    person(g, W * 0.7, H * 0.6, W * 0.26, { skin: '#e8b890', shirt: '#2a3a5a', smile: 'flat', mustache: '#6a5a4a' });
    stroke(g, '#5a3a1a', W * 0.015); g.beginPath(); g.moveTo(W * 0.88, H); g.lineTo(W * 0.88, H * 0.55); g.stroke();
    stroke(g, '#9a9a9a', W * 0.01); for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(W * (0.88 + i * 0.025), H * 0.56); g.lineTo(W * (0.88 + i * 0.025), H * 0.48); g.stroke(); }
  } },
  { id: 'haystacks', tier: 1, rarity: 1, a: 'l', title: 'Haystacks at Snack Time', artist: 'Claude Moneh', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H * 0.6, ['#f6c7a0', '#f4e2b0']));
    hills(g, W, H, H * 0.52, ['#a8b07a']); rect(g, 0, H * 0.62, W, H * 0.38, '#d8b65a');
    [[0.3, 0.68, 1], [0.65, 0.62, 0.7]].forEach(([x, y, s]) => { g.fillStyle = '#c9902a'; g.beginPath(); g.moveTo(W * (x - 0.15 * s), H * (y + 0.12 * s)); g.quadraticCurveTo(W * x, H * (y - 0.25 * s), W * (x + 0.15 * s), H * (y + 0.12 * s)); g.fill(); ell(g, W * x, H * (y + 0.13 * s), W * 0.16 * s, H * 0.03, '#8a6a2a'); });
    ell(g, W * 0.8, H * 0.18, H * 0.08, H * 0.08, '#fbe9b0');
  } },
  { id: 'fruit', tier: 1, rarity: 0, a: 'l', title: 'Still Life with Suspicious Pear', artist: 'Paul Cezoon', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#5a6a5a'); rect(g, 0, H * 0.62, W, H * 0.38, '#8a5a3a'); rect(g, 0, H * 0.62, W, H * 0.04, '#a87a4a');
    ell(g, W * 0.5, H * 0.66, W * 0.26, H * 0.08, '#e8e4d8');
    ell(g, W * 0.4, H * 0.55, W * 0.08, W * 0.08, '#d8382a'); ell(g, W * 0.56, H * 0.53, W * 0.085, W * 0.085, '#f08a1a'); ell(g, W * 0.48, H * 0.47, W * 0.07, W * 0.07, '#9ac83a');
    ell(g, W * 0.65, H * 0.56, W * 0.06, W * 0.075, '#c8c83a'); person(g, W * 0.82, H * 0.58, W * 0.06, { skin: '#c8c83a', shirt: '#c8c83a', look: [-1, 0] });
  } },
  { id: 'mondrian', tier: 1, rarity: 3, a: 'p', title: 'Composition in Red, Blue and Lunch', artist: 'Piet Mondrain', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#f4f1e6');
    rect(g, 0, 0, W * 0.62, H * 0.6, '#d8282a'); rect(g, W * 0.62, H * 0.6, W * 0.38, H * 0.4, '#1f3a9a'); rect(g, 0, H * 0.82, W * 0.25, H * 0.18, '#f4d01a'); rect(g, W * 0.8, 0, W * 0.2, H * 0.25, '#f4d01a');
    g.fillStyle = '#111';
    [[0.62, 0, 0.025, 1], [0.25, 0.6, 0.025, 0.4], [0.8, 0, 0.025, 0.6]].forEach(([x, y, w, h]) => g.fillRect(W * x - W * w / 2, H * y, W * w, H * h));
    [[0, 0.6, 1, 0.025], [0, 0.82, 0.62, 0.025], [0.62, 0.25, 0.38, 0.025]].forEach(([x, y, w, h]) => g.fillRect(W * x, H * y - H * h / 2, W * w, H * h));
  } },
  { id: 'scream', tier: 1, rarity: 4, a: 'p', title: 'The Screaming Bean', artist: 'Edvard Munchie', draw(g, W, H) {
    for (let i = 0; i < 7; i++) { g.fillStyle = ['#e8502a', '#f08a2a', '#e8b03a', '#d8602a', '#f0a03a', '#c8402a', '#e8702a'][i]; g.beginPath(); g.moveTo(0, H * i * 0.075); g.bezierCurveTo(W * 0.3, H * (i * 0.075 + 0.05), W * 0.7, H * (i * 0.075 - 0.04), W, H * i * 0.075); g.lineTo(W, H * 0.6); g.lineTo(0, H * 0.6); g.fill(); }
    rect(g, 0, H * 0.45, W, H * 0.55, '#2a4a6a');
    poly(g, [0, H * 0.75, W, H * 0.45, W, H * 0.6, 0, H], '#8a5a3a');
    stroke(g, '#5a3a2a', W * 0.015); g.beginPath(); g.moveTo(0, H * 0.7); g.lineTo(W, H * 0.4); g.stroke();
    ell(g, W * 0.45, H * 0.92, W * 0.18, H * 0.2, '#2a2a3a');
    ell(g, W * 0.45, H * 0.64, W * 0.14, H * 0.17, '#e8dcb0');
    eye(g, W * 0.4, H * 0.6, W * 0.04, '#2a2a2a'); eye(g, W * 0.5, H * 0.6, W * 0.04, '#2a2a2a');
    ell(g, W * 0.45, H * 0.72, W * 0.03, H * 0.045, '#3a1a1a');
    stroke(g, '#e8dcb0', W * 0.04); g.beginPath(); g.moveTo(W * 0.33, H * 0.62); g.lineTo(W * 0.31, H * 0.78); g.moveTo(W * 0.57, H * 0.62); g.lineTo(W * 0.59, H * 0.78); g.stroke();
  } },
  { id: 'hamster', tier: 1, rarity: 1, a: 'p', title: 'Lady with a Hamster', artist: 'Leonardo da Pinchy', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#14100c');
    person(g, W * 0.5, H * 0.38, W * 0.38, { skin: '#f4d8bc', shirt: '#3a5a8a', hair: '#3a2416', hairLine: 0.45, smile: 'smile', look: [0.6, 0] });
    ell(g, W * 0.58, H * 0.78, W * 0.14, W * 0.11, '#d8a060'); eye(g, W * 0.55, H * 0.75, W * 0.025, '#111'); eye(g, W * 0.62, H * 0.75, W * 0.025, '#111');
    ell(g, W * 0.5, H * 0.7, W * 0.07, W * 0.05, '#f4d8bc');
  } },
  { id: 'sailboat', tier: 1, rarity: 0, a: 'l', title: 'Sailboat Going Nowhere', artist: 'J.M.W. Turnip', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H * 0.6, ['#f6a65a', '#f8d88a']));
    ell(g, W * 0.5, H * 0.58, W * 0.12, W * 0.12, '#fbf0c0');
    rect(g, 0, H * 0.6, W, H * 0.4, grad(g, 0, H * 0.6, 0, H, ['#3a6a9a', '#1a3a5a']));
    poly(g, [W * 0.3, H * 0.72, W * 0.55, H * 0.72, W * 0.5, H * 0.8, W * 0.34, H * 0.8], '#5a3a2a');
    poly(g, [W * 0.42, H * 0.7, W * 0.42, H * 0.3, W * 0.56, H * 0.66], '#f4f0e4');
  } },

  // ===== Gallery 2: Neon Pop Art Center =====
  { id: 'banana', tier: 2, rarity: 3, a: 'p', title: 'Banana (Extremely Yellow)', artist: 'Andy Warmhole', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#f6f3ea');
    g.fillStyle = '#f6d81a'; g.beginPath(); g.moveTo(W * 0.25, H * 0.25); g.quadraticCurveTo(W * 0.15, H * 0.65, W * 0.6, H * 0.8); g.quadraticCurveTo(W * 0.78, H * 0.82, W * 0.75, H * 0.72); g.quadraticCurveTo(W * 0.38, H * 0.62, W * 0.35, H * 0.22); g.fill();
    rect(g, W * 0.26, H * 0.18, W * 0.07, H * 0.06, '#5a4a1a');
    stroke(g, '#2a2a2a', W * 0.012); g.beginPath(); g.moveTo(W * 0.25, H * 0.25); g.quadraticCurveTo(W * 0.15, H * 0.65, W * 0.6, H * 0.8); g.stroke();
  } },
  { id: 'soup', tier: 2, rarity: 1, a: 'p', title: 'Soup Can #57', artist: 'Andy Warmhole', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#f4f2ee');
    rect(g, W * 0.25, H * 0.18, W * 0.5, H * 0.32, '#d8282a'); rect(g, W * 0.25, H * 0.5, W * 0.5, H * 0.32, '#f4f2ee');
    ell(g, W * 0.5, H * 0.18, W * 0.25, H * 0.04, '#b8b8b8'); ell(g, W * 0.5, H * 0.82, W * 0.25, H * 0.04, '#d8d8d8');
    stroke(g, '#2a2a2a', W * 0.01); g.strokeRect(W * 0.25, H * 0.18, W * 0.5, H * 0.64);
    ell(g, W * 0.5, H * 0.62, W * 0.1, W * 0.1, '#e8c23a');
    g.fillStyle = '#f4f2ee'; g.font = `bold ${W * 0.09}px serif`; g.textAlign = 'center'; g.fillText('SOUP', W * 0.5, H * 0.38);
  } },
  { id: 'whaam', tier: 2, rarity: 2, a: 'l', title: 'WHAAM! Burger', artist: 'Roy Lickenstein', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#5ab0e8');
    g.fillStyle = '#f4d01a'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? H * 0.22 : H * 0.45; g.lineTo(W * 0.6 + Math.cos(a) * r * 1.3, H * 0.5 + Math.sin(a) * r); } g.fill();
    g.fillStyle = '#e8382a'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? H * 0.14 : H * 0.3; g.lineTo(W * 0.6 + Math.cos(a) * r * 1.3, H * 0.5 + Math.sin(a) * r); } g.fill();
    ell(g, W * 0.22, H * 0.4, W * 0.14, H * 0.1, '#d8902a'); rect(g, W * 0.08, H * 0.45, W * 0.28, H * 0.07, '#5a2a1a'); rect(g, W * 0.09, H * 0.52, W * 0.26, H * 0.03, '#5ac83a'); ell(g, W * 0.22, H * 0.58, W * 0.14, H * 0.05, '#d8902a');
    g.fillStyle = '#ffffff'; g.font = `900 ${H * 0.16}px Impact, sans-serif`; g.textAlign = 'center'; g.fillText('WHAAM!', W * 0.62, H * 0.56);
  } },
  { id: 'cats', tier: 2, rarity: 4, a: 'p', title: 'Four Fancy Cats', artist: 'Andy Warmhole', draw(g, W, H) {
    const cols = [['#e84a9a', '#f4d01a'], ['#3ac8e8', '#e8382a'], ['#9ad83a', '#8a3ae8'], ['#f08a1a', '#1a8ae8']];
    cols.forEach(([bg, fg], i) => {
      const x = (i % 2) * W / 2, y = Math.floor(i / 2) * H / 2;
      rect(g, x, y, W / 2, H / 2, bg);
      ell(g, x + W / 4, y + H / 4 + H * 0.03, W * 0.16, W * 0.15, fg);
      poly(g, [x + W * 0.12, y + H * 0.17, x + W * 0.14, y + H * 0.05, x + W * 0.2, y + H * 0.13], fg); poly(g, [x + W * 0.38, y + H * 0.17, x + W * 0.36, y + H * 0.05, x + W * 0.3, y + H * 0.13], fg);
      ell(g, x + W * 0.2, y + H * 0.26, W * 0.03, W * 0.04, '#111'); ell(g, x + W * 0.3, y + H * 0.26, W * 0.03, W * 0.04, '#111');
    });
  } },
  { id: 'rothko', tier: 2, rarity: 5, a: 'p', title: 'Red Square, Blue Feelings', artist: 'Mark Rothsnack', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#8a1f2a');
    g.filter = 'blur(3px)';
    rect(g, W * 0.1, H * 0.08, W * 0.8, H * 0.45, '#d8402a'); rect(g, W * 0.1, H * 0.6, W * 0.8, H * 0.32, '#2a3a7a');
    g.filter = 'none';
  } },
  { id: 'splatter', tier: 2, rarity: 1, a: 'l', title: 'Splatter No. 5 (Oops)', artist: 'Jackson Pollnot', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#e8e0cc');
    const cols = ['#1a1a1a', '#e8382a', '#f4d01a', '#2a5ae8', '#f4f4f4'];
    for (let k = 0; k < 5; k++) { stroke(g, cols[k], 3 + rnd() * 5); g.beginPath(); g.moveTo(rnd() * W, rnd() * H); for (let i = 0; i < 9; i++) g.quadraticCurveTo(rnd() * W, rnd() * H, rnd() * W, rnd() * H); g.stroke(); for (let i = 0; i < 25; i++) ell(g, rnd() * W, rnd() * H, 2 + rnd() * 9, 2 + rnd() * 9, cols[k]); }
  } },
  { id: 'circles', tier: 2, rarity: 2, a: 'p', title: 'Circles Having a Meeting', artist: 'Wassily Kandinsnoozy', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#f0e8d4');
    [[0.5, 0.3, 0.25, '#2a4a9a'], [0.5, 0.3, 0.17, '#f4c01a'], [0.5, 0.3, 0.09, '#e8382a'], [0.3, 0.7, 0.16, '#3a9a5a'], [0.3, 0.7, 0.08, '#f08a9a'], [0.72, 0.72, 0.12, '#8a3a9a'], [0.72, 0.72, 0.05, '#f4f4f4']].forEach(([x, y, r, c]) => ell(g, W * x, H * y, W * r, W * r, c));
    stroke(g, '#1a1a1a', W * 0.012); g.beginPath(); g.moveTo(W * 0.1, H * 0.95); g.lineTo(W * 0.9, H * 0.5); g.stroke();
  } },
  { id: 'lips', tier: 2, rarity: 0, a: 'l', title: 'Big Lips Energy', artist: 'Roy Lickenstein', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#f4c8d8');
    for (let y = 0; y < H; y += 14) for (let x = (y / 14 % 2) * 7; x < W; x += 14) ell(g, x, y, 3, 3, '#e89ab8');
    g.fillStyle = '#e8203a'; g.beginPath(); g.moveTo(W * 0.15, H * 0.5); g.bezierCurveTo(W * 0.3, H * 0.2, W * 0.45, H * 0.3, W * 0.5, H * 0.38); g.bezierCurveTo(W * 0.55, H * 0.3, W * 0.7, H * 0.2, W * 0.85, H * 0.5); g.bezierCurveTo(W * 0.7, H * 0.85, W * 0.3, H * 0.85, W * 0.15, H * 0.5); g.fill();
    rect(g, W * 0.22, H * 0.49, W * 0.56, H * 0.03, '#8a1020');
  } },
  { id: 'popdog', tier: 2, rarity: 3, a: 'p', title: 'Very Good Boy (Pop)', artist: 'Keith Hairing', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#3ae8c8');
    ell(g, W * 0.5, H * 0.55, W * 0.3, W * 0.28, '#f08a3a'); ell(g, W * 0.24, H * 0.4, W * 0.1, W * 0.2, '#a85a2a', 0.3); ell(g, W * 0.76, H * 0.4, W * 0.1, W * 0.2, '#a85a2a', -0.3);
    eye(g, W * 0.4, H * 0.5, W * 0.07, '#3a2a1a'); eye(g, W * 0.6, H * 0.5, W * 0.07, '#3a2a1a');
    ell(g, W * 0.5, H * 0.65, W * 0.08, W * 0.06, '#1a1a1a'); ell(g, W * 0.5, H * 0.77, W * 0.06, W * 0.08, '#e84a6a');
  } },
  { id: 'icecream', tier: 2, rarity: 1, a: 'p', title: 'Melting Moment', artist: 'Claes Oldenbun', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#ffd8e8');
    poly(g, [W * 0.35, H * 0.5, W * 0.65, H * 0.5, W * 0.5, H * 0.92], '#d8a05a');
    ell(g, W * 0.5, H * 0.42, W * 0.2, W * 0.18, '#f8f0e0'); ell(g, W * 0.5, H * 0.28, W * 0.16, W * 0.15, '#f48ab8'); ell(g, W * 0.5, H * 0.17, W * 0.04, W * 0.04, '#e8202a');
    for (let i = 0; i < 4; i++) ell(g, W * (0.36 + i * 0.09), H * (0.5 + (i % 2) * 0.04), W * 0.025, H * 0.05, '#f8f0e0');
  } },
  { id: 'palms', tier: 2, rarity: 2, a: 'l', title: 'Neon Palms Forever', artist: 'David Hockknee', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H, ['#3a1a6a', '#e83a8a', '#f8a83a']));
    ell(g, W * 0.5, H * 0.72, W * 0.16, W * 0.16, '#f8e83a'); rect(g, 0, H * 0.72, W, H * 0.28, '#2a1a4a');
    for (let i = 0; i < 6; i++) rect(g, W * 0.34, H * (0.62 + i * 0.022), W * 0.32, H * 0.008, '#e83a8a');
    [[0.15, 1], [0.85, -1]].forEach(([x, d]) => { stroke(g, '#1a0a2a', W * 0.025); g.beginPath(); g.moveTo(W * x, H); g.quadraticCurveTo(W * (x + d * 0.05), H * 0.5, W * (x - d * 0.02), H * 0.25); g.stroke(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; ell(g, W * (x - d * 0.02) + Math.cos(a) * W * 0.06, H * 0.25 + Math.sin(a) * H * 0.04, W * 0.08, H * 0.02, '#1a0a2a', a); } });
  } },
  { id: 'smiley', tier: 2, rarity: 0, a: 'p', title: 'Smile Number One', artist: 'Anonymous Kid', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#2a2a3a');
    ell(g, W * 0.5, H * 0.5, W * 0.38, W * 0.38, '#f8d81a');
    ell(g, W * 0.38, H * 0.43, W * 0.05, W * 0.09, '#1a1a1a'); ell(g, W * 0.62, H * 0.43, W * 0.05, W * 0.09, '#1a1a1a');
    stroke(g, '#1a1a1a', W * 0.04); g.beginPath(); g.arc(W * 0.5, H * 0.5, W * 0.22, 0.4, Math.PI - 0.4); g.stroke();
  } },
  { id: 'robot', tier: 2, rarity: 4, a: 'l', title: 'Portrait of a Lonely Toaster', artist: 'Banksnack', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#c8c8c0');
    rect(g, W * 0.3, H * 0.3, W * 0.4, H * 0.45, '#9aa8b8'); rect(g, W * 0.36, H * 0.26, W * 0.1, H * 0.06, '#5a5a6a'); rect(g, W * 0.54, H * 0.26, W * 0.1, H * 0.06, '#5a5a6a');
    eye(g, W * 0.42, H * 0.48, W * 0.05, '#2a6ae8'); eye(g, W * 0.58, H * 0.48, W * 0.05, '#2a6ae8');
    rect(g, W * 0.44, H * 0.6, W * 0.12, H * 0.03, '#3a3a4a');
    ell(g, W * 0.82, H * 0.3, W * 0.06, W * 0.06, '#e8382a'); stroke(g, '#2a2a2a', 2); g.beginPath(); g.moveTo(W * 0.82, H * 0.36); g.lineTo(W * 0.7, H * 0.5); g.stroke();
  } },

  // ===== Gallery 3: Grand Royal Palace Museum =====
  { id: 'king', tier: 3, rarity: 3, a: 'p', title: 'King Burgerton the Fourth', artist: 'Hyacinthe Rigatoni', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, W, H, ['#5a1a2a', '#2a0a14']));
    ell(g, W * 0.5, H * 0.9, W * 0.48, H * 0.32, '#8a1a2a'); for (let i = 0; i < 20; i++) ell(g, W * (0.1 + rnd() * 0.8), H * (0.7 + rnd() * 0.3), W * 0.012, W * 0.02, '#f4f4f4');
    person(g, W * 0.5, H * 0.4, W * 0.4, { skin: '#f0c49c', shirt: '#e8d8b8', smile: 'smile', mustache: '#6a3a1a', blush: true });
    poly(g, [W * 0.32, H * 0.22, W * 0.34, H * 0.08, W * 0.42, H * 0.16, W * 0.5, H * 0.04, W * 0.58, H * 0.16, W * 0.66, H * 0.08, W * 0.68, H * 0.22], '#e8c23a');
    ell(g, W * 0.5, H * 0.14, W * 0.025, W * 0.025, '#e83a5a');
  } },
  { id: 'venus', tier: 3, rarity: 4, a: 'l', title: 'The Birth of Venus (in a Bathtub)', artist: 'Sandro Botticheeli', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H, ['#bfe0e8', '#e8f0e0'])); rect(g, 0, H * 0.7, W, H * 0.3, '#6ab0b8');
    ell(g, W * 0.5, H * 0.82, W * 0.3, H * 0.12, '#f4f4f0'); rect(g, W * 0.2, H * 0.72, W * 0.6, H * 0.1, '#f4f4f0');
    for (let i = 0; i < 8; i++) ell(g, W * (0.25 + i * 0.07), H * 0.72, W * 0.045, W * 0.04, '#ffffff');
    person(g, W * 0.5, H * 0.38, W * 0.26, { skin: '#f8dcc4', shirt: '#f8dcc4', hair: '#e8a84a', hairLine: 0.4, smile: 'smile', blush: true });
    ell(g, W * 0.68, H * 0.3, W * 0.04, W * 0.04, '#f4d01a'); stroke(g, '#5a8a3a', 3); g.beginPath(); g.moveTo(W * 0.15, H * 0.2); g.quadraticCurveTo(W * 0.1, H * 0.5, W * 0.18, H * 0.7); g.stroke();
  } },
  { id: 'kiss', tier: 3, rarity: 3, a: 'p', title: 'The Kiss (On the Cheek)', artist: 'Gustav Klimpt', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#c8a83a');
    for (let i = 0; i < 60; i++) rect(g, rnd() * W, rnd() * H, W * 0.03, W * 0.03, rnd() < 0.5 ? '#e8c84a' : '#9a7a1a');
    ell(g, W * 0.5, H * 0.65, W * 0.32, H * 0.38, '#e8b82a');
    for (let i = 0; i < 18; i++) { rect(g, W * (0.3 + rnd() * 0.35), H * (0.4 + rnd() * 0.5), W * 0.05, W * 0.08, '#1a1a1a'); ell(g, W * (0.3 + rnd() * 0.4), H * (0.4 + rnd() * 0.5), W * 0.03, W * 0.03, '#e8382a'); }
    person(g, W * 0.42, H * 0.3, W * 0.15, { skin: '#f4d8c0', shirt: '#e8b82a', hair: '#2a1a12', hairLine: 0.5, smile: 'smile' });
    person(g, W * 0.6, H * 0.36, W * 0.15, { skin: '#f8e0cc', shirt: '#e8b82a', hair: '#c84a2a', hairLine: 0.4, smile: 'smile', blush: true, look: [-0.8, -0.3] });
  } },
  { id: 'sandwich', tier: 3, rarity: 2, a: 'l', title: 'The Creation of a Sandwich', artist: 'Michelangelunch', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, W, 0, ['#c8d8e0', '#e8e0d0']));
    ell(g, W * 0.18, H * 0.55, W * 0.2, H * 0.08, '#f0c49c', -0.1); ell(g, W * 0.82, H * 0.45, W * 0.2, H * 0.08, '#e8b890', 0.1);
    ell(g, W * 0.4, H * 0.52, W * 0.06, H * 0.035, '#f0c49c'); ell(g, W * 0.6, H * 0.48, W * 0.06, H * 0.035, '#e8b890');
    rect(g, W * 0.44, H * 0.42, W * 0.12, H * 0.04, '#d8a05a'); rect(g, W * 0.44, H * 0.46, W * 0.12, H * 0.02, '#5ac83a'); rect(g, W * 0.44, H * 0.48, W * 0.12, H * 0.025, '#e8382a'); rect(g, W * 0.44, H * 0.505, W * 0.12, H * 0.04, '#d8a05a');
  } },
  { id: 'wanderer', tier: 3, rarity: 1, a: 'p', title: 'Wanderer Above a Sea of Pudding', artist: 'Caspar David Frenchtoast', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H, ['#b8c8d8', '#e8e0d0']));
    for (let i = 0; i < 8; i++) ell(g, W * rnd(), H * (0.45 + rnd() * 0.2), W * 0.25, H * 0.06, '#e8d8b8');
    poly(g, [W * 0.2, H, W * 0.45, H * 0.62, W * 0.62, H * 0.66, W * 0.85, H], '#3a3a3a');
    ell(g, W * 0.52, H * 0.55, W * 0.07, H * 0.09, '#2a2a2a'); ell(g, W * 0.52, H * 0.44, W * 0.045, W * 0.045, '#e8b890'); rect(g, W * 0.48, H * 0.4, W * 0.08, H * 0.02, '#c8a03a');
  } },
  { id: 'diner', tier: 3, rarity: 2, a: 'l', title: 'Night Snackers', artist: 'Edward Hoppity', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#1a2a3a'); rect(g, 0, H * 0.8, W, H * 0.2, '#2a3a3a');
    rect(g, W * 0.2, H * 0.35, W * 0.75, H * 0.45, '#e8e8a8'); rect(g, W * 0.2, H * 0.3, W * 0.75, H * 0.06, '#3a6a4a');
    rect(g, W * 0.25, H * 0.62, W * 0.65, H * 0.06, '#8a4a2a');
    person(g, W * 0.45, H * 0.5, W * 0.06, { skin: '#e8b890', shirt: '#1a3a5a' }); person(g, W * 0.62, H * 0.5, W * 0.06, { skin: '#f0c49c', shirt: '#e83a3a', hair: '#c84a2a' }); person(g, W * 0.8, H * 0.48, W * 0.06, { skin: '#d8a070', shirt: '#f4f4f4', hat: 1 });
  } },
  { id: 'lilies', tier: 3, rarity: 0, a: 'l', title: 'Water Lilies and One Rude Duck', artist: 'Claude Moneh', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#5a8a9a');
    for (let i = 0; i < 30; i++) ell(g, rnd() * W, rnd() * H, W * 0.06, H * 0.02, rnd() < 0.5 ? '#7aa8b0' : '#4a7a8a');
    for (let i = 0; i < 9; i++) { const x = rnd() * W, y = rnd() * H; ell(g, x, y, W * 0.06, H * 0.035, '#4a8a3a'); ell(g, x, y - H * 0.015, W * 0.02, W * 0.02, '#f4a8c8'); }
    ell(g, W * 0.6, H * 0.55, W * 0.07, H * 0.05, '#f4f4f0'); ell(g, W * 0.66, H * 0.48, W * 0.035, W * 0.035, '#2a7a3a'); poly(g, [W * 0.69, H * 0.48, W * 0.74, H * 0.49, W * 0.69, H * 0.5], '#f4a01a');
  } },
  { id: 'corgi', tier: 3, rarity: 4, a: 'p', title: 'His Royal Fluffiness', artist: 'Thomas Gainsbark', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H, ['#3a4a2a', '#1a2414']));
    ell(g, W * 0.5, H * 0.85, W * 0.42, H * 0.25, '#5a1a6a');
    ell(g, W * 0.5, H * 0.5, W * 0.25, W * 0.23, '#e8963a'); ell(g, W * 0.5, H * 0.58, W * 0.14, W * 0.1, '#f8f0e8');
    poly(g, [W * 0.3, H * 0.4, W * 0.3, H * 0.18, W * 0.42, H * 0.33], '#e8963a'); poly(g, [W * 0.7, H * 0.4, W * 0.7, H * 0.18, W * 0.58, H * 0.33], '#e8963a');
    eye(g, W * 0.42, H * 0.47, W * 0.045, '#2a1a0a'); eye(g, W * 0.58, H * 0.47, W * 0.045, '#2a1a0a'); ell(g, W * 0.5, H * 0.56, W * 0.04, W * 0.03, '#1a1a1a');
    poly(g, [W * 0.4, H * 0.22, W * 0.42, H * 0.14, W * 0.47, H * 0.19, W * 0.5, H * 0.12, W * 0.53, H * 0.19, W * 0.58, H * 0.14, W * 0.6, H * 0.22], '#e8c23a');
  } },
  { id: 'pony', tier: 3, rarity: 1, a: 'p', title: 'Emperor on a Tiny Pony', artist: 'Jacques-Louis Dabid', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H, ['#7a8aa8', '#d8c8a8']));
    poly(g, [0, H * 0.8, W * 0.4, H * 0.6, W, H * 0.75, W, H, 0, H], '#6a5a3a');
    ell(g, W * 0.5, H * 0.7, W * 0.2, H * 0.08, '#f4f4f4'); rect(g, W * 0.35, H * 0.72, W * 0.03, H * 0.12, '#f4f4f4'); rect(g, W * 0.6, H * 0.72, W * 0.03, H * 0.12, '#f4f4f4'); ell(g, W * 0.7, H * 0.6, W * 0.07, H * 0.05, '#f4f4f4');
    person(g, W * 0.48, H * 0.45, W * 0.15, { skin: '#f0c49c', shirt: '#1a2a5a', smile: 'smile' });
    poly(g, [W * 0.33, H * 0.38, W * 0.48, H * 0.3, W * 0.63, H * 0.38], '#1a1a1a');
    ell(g, W * 0.2, H * 0.3, W * 0.12, H * 0.25, '#d8282a', 0.3);
  } },
  { id: 'supper', tier: 3, rarity: 3, a: 'l', title: 'The Last Pizza Supper', artist: 'Leonardo da Pinchy', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#b8a888'); poly(g, [W * 0.3, H * 0.15, W * 0.7, H * 0.15, W * 0.6, H * 0.5, W * 0.4, H * 0.5], '#7a8aa0');
    for (let i = 0; i < 7; i++) person(g, W * (0.12 + i * 0.127), H * 0.5, W * 0.05, { skin: ['#f0c49c', '#d8a070', '#e8b890'][i % 3], shirt: ['#d8382a', '#3a5a9a', '#5a9a3a', '#e8a83a'][i % 4], smile: i === 3 ? 'o' : 'smile' });
    rect(g, W * 0.05, H * 0.62, W * 0.9, H * 0.1, '#f4f0e4'); rect(g, W * 0.05, H * 0.72, W * 0.9, H * 0.28, '#8a6a4a');
    ell(g, W * 0.5, H * 0.63, W * 0.07, H * 0.03, '#e8a83a'); for (let i = 0; i < 5; i++) ell(g, W * (0.47 + rnd() * 0.06), H * 0.63, W * 0.008, W * 0.008, '#c8282a');
  } },
  { id: 'pinkgown', tier: 3, rarity: 0, a: 'p', title: 'Lady in a Very Pink Gown', artist: 'Jean-Honoré Fragonerd', draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H, ['#9ac8a8', '#5a8a6a']));
    g.fillStyle = '#f4a8c8'; g.beginPath(); g.moveTo(W * 0.5, H * 0.45); g.quadraticCurveTo(W * 0.1, H * 0.95, W * 0.15, H); g.lineTo(W * 0.85, H); g.quadraticCurveTo(W * 0.9, H * 0.95, W * 0.5, H * 0.45); g.fill();
    person(g, W * 0.5, H * 0.35, W * 0.17, { skin: '#f8e0cc', shirt: '#f4a8c8', hair: '#e8d8a8', hairLine: 0.45, smile: 'smile', blush: true });
  } },
  { id: 'canal', tier: 3, rarity: 2, a: 'l', title: 'Grand Canal, Small Boat', artist: 'Canaletto-ish', draw(g, W, H) {
    rect(g, 0, 0, W, H, '#bcd8f0'); rect(g, 0, H * 0.6, W, H * 0.4, '#4a7a9a');
    for (let i = 0; i < 6; i++) { rect(g, W * (i * 0.17), H * (0.25 + (i % 3) * 0.04), W * 0.15, H * 0.35, ['#e8c8a8', '#d8a88a', '#f0d8b8'][i % 3]); for (let k = 0; k < 3; k++) rect(g, W * (i * 0.17 + 0.02 + k * 0.045), H * 0.4, W * 0.025, H * 0.06, '#5a4a3a'); }
    ell(g, W * 0.5, H * 0.38, W * 0.08, H * 0.1, '#e8e0d0');
    poly(g, [W * 0.35, H * 0.75, W * 0.65, H * 0.75, W * 0.7, H * 0.71, W * 0.3, H * 0.71], '#1a1a1a'); rect(g, W * 0.55, H * 0.55, W * 0.01, H * 0.17, '#3a2a1a');
  } },
  // ===== Vault =====
  { id: 'monapizza', tier: 4, rarity: 5, a: 'p', title: 'The Mona Pizza', artist: 'Leonardo da Pinchy', legendary: true, draw(g, W, H) {
    rect(g, 0, 0, W, H, grad(g, 0, 0, 0, H, ['#9aa878', '#6a7a4a', '#4a4a2a']));
    stroke(g, '#5a6a8a', 6); g.beginPath(); g.moveTo(0, H * 0.4); g.quadraticCurveTo(W * 0.2, H * 0.3, W * 0.3, H * 0.45); g.stroke();
    ell(g, W * 0.5, H * 0.92, W * 0.4, H * 0.3, '#3a2a1a');
    person(g, W * 0.5, H * 0.4, W * 0.36, { skin: '#e8c08a', shirt: '#3a2a1a', hair: '#2a1a0e', hairLine: 0.42, smile: 'smile', look: [0.5, 0] });
    g.fillStyle = '#2a1a0e'; g.fillRect(W * 0.29, H * 0.4, W * 0.08, H * 0.25); g.fillRect(W * 0.63, H * 0.4, W * 0.08, H * 0.25);
    ell(g, W * 0.5, H * 0.82, W * 0.2, H * 0.06, '#e8a83a'); for (let i = 0; i < 6; i++) ell(g, W * (0.38 + rnd() * 0.24), H * (0.8 + rnd() * 0.04), W * 0.018, W * 0.018, '#c8282a');
    ell(g, W * 0.36, H * 0.84, W * 0.05, H * 0.03, '#e8c08a'); ell(g, W * 0.64, H * 0.84, W * 0.05, H * 0.03, '#e8c08a');
  } },
];

export const PAINTING_BY_ID = Object.fromEntries(PAINTINGS.map(p => [p.id, p]));

export const RARITY = [
  { id: 0, name: 'JUNK', color: '#9aa0a6', min: 40, max: 450 },
  { id: 1, name: 'COMMON', color: '#5cbf4a', min: 900, max: 7000 },
  { id: 2, name: 'RARE', color: '#3a9af0', min: 12000, max: 65000 },
  { id: 3, name: 'EPIC', color: '#b45af0', min: 110000, max: 480000 },
  { id: 4, name: 'LEGENDARY', color: '#f5b82e', min: 1100000, max: 4800000 },
  { id: 5, name: 'MYTHIC', color: '#ff4fa3', min: 12000000, max: 48000000 },
];
export const TIER_MULT = { 1: 1, 2: 3.5, 3: 11, 4: 30 };

export function paintingSize(p) { return p.a === 'l' ? [400, 320] : [320, 400]; }

// oil-paint finish: brush texture, canvas weave, varnish and vignette
function oilFinish(c, tier) {
  const g = c.getContext('2d');
  const W = c.width, H = c.height;
  const src = g.getImageData(0, 0, W, H).data;
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * W | 0, y = rnd() * H | 0;
    const o = (y * W + x) * 4;
    const f = 0.9 + rnd() * 0.2;
    g.strokeStyle = `rgba(${Math.min(255, src[o] * f) | 0},${Math.min(255, src[o + 1] * f) | 0},${Math.min(255, src[o + 2] * f) | 0},0.35)`;
    g.lineWidth = 1 + rnd() * 2.5;
    g.lineCap = 'round';
    const a = rnd() * TAU, l = 3 + rnd() * 7;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.globalAlpha = 0.05;
  for (let y = 0; y < H; y += 3) { g.fillStyle = '#000'; g.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 3) { g.fillStyle = '#fff'; g.fillRect(x, 0, 1, H); }
  g.globalAlpha = 1;
  if (tier !== 2) {
    g.fillStyle = 'rgba(160,110,40,0.08)'; g.fillRect(0, 0, W, H);
  }
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,10,0,0.28)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}

const imgCache = new Map();
// returns a canvas with the finished painting
export function renderPainting(id) {
  if (imgCache.has(id)) return imgCache.get(id);
  const p = PAINTING_BY_ID[id];
  const [W, H] = paintingSize(p);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  seed = 1;
  for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) % 2147483647;
  seed = seed || 7;
  p.draw(g, W, H);
  oilFinish(c, p.tier);
  imgCache.set(id, c);
  return c;
}

export function paintingsForTier(tier) { return PAINTINGS.filter(p => p.tier === tier); }

// ---------- lesser works: procedural filler paintings (mostly cheap, sometimes a surprise) ----------
const ADJ = ['Quiet', 'Lonely', 'Golden', 'Angry', 'Sleepy', 'Wet', 'Tiny', 'Grand', 'Forgotten', 'Soggy', 'Brave', 'Blue', 'Late', 'Polite', 'Suspicious', 'Humble', 'Windy', 'Crunchy'];
const NOUN = ['Pond', 'Teapot', 'Duck', 'Hill', 'Uncle', 'Pear', 'Harbor', 'Cloud', 'Sock', 'Lighthouse', 'Garden', 'Goose', 'Sunset', 'Noodle', 'Cottage', 'Moon', 'Cabbage', 'Sailor'];
const ARTISTS = ['A. Nonymous', 'P. Brushley', 'G. Smudge', 'L. Canvasini', 'R. Easelton', 'M. Dabbler', 'T. Varnish', 'F. Ochre', 'B. Umber', 'S. Palette'];
const GEN_PALETTES = [
  ['#2f4f6f', '#e9d9a8', '#7a9a5a', '#c8643a', '#1f2a33'],
  ['#f2c53a', '#e84a5a', '#3a8ad8', '#f4efe4', '#22252c'],
  ['#5a3a2a', '#c89a5a', '#efe2c4', '#3a5a3a', '#8a2a1a'],
  ['#9ad0e8', '#f4f0d8', '#3a7ab8', '#e8a85a', '#2a3a4a'],
  ['#e85ab8', '#3ac8c0', '#f6e04a', '#7a4ac8', '#ffffff'],
  ['#3a2a4a', '#e8b85a', '#c85a3a', '#f4e0c0', '#1a1a2a'],
];
export function genPainting(tier, n) {
  const id = `gen${tier}_${n}`;
  if (PAINTING_BY_ID[id]) return id;
  let s = (tier * 7919 + n * 104729) % 2147483647 || 3;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const kind = ['landscape', 'portrait', 'still', 'abstract', 'sea', 'stripes'][Math.floor(r() * 6)];
  const pal = GEN_PALETTES[tier === 2 ? (r() < 0.6 ? 4 : 1) : Math.floor(r() * GEN_PALETTES.length)];
  const a = (kind === 'portrait' || kind === 'still') ? 'p' : 'l';
  const roll = r();
  const rarity = roll < 0.55 ? 0 : roll < 0.9 ? 1 : roll < 0.985 ? 2 : 3;
  const title = (kind === 'abstract' || kind === 'stripes' ? 'Composition No. ' + (2 + Math.floor(r() * 97)) : `The ${ADJ[Math.floor(r() * ADJ.length)]} ${NOUN[Math.floor(r() * NOUN.length)]}`);
  const p = {
    id, tier, title, artist: ARTISTS[Math.floor(r() * ARTISTS.length)], rarity, a, lesser: true,
    draw(g, W, H) {
      const [c0, c1, c2, c3, c4] = pal;
      if (kind === 'landscape' || kind === 'sea') {
        g.fillStyle = grad(g, 0, 0, 0, H * 0.6, [c3, kind === 'sea' ? '#bfe0f0' : c1]); g.fillRect(0, 0, W, H);
        ell(g, W * (0.2 + rnd() * 0.6), H * 0.22, W * 0.07, W * 0.07, kind === 'sea' ? '#fff3c4' : '#f6e08a');
        if (kind === 'sea') {
          rect(g, 0, H * 0.55, W, H * 0.45, c0);
          for (let i = 0; i < 7; i++) { stroke(g, '#e8f4f8', 3); g.beginPath(); const y = H * (0.6 + i * 0.055); g.moveTo(rnd() * W * 0.3, y); g.quadraticCurveTo(W / 2, y - 8, W * (0.7 + rnd() * 0.3), y); g.stroke(); }
          poly(g, [W * 0.5, H * 0.56, W * 0.62, H * 0.56, W * 0.58, H * 0.61, W * 0.52, H * 0.61], '#5a3a2a');
          poly(g, [W * 0.56, H * 0.3, W * 0.56, H * 0.55, W * 0.66, H * 0.53], '#f4efe4');
        } else {
          hills(g, W, H, H * 0.5, [c2, shadeHex(c2, 0.8), shadeHex(c2, 0.65)]);
          for (let i = 0; i < 3; i++) { const x = W * (0.15 + rnd() * 0.7), y = H * (0.62 + rnd() * 0.2); rect(g, x - 3, y, 6, H * 0.08, '#5a3a22'); blob(g, x, y - 6, W * 0.05, shadeHex(c2, 0.55)); }
          if (rnd() < 0.6) { rect(g, W * 0.6, H * 0.55, W * 0.14, H * 0.1, '#efe2c4'); poly(g, [W * 0.58, H * 0.55, W * 0.67, H * 0.47, W * 0.76, H * 0.55], '#a83a2a'); }
        }
      } else if (kind === 'portrait') {
        g.fillStyle = grad(g, 0, 0, W, H, [c4, shadeHex(c0, 0.7)]); g.fillRect(0, 0, W, H);
        person(g, W / 2, H * 0.42, W * 0.36, { shirt: c0, hair: rnd() < 0.7 ? ['#3a2416', '#d8b060', '#8a8a8a', '#a8442a'][Math.floor(rnd() * 4)] : null, hairLine: 0.55 + rnd() * 0.2, smile: ['', 'flat', 'o', 'sad'][Math.floor(rnd() * 4)], mustache: rnd() < 0.3 ? '#3a2416' : null, collar: rnd() < 0.5 ? '#f4efe4' : null, blush: rnd() < 0.5, look: [rnd() - 0.5, 0] });
      } else if (kind === 'still') {
        rect(g, 0, 0, W, H, shadeHex(c4, 1.2)); rect(g, 0, H * 0.62, W, H * 0.38, shadeHex(c0, 0.8));
        ell(g, W * 0.5, H * 0.6, W * 0.36, H * 0.05, '#e8e0d0');
        for (let i = 0; i < 4; i++) blob(g, W * (0.3 + i * 0.13), H * (0.55 - (i % 2) * 0.04), W * (0.07 + rnd() * 0.04), [c1, c2, c3, '#c8302a'][i]);
        rect(g, W * 0.42, H * 0.22, W * 0.12, H * 0.3, shadeHex(c2, 0.7)); ell(g, W * 0.48, H * 0.22, W * 0.06, H * 0.02, shadeHex(c2, 0.5));
      } else if (kind === 'abstract') {
        rect(g, 0, 0, W, H, c3);
        for (let i = 0; i < 7; i++) { const c = pal[i % 5]; if (rnd() < 0.5) ell(g, rnd() * W, rnd() * H, W * (0.06 + rnd() * 0.18), W * (0.06 + rnd() * 0.18), c); else poly(g, [rnd() * W, rnd() * H, rnd() * W, rnd() * H, rnd() * W, rnd() * H], c); }
      } else {
        const n2 = 4 + Math.floor(rnd() * 4);
        for (let i = 0; i < n2; i++) rect(g, 0, i * H / n2, W, H / n2 + 1, pal[i % 5]);
        ell(g, W * 0.5, H * 0.5, W * 0.14, W * 0.14, c4);
      }
    },
  };
  PAINTINGS.push(p);
  PAINTING_BY_ID[id] = p;
  return id;
}
