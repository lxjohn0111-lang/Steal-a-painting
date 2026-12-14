import * as THREE from 'three';

// Lightweight particles (confetti, dust, sparkles) + photo flashes.
const MAX = 1400;
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: dotTexture() }, scale: { value: 600 } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; varying float vA;
        uniform float scale;
        void main(){ vC=color; vA=step(0.001,size); vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t=texture2D(map,gl_PointCoord); if(t.a<0.05||vA<0.5) discard; gl_FragColor=vec4(vC,t.a); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.parts = [];
    this.flashes = [];
    this.flashLight = new THREE.PointLight(0xffffff, 0, 6, 2);
    scene.add(this.flashLight);
  }
  setScale(h) { this.points.material.uniforms.scale.value = h * 0.9; }
  emit(n, pos, o = {}) {
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= MAX) this.parts.shift();
      const a = Math.random() * Math.PI * 2, s = (o.speed ?? 3) * (0.4 + Math.random() * 0.8);
      const up = o.up ?? 4;
      const c = new THREE.Color(o.colors ? o.colors[Math.floor(Math.random() * o.colors.length)] : (o.color || '#ffffff'));
      this.parts.push({
        x: pos.x + (Math.random() - 0.5) * (o.spread ?? 0.2), y: pos.y + (Math.random() - 0.5) * (o.spread ?? 0.2), z: pos.z + (Math.random() - 0.5) * (o.spread ?? 0.2),
        vx: Math.cos(a) * s, vy: up * (0.5 + Math.random() * 0.7), vz: Math.sin(a) * s,
        life: (o.life ?? 1.6) * (0.6 + Math.random() * 0.6), max: 0, size: (o.size ?? 0.09) * (0.6 + Math.random() * 0.8), g: o.gravity ?? 6, drag: o.drag ?? 1.5, c,
        flutter: o.flutter ?? 0, ph: Math.random() * 6,
      });
      this.parts[this.parts.length - 1].max = this.parts[this.parts.length - 1].life;
    }
  }
  confetti(pos, n = 90) { this.emit(n, pos, { colors: ['#ff4f6a', '#ffd23a', '#3ad1ff', '#6aff7a', '#b45af0', '#ffffff'], speed: 3.2, up: 6, life: 2.4, size: 0.07, gravity: 5, drag: 1.8, flutter: 1 }); }
  dust(pos) { this.emit(3, pos, { color: '#cfc6b8', speed: 0.5, up: 0.6, life: 0.6, size: 0.12, gravity: -0.4, drag: 3, spread: 0.1 }); }
  sparkle(pos, color = '#ffe27a') { this.emit(14, pos, { color, speed: 1.4, up: 2, life: 0.8, size: 0.06, gravity: 1, drag: 2 }); }
  money(pos) { this.emit(40, pos, { colors: ['#5fd35a', '#3aa84a', '#f5d23a'], speed: 2.5, up: 5, life: 2, size: 0.08, gravity: 5, flutter: 1 }); }
  flash(pos, intensity = 6) { this.flashLight.position.copy(pos); this.flashLight.intensity = intensity; this.flashT = 0.12; }
  update(dt) {
    if (this.flashT > 0) { this.flashT -= dt; this.flashLight.intensity *= Math.exp(-dt * 30); if (this.flashT <= 0) this.flashLight.intensity = 0; }
    const P = this.pos, C = this.col, S = this.size;
    let n = 0;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vz *= dr; if (p.flutter) p.vy *= Math.exp(-dt * 1.2);
      p.x += p.vx * dt + (p.flutter ? Math.sin(p.ph + p.life * 9) * dt * 0.6 : 0);
      p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02) { p.y = 0.02; p.vy = 0; p.vx *= 0.5; p.vz *= 0.5; }
    }
    for (const p of this.parts) {
      if (n >= MAX) break;
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z;
      C[n * 3] = p.c.r; C[n * 3 + 1] = p.c.g; C[n * 3 + 2] = p.c.b;
      S[n] = p.size * Math.min(1, p.life / Math.min(0.4, p.max));
      n++;
    }
    for (let i = n; i < this._lastN || 0; i++) S[i] = 0;
    this._lastN = n;
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
    g.setDrawRange(0, Math.max(n, 1));
  }
}
