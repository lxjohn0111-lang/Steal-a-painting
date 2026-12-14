import * as THREE from 'three';
import { getDecalTexture } from './factory.js';

// Procedural "painted texture" for characters: clothing regions, patterns, tie, collar,
// hi-vis vest, eyes with irises/lids, mouth expressions and blush are all computed per pixel
// from the bind-pose position -> crisp, seam-free details that follow the sculpted surface.

const VERT_PARS = /* glsl */`
attribute vec4 aReg;
attribute vec2 aReg2;
varying vec3 vRest;
varying vec4 vReg;
varying vec2 vReg2;
`;

const FRAG_PARS = /* glsl */`
varying vec3 vRest;
varying vec4 vReg;
varying vec2 vReg2;
uniform vec3 uSkin, uShirt, uShirt2, uPants, uShoe, uHair, uHat, uIris, uTie, uAcc;
uniform vec4 uStyle;  // pattern, sleeve, pantsLen, patternScale
uniform vec4 uFlags;  // tie, collar, vest, suspenders
uniform vec4 uFace;   // mouthOpen, smile, blush, lipstick
uniform vec4 uLid;    // blink, sleepy, angry, lashes
uniform vec2 uGaze;
uniform vec3 uEyeL, uEyeR, uEyeFL, uEyeFR, uMouthC;
uniform vec4 uBody;   // waistY, shoeY, scale, belt
uniform vec4 uBody2;  // neckY, eyeR, socks, skirt
uniform vec3 uTint;
uniform sampler2D uDecal;
float gRough;
float gMetal;

float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }

vec3 shirtPattern(vec3 P, float onArm){
  float sc = uBody.z;
  int pat = int(uStyle.x + 0.5);
  float ps = uStyle.w;
  float th = atan(P.x, P.z);
  vec2 uv = vec2(th * 0.34 * sc, P.y);
  if (onArm > 0.5) uv = vec2(P.z + P.x * 0.4, P.y);
  vec3 c = uShirt;
  if (pat == 1) { // vertical stripes
    float s = step(0.5, fract(uv.x / (0.075 * sc * ps)));
    c = mix(uShirt, uShirt2, s);
  } else if (pat == 2 || pat == 6) { // flowers / tropical
    vec2 g = uv / (0.15 * sc * ps);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float rnd = hash21(id);
    f += (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.25;
    float r = length(f);
    float a = atan(f.y, f.x) + rnd * 6.28;
    if (pat == 2) {
      float petal = 0.15 + 0.17 * pow(abs(cos(2.5 * a)), 0.7);
      if (rnd > 0.25 && r < petal) c = mix(uShirt2, uShirt2 * 0.75, smoothstep(petal * 0.3, petal, r));
      if (rnd > 0.25 && r < 0.06) c = uShirt2 * 0.55;
    } else {
      float leaf = 0.34 * (1.0 - abs(sin(a)) * 0.75);
      if (rnd > 0.2 && r < leaf) c = uShirt2;
      if (rnd > 0.7 && r < 0.12 + 0.05 * cos(5.0 * a)) c = uAcc;
    }
  } else if (pat == 3) { // polka dots
    vec2 g = uv / (0.07 * sc * ps);
    vec2 f = fract(g + vec2(0.5 * step(1.0, mod(floor(g.y), 2.0)), 0.0)) - 0.5;
    if (length(f) < 0.2) c = uShirt2;
  } else if (pat == 4) { // plaid
    vec2 g = uv / (0.11 * sc * ps);
    float a = step(0.6, fract(g.x)), b = step(0.6, fract(g.y));
    c = mix(uShirt, uShirt2, (a + b) * 0.45);
    float thin = step(0.92, fract(g.x * 2.0)) + step(0.92, fract(g.y * 2.0));
    c = mix(c, uAcc, min(thin, 1.0) * 0.6);
  } else if (pat == 5) { // horizontal stripes
    float s = step(0.5, fract(uv.y / (0.07 * sc * ps)));
    c = mix(uShirt, uShirt2, s);
  } else if (pat == 7) { // knit
    c *= 0.93 + 0.07 * step(0.5, fract(uv.y / 0.018));
  }
  return c;
}

void charSurface(out vec3 col){
  vec3 P = vRest;
  float sc = uBody.z;
  int mat = int(vReg2.y + 0.5);
  gRough = 0.72; gMetal = 0.0;
  col = uSkin;
  if (mat == 0) {
    float wArm = vReg.x, tArm = vReg.y, wLeg = vReg.z, tLeg = vReg.w, wHead = vReg2.x;
    if (wHead > 0.5) {
      col = uSkin;
      gRough = 0.62;
      // mouth
      vec3 m = P - uMouthC;
      if (m.z > -0.06 * sc) {
        float mx = m.x / sc, my = m.y / sc;
        float k = uFace.y * 7.0;
        float open = uFace.x;
        float w = 0.05 - open * 0.012;
        if (open > 0.05) {
          float e = (mx * mx) / (0.042 * 0.042) + pow((my + 0.012) / (0.04 * open + 0.004), 2.0);
          if (e < 1.0) { col = vec3(0.35, 0.08, 0.1); gRough = 0.5; if (my + 0.012 < -0.025 * open) col = vec3(0.85, 0.35, 0.38); }
          else if (e < 1.35) col = mix(col, vec3(0.55, 0.22, 0.2), 0.8);
        } else {
          float dc = abs(my - k * mx * mx);
          if (abs(mx) < w && dc < 0.0062) col = vec3(0.32, 0.12, 0.1);
          if (uFace.w > 0.5 && abs(mx) < w * 0.95 && dc < 0.0155) col = mix(vec3(0.78, 0.14, 0.22), vec3(0.32, 0.08, 0.1), step(dc, 0.004));
        }
      }
      // cheeks blush
      if (uFace.z > 0.0) {
        vec3 cl = vec3(0.15 * sc, uEyeL.y - 0.1 * sc, 0.0);
        float d1 = length(vec2(abs(P.x) - cl.x, P.y - cl.y) / sc);
        if (P.z > uEyeL.z - 0.1 * sc) col = mix(col, vec3(0.95, 0.45, 0.45), uFace.z * 0.4 * (1.0 - smoothstep(0.02, 0.07, d1)));
      }
    } else if (wArm > 0.5) {
      if (tArm < uStyle.y) col = shirtPattern(P, 1.0); else col = uSkin;
      if (abs(tArm - uStyle.y) < 0.015 && tArm < 0.98) col *= 0.82; // sleeve hem
      if (tArm >= uStyle.y) gRough = 0.6;
    } else if (wLeg > 0.5) {
      if (P.y < uBody.y) { col = uShoe; gRough = 0.38; if (P.y < 0.012 * sc) col = uShoe * 0.45 + 0.08; }
      else if (tLeg < uStyle.z) { col = uPants; gRough = 0.85; }
      else if (uBody2.z > 0.5 && P.y < uBody.y + 0.06 * sc) { col = vec3(0.93, 0.93, 0.9); }
      else { col = uSkin; gRough = 0.6; }
      if (uBody2.w > 0.5 && tLeg < 0.22) col = shirtPattern(P, 0.0);
    } else {
      // torso
      if (P.y < uBody.x && uBody2.w < 0.5) {
        col = uPants; gRough = 0.85;
        if (uBody.w > 0.5 && P.y > uBody.x - 0.03 * sc) { col = vec3(0.18, 0.12, 0.09); gRough = 0.45; if (P.z > 0.0 && abs(P.x) < 0.035 * sc) { col = vec3(0.85, 0.68, 0.3); gMetal = 0.8; gRough = 0.3; } }
      } else {
        col = shirtPattern(P, 0.0);
        float neckY = uBody2.x;
        // hi-vis vest
        if (uFlags.z > 0.5) {
          bool opening = P.z > 0.0 && abs(P.x) < 0.03 * sc;
          if (!opening) {
            col = uShirt2; gRough = 0.75;
            float yy = (P.y - uBody.x) / sc;
            bool strip = (yy > 0.09 && yy < 0.135) || (yy > 0.25 && yy < 0.295);
            if (yy > 0.33 && abs(abs(P.x) / sc - 0.14) < 0.025) strip = true;
            if (strip) { col = vec3(0.78, 0.8, 0.82); gRough = 0.3; gMetal = 0.35; }
            if (abs(P.x) < 0.04 * sc && P.z > 0.0) col *= 0.85;
          }
        }
        // suspenders
        if (uFlags.w > 0.5) {
          float yy = P.y - uBody.x;
          float xx = abs(P.x);
          bool strap = P.z > 0.0 ? abs(xx - 0.12 * sc) < 0.018 * sc : abs(xx - (0.03 * sc + max(0.0, (neckY - P.y)) * 0.25)) < 0.018 * sc;
          if (strap && P.y < neckY) { col = uAcc; gRough = 0.5; }
        }
        // collar
        float wHead = vReg2.x;
        if (uFlags.y > 1.5) {
          float thr = 0.3 - 0.24 * (1.0 - smoothstep(0.0, 0.13 * sc, abs(P.x))) * step(0.0, P.z);
          if (wHead > thr && !(P.z > 0.0 && abs(P.x) < 0.012 * sc)) { col = vec3(0.96, 0.96, 0.94); gRough = 0.7; if (wHead < thr + 0.04) col *= 0.85; }
        } else if (uFlags.y > 0.5) {
          if (wHead > 0.36) col *= 0.82;
        }
        // tie
        if (uFlags.x > 0.5 && P.z > 0.0) {
          float y = P.y, top = neckY + 0.005 * sc;
          float knotB = top - 0.065 * sc;
          float bottom = uBody.x + 0.1 * sc;
          float hw = 0.0;
          if (y < top && y > knotB) hw = mix(0.024, 0.034, (y - knotB) / (top - knotB)) * sc;
          else if (y <= knotB && y > bottom) {
            float t = (knotB - y) / (knotB - bottom);
            hw = mix(0.02, 0.052, t) * sc;
            float tip = bottom + 0.06 * sc;
            if (y < tip) hw *= (y - bottom) / (tip - bottom);
          }
          if (abs(P.x) < hw) {
            col = uTie; gRough = 0.55;
            if (abs(P.x) > hw - 0.006 * sc) col *= 0.75;
            if (y < knotB && y > knotB - 0.006 * sc) col *= 0.7;
            float st = step(0.5, fract((P.y * 1.0 + P.x) / (0.03 * sc)));
            col = mix(col, col * 0.88, st * 0.5);
          }
        }
      }
    }
  } else if (mat == 1) { // hair
    float n = sin(P.x * 150.0 + sin(P.z * 40.0 + P.y * 30.0) * 2.0) * 0.5 + 0.5;
    col = uHair * (0.88 + 0.16 * n);
    gRough = 0.5;
  } else if (mat == 2) {
    col = uHair * 0.6; gRough = 0.8;
  } else if (mat == 3) {
    col = uHat; gRough = 0.6;
  } else if (mat == 4 || mat == 5) {
    vec3 c = mat == 4 ? uEyeL : uEyeR;
    vec3 fw = mat == 4 ? uEyeFL : uEyeFR;
    float sideSign = mat == 4 ? 1.0 : -1.0;
    vec3 d = normalize(P - c);
    vec3 g = normalize(fw + vec3(uGaze.x, uGaze.y, 0.0));
    float ca = dot(d, g);
    col = mix(vec3(0.98, 0.97, 0.95), vec3(0.82, 0.8, 0.8), smoothstep(0.2, -0.6, dot(d, fw)));
    float irisA = 0.6;
    float ang = acos(clamp(ca, -1.0, 1.0));
    if (ang < irisA) {
      float t = ang / irisA;
      col = mix(uIris * 1.5 + 0.05, uIris * 0.6, t * t);
      float spokes = sin(atan(d.y, d.x) * 22.0) * 0.5 + 0.5;
      col *= 0.9 + 0.1 * spokes * t;
      if (t > 0.86) col = mix(col, uIris * 0.25, (t - 0.86) / 0.14);
      if (ang < 0.29) col = vec3(0.02);
    }
    vec3 hl = normalize(fw + vec3(-0.32, 0.42, 0.1));
    if (dot(d, hl) > 0.989) col = vec3(1.25);
    vec3 hl2 = normalize(fw + vec3(0.18, -0.2, 0.1));
    if (dot(d, hl2) > 0.997) col = vec3(1.1);
    gRough = 0.08;
    // eyelids
    float blink = uLid.x;
    float lid = mix(0.72, -0.25, clamp(blink + uLid.y * 0.5, 0.0, 1.0));
    lid -= uLid.z * 0.45 * (d.x * sideSign < 0.0 ? 1.0 : 0.2) * (0.6 - d.x * sideSign);
    lid += max(0.0, -uFace.x) * 0.0;
    float up = d.y;
    float lash = 0.07 + uLid.w * 0.05;
    if (up > lid) { col = uSkin * 0.95; gRough = 0.6; }
    else if (up > lid - lash && dot(d, fw) > -0.1) { col = vec3(0.12, 0.08, 0.07); gRough = 0.6; }
    float lower = -0.84 + blink * 0.2;
    if (up < lower) { col = uSkin * 0.97; gRough = 0.6; }
    if (dot(d, fw) < -0.05) { col = uSkin * 0.9; gRough = 0.6; }
  } else if (mat == 6) {
    col = uAcc; gRough = 0.32; gMetal = 0.25;
  } else if (mat == 7) {
    col = vec3(0.96, 0.95, 0.92); gRough = 0.12;
  } else if (mat == 8) {
    vec4 t = texture2D(uDecal, vReg.xy);
    if (t.a < 0.5) discard;
    col = t.rgb; gRough = 0.7;
  }
  col += uTint;
}
`;

export function createCharMaterial() {
  const uniforms = {
    uSkin: { value: new THREE.Color('#f1c9a5') },
    uShirt: { value: new THREE.Color('#f2f2f0') },
    uShirt2: { value: new THREE.Color('#d0d0d0') },
    uPants: { value: new THREE.Color('#2b3566') },
    uShoe: { value: new THREE.Color('#202022') },
    uHair: { value: new THREE.Color('#5a3a22') },
    uHat: { value: new THREE.Color('#2b3a8c') },
    uIris: { value: new THREE.Color('#6b3d1f') },
    uTie: { value: new THREE.Color('#a8282f') },
    uAcc: { value: new THREE.Color('#222222') },
    uStyle: { value: new THREE.Vector4(0, 0.38, 0.97, 1) },
    uFlags: { value: new THREE.Vector4(0, 1, 0, 0) },
    uFace: { value: new THREE.Vector4(0, 0.25, 0, 0) },
    uLid: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGaze: { value: new THREE.Vector2(0, 0) },
    uEyeL: { value: new THREE.Vector3() },
    uEyeR: { value: new THREE.Vector3() },
    uEyeFL: { value: new THREE.Vector3(0, 0, 1) },
    uEyeFR: { value: new THREE.Vector3(0, 0, 1) },
    uMouthC: { value: new THREE.Vector3() },
    uBody: { value: new THREE.Vector4(0.5, 0.115, 1, 0) },
    uBody2: { value: new THREE.Vector4(1.0, 0.08, 0, 0) },
    uTint: { value: new THREE.Color(0, 0, 0) },
    uRim: { value: new THREE.Color(0.11, 0.1, 0.13) },
    uDecal: { value: getDecalTexture() },
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.0 });
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mat.userData.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vReg = aReg; vReg2 = aReg2;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS + '\nuniform vec3 uRim;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 cc; charSurface(cc); diffuseColor.rgb = cc; }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gMetal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += uRim * fr * fr * fr * diffuseColor.rgb * 2.5; }');
  };
  mat.customProgramCacheKey = () => 'charmat-v1';
  return mat;
}
