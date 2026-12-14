import * as THREE from 'three';
import * as P from '../world/props.js';
import { makeTexture, colorMat } from '../gfx/textures.js';
import { Character } from '../chars/character.js';
import { lookFromOutfit } from '../chars/looks.js';
import { renderPainting, PAINTING_BY_ID, RARITY } from '../world/paintings.js';
import { save, MASTERPIECES } from './progress.js';

// The thief's hideout: your stolen masterpieces hang on the walls (always-visible pride).
export class Lair {
  constructor(renderer) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1c1712');
    this.scene.fog = new THREE.Fog('#1c1712', 12, 22);
    const hemi = new THREE.HemisphereLight(0xffe8cc, 0x3a2a22, 1.2); this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe2b8, 1.8); key.position.set(3, 6, 5); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -6; key.shadow.normalBias = 0.03;
    this.scene.add(key);
    const lamp = new THREE.PointLight(0xffb870, 8, 9, 1.6); lamp.position.set(-2.4, 2.6, 1); this.scene.add(lamp);
    this.camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 60);
    this.t = 0;
    // room
    const floorT = makeTexture('planks', { color: '#8a5a32' }); floorT.repeat.set(3, 3);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.75 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.scene.add(floor);
    const brick = makeTexture('brick', { color: '#7a3e2c' }); brick.repeat.set(4, 1.6);
    const wm = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.6), wm); back.position.set(0, 2.3, -4); back.receiveShadow = true; this.scene.add(back);
    const side = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.6), wm); side.position.set(-5.5, 2.3, 1); side.rotation.y = Math.PI / 2; this.scene.add(side);
    const side2 = side.clone(); side2.position.x = 5.5; side2.rotation.y = -Math.PI / 2; this.scene.add(side2);
    // rug, couch, desk with plans, crates
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.9, 40), colorMat('#7a1f2a', 0.95)); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.01, 0.6); rug.receiveShadow = true; this.scene.add(rug);
    const couch = P.bench('red', 2.3); couch.scale.set(1, 1.5, 1.4); couch.position.set(-2.6, 0, -2.6); this.scene.add(couch);
    const desk = P.desk(1.6, 0.8); desk.position.set(2.8, 0, -2.8); this.scene.add(desk);
    const lampObj = P.plant(0); lampObj.position.set(4.6, 0, -3.4); this.scene.add(lampObj);
    for (const [x, z, s] of [[4.4, 1.6, 0.8], [4.6, 2.6, 0.6], [3.7, 2.3, 0.5]]) { const c = P.crate(s); c.position.set(x, 0, z); c.rotation.y = x; this.scene.add(c); }
    const easel = P.easel(true); easel.position.set(-3.8, 0, 0.6); easel.rotation.y = 0.9; this.scene.add(easel);
    const sign = P.infoSign('THE LAIR\nNO COPS ALLOWED', '#2a1a12'); sign.position.set(0, 3.7, -3.95); sign.scale.setScalar(1.1); this.scene.add(sign);
    this.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.wall = new THREE.Group(); this.scene.add(this.wall);
    this.renderer = renderer;
    this.player = null;
    this.setOutfit(save.outfit);
    this.refreshWall();
  }
  setOutfit(id) {
    if (this.player) { this.scene.remove(this.player.group); this.player.material.dispose(); }
    this.player = new Character(lookFromOutfit(id));
    this.player.group.position.set(0.6, 0, 0.7);
    this.player.group.rotation.y = -0.25;
    this.scene.add(this.player.group);
    this.player.setAction('cheer'); this.player.face = 'happy';
    this.cheerT = 1.4;
  }
  refreshWall() {
    while (this.wall.children.length) this.wall.remove(this.wall.children[0]);
    const owned = MASTERPIECES.filter(p => save.col[p.id]).sort((a, b) => (save.col[b.id].value || 0) - (save.col[a.id].value || 0));
    // most visible spots first (the menu panel covers the left half of the screen)
    const slots = [[1.4, 2.3, -3.98, 0], [3.9, 2.1, -3.98, 0], [-1.8, 2.3, -3.98, 0], [5.48, 2.2, -1.2, -Math.PI / 2], [5.48, 2.2, 1.6, -Math.PI / 2], [-4.2, 2.1, -3.98, 0], [-5.48, 2.2, -1.5, Math.PI / 2], [-5.48, 2.2, 1.8, Math.PI / 2]];
    slots.forEach((s, i) => {
      const p = owned[i];
      let tex, w = 1.0, h = 1.25, style = 'ornate';
      if (p) {
        const c = renderPainting(p.id);
        tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
        if (p.a === 'l') { w = 1.3; h = 1.04; }
        if (p.tier === 2) style = 'modern';
      } else {
        const c = document.createElement('canvas'); c.width = 64; c.height = 80;
        const g = c.getContext('2d'); g.fillStyle = '#2a2420'; g.fillRect(0, 0, 64, 80); g.fillStyle = '#5a4a3a'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('?', 32, 56);
        tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      }
      const fp = P.framedPainting(tex, w, h, style);
      fp.group.position.set(s[0], s[1], s[2]); fp.group.rotation.y = s[3];
      if (p) { const pl = P.pictureLight(w); pl.position.set(0, h / 2 + 0.2, 0.02); fp.group.add(pl); }
      this.wall.add(fp.group);
    });
  }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  update(dt) {
    this.t += dt;
    const a = Math.sin(this.t * 0.12) * 0.35 - 0.15;
    // keep the character on the right-centre; the menu sits on the left
    this.camera.position.set(Math.sin(a) * 5.4 - 1.2, 2.0 + Math.sin(this.t * 0.2) * 0.1, Math.cos(a) * 5.4 + 0.6);
    this.camera.lookAt(-0.9, 1.15, -0.6);
    if (this.cheerT > 0) { this.cheerT -= dt; if (this.cheerT <= 0) { this.player.setAction(null); this.player.face = 'smug'; } }
    if (Math.random() < dt * 0.08) { this.player.setAction(['cheer', 'dance', 'wave', 'think'][Math.floor(Math.random() * 4)]); this.cheerT = 2.5; }
    this.player.update(dt);
  }
  dispose() {
    this.scene.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    this.player.material.dispose();
  }
}

export { RARITY, PAINTING_BY_ID };
