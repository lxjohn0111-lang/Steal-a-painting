import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function detectQuality() {
  const params = new URLSearchParams(location.search);
  if (params.get('q')) return params.get('q');
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 4;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  if (mobile || mem <= 4 || cores <= 2) return 'low';
  return 'high';
}

export function createRenderer(container, quality = 'high') {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
  const pr = quality === 'low' ? Math.min(window.devicePixelRatio, 1) : Math.min(window.devicePixelRatio, 1.6);
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.id = 'game-canvas';
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  return { renderer, envTex };
}

export function createLights(scene, quality) {
  const hemi = new THREE.HemisphereLight(0xfff4e8, 0x6b5a52, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1de, 2.2);
  sun.position.set(6, 14, 5);
  sun.castShadow = true;
  const sz = quality === 'low' ? 1024 : 2048;
  sun.shadow.mapSize.set(sz, sz);
  const cam = sun.shadow.camera;
  cam.left = -16; cam.right = 16; cam.top = 16; cam.bottom = -16; cam.near = 1; cam.far = 40;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.45);
  fill.position.set(-6, 8, -8);
  scene.add(fill);
  return { hemi, sun, fill };
}
