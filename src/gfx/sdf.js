// Signed-distance-field sculpting + Surface Nets mesher.
// Every character, statue and organic prop in the game is sculpted here as ONE
// continuous smooth surface (smooth-unions of shapes), never glued-together primitives.

const { sqrt, max, min, abs } = Math;

// ---------- primitive builders: each returns f(x,y,z) -> signed distance ----------

export function sphere(c, r) {
  const [cx, cy, cz] = c;
  return (x, y, z) => {
    const dx = x - cx, dy = y - cy, dz = z - cz;
    return sqrt(dx * dx + dy * dy + dz * dz) - r;
  };
}

// rotation matrix helpers (row major 3x3) -------------------------------------------
export function rotXYZ(rx = 0, ry = 0, rz = 0) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Rz * Ry * Rx
  return [
    cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
    sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
    -sy, cy * sx, cy * cx,
  ];
}

// ellipsoid (iq approximation, good near the surface) with optional rotation
export function ellipsoid(c, r, rot) {
  const [cx, cy, cz] = c;
  const [rx, ry, rz] = r;
  const irx = 1 / rx, iry = 1 / ry, irz = 1 / rz;
  const irx2 = irx * irx, iry2 = iry * iry, irz2 = irz * irz;
  const m = rot || null;
  return (x, y, z) => {
    let dx = x - cx, dy = y - cy, dz = z - cz;
    if (m) {
      // local = R^T * d
      const lx = m[0] * dx + m[3] * dy + m[6] * dz;
      const ly = m[1] * dx + m[4] * dy + m[7] * dz;
      const lz = m[2] * dx + m[5] * dy + m[8] * dz;
      dx = lx; dy = ly; dz = lz;
    }
    const ax = dx * irx, ay = dy * iry, az = dz * irz;
    const k0 = sqrt(ax * ax + ay * ay + az * az);
    const bx = dx * irx2, by = dy * iry2, bz = dz * irz2;
    const k1 = sqrt(bx * bx + by * by + bz * bz);
    if (k1 < 1e-9) return -min(rx, ry, rz);
    return k0 * (k0 - 1) / k1;
  };
}

// round cone / tapered capsule between a and b (exact, iq)
export function roundCone(a, b, r1, r2) {
  const [ax, ay, az] = a;
  const bax = b[0] - ax, bay = b[1] - ay, baz = b[2] - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  return (x, y, z) => {
    const pax = x - ax, pay = y - ay, paz = z - az;
    const yy = pax * bax + pay * bay + paz * baz;
    const zz = yy - l2;
    const qx = pax * l2 - bax * yy, qy = pay * l2 - bay * yy, qz = paz * l2 - baz * yy;
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = yy * yy * l2;
    const z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
    return (sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
}

export function capsule(a, b, r) { return roundCone(a, b, r, r); }

// rounded box, half extents h, rounding r, optional rotation
export function roundBox(c, h, r, rot) {
  const [cx, cy, cz] = c;
  const hx = h[0] - r, hy = h[1] - r, hz = h[2] - r;
  const m = rot || null;
  return (x, y, z) => {
    let dx = x - cx, dy = y - cy, dz = z - cz;
    if (m) {
      const lx = m[0] * dx + m[3] * dy + m[6] * dz;
      const ly = m[1] * dx + m[4] * dy + m[7] * dz;
      const lz = m[2] * dx + m[5] * dy + m[8] * dz;
      dx = lx; dy = ly; dz = lz;
    }
    const qx = abs(dx) - hx, qy = abs(dy) - hy, qz = abs(dz) - hz;
    const mx = max(qx, 0), my = max(qy, 0), mz = max(qz, 0);
    return sqrt(mx * mx + my * my + mz * mz) + min(max(qx, max(qy, qz)), 0) - r;
  };
}

// torus lying in local XZ plane (axis = local Y)
export function torus(c, R, r, rot) {
  const [cx, cy, cz] = c;
  const m = rot || null;
  return (x, y, z) => {
    let dx = x - cx, dy = y - cy, dz = z - cz;
    if (m) {
      const lx = m[0] * dx + m[3] * dy + m[6] * dz;
      const ly = m[1] * dx + m[4] * dy + m[7] * dz;
      const lz = m[2] * dx + m[5] * dy + m[8] * dz;
      dx = lx; dy = ly; dz = lz;
    }
    const q = sqrt(dx * dx + dz * dz) - R;
    return sqrt(q * q + dy * dy) - r;
  };
}

// capped cylinder along local Y, rounded edges
export function cylinder(c, r, h, round = 0, rot) {
  const [cx, cy, cz] = c;
  const m = rot || null;
  return (x, y, z) => {
    let dx = x - cx, dy = y - cy, dz = z - cz;
    if (m) {
      const lx = m[0] * dx + m[3] * dy + m[6] * dz;
      const ly = m[1] * dx + m[4] * dy + m[7] * dz;
      const lz = m[2] * dx + m[5] * dy + m[8] * dz;
      dx = lx; dy = ly; dz = lz;
    }
    const dX = sqrt(dx * dx + dz * dz) - (r - round);
    const dY = abs(dy) - (h - round);
    const ox = max(dX, 0), oy = max(dY, 0);
    return min(max(dX, dY), 0) + sqrt(ox * ox + oy * oy) - round;
  };
}

// half space: keeps the side where dot(n,p) < d
export function plane(n, d) {
  const l = sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
  const nx = n[0] / l, ny = n[1] / l, nz = n[2] / l;
  return (x, y, z) => nx * x + ny * y + nz * z - d;
}

// ---------- operators ----------
export function smin(a, b, k) {
  if (k <= 0) return a < b ? a : b;
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}
export function smax(a, b, k) { return -smin(-a, -b, k); }

export function union(k, ...fs) {
  const n = fs.length;
  return (x, y, z) => {
    let d = fs[0](x, y, z);
    for (let i = 1; i < n; i++) d = smin(d, fs[i](x, y, z), k);
    return d;
  };
}
export function subtract(base, cut, k = 0) {
  return (x, y, z) => smax(base(x, y, z), -cut(x, y, z), k);
}
export function intersect(k, ...fs) {
  const n = fs.length;
  return (x, y, z) => {
    let d = fs[0](x, y, z);
    for (let i = 1; i < n; i++) d = smax(d, fs[i](x, y, z), k);
    return d;
  };
}
export function shell(f, t) { return (x, y, z) => abs(f(x, y, z)) - t; }
export function offset(f, o) { return (x, y, z) => f(x, y, z) - o; }
export function translate(f, t) { return (x, y, z) => f(x - t[0], y - t[1], z - t[2]); }
export function mirrorX(f) { return (x, y, z) => f(abs(x), y, z); }
// gentle noise displacement for organic/stone feel
export function displace(f, amp, freq) {
  return (x, y, z) => f(x, y, z) + amp * (Math.sin(x * freq) * Math.sin(y * freq * 1.13 + 1.7) * Math.sin(z * freq * 0.91 + 0.3));
}

// "scene" builder: ordered list of {f, op:'add'|'sub'|'int', k, tag}
// evaluated in order: running = op(running, f) — allows mixing blend radii.
export function build(list) {
  const n = list.length;
  const fs = list.map(e => e.f), ops = list.map(e => e.op || 'add'), ks = list.map(e => e.k ?? 0.05);
  return (x, y, z) => {
    let d = fs[0](x, y, z);
    for (let i = 1; i < n; i++) {
      const di = fs[i](x, y, z);
      const o = ops[i];
      if (o === 'add') d = smin(d, di, ks[i]);
      else if (o === 'sub') d = smax(d, -di, ks[i]);
      else d = smax(d, di, ks[i]);
    }
    return d;
  };
}

// ---------- Surface Nets ----------
const CORNERS = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const EDGES = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

/**
 * Mesh an SDF with surface nets. Returns {positions, normals, indices}.
 * f: sdf; bmin/bmax: bounds; h: cell size.
 */
export function meshSDF(f, bmin, bmax, h, opts = {}) {
  const refine = opts.refine ?? 2;
  const nx = Math.ceil((bmax[0] - bmin[0]) / h) + 2;
  const ny = Math.ceil((bmax[1] - bmin[1]) / h) + 2;
  const nz = Math.ceil((bmax[2] - bmin[2]) / h) + 2;
  const ox = bmin[0] - h * 0.5, oy = bmin[1] - h * 0.5, oz = bmin[2] - h * 0.5;
  const nxy = nx * ny;
  const vals = new Float32Array(nx * ny * nz);

  // coarse culling: evaluate on a coarse grid first, skip blocks that are clearly far from the surface
  const B = 4;
  const bx = Math.ceil(nx / B), by = Math.ceil(ny / B), bz = Math.ceil(nz / B);
  const blockR = h * B * 0.8661 * 1.05; // half diagonal of a block (+ margin)
  let idx;
  for (let kb = 0; kb < bz; kb++) for (let jb = 0; jb < by; jb++) for (let ib = 0; ib < bx; ib++) {
    const i0 = ib * B, j0 = jb * B, k0 = kb * B;
    const i1 = Math.min(i0 + B, nx), j1 = Math.min(j0 + B, ny), k1 = Math.min(k0 + B, nz);
    const cxp = ox + (i0 + (i1 - i0 - 1) * 0.5) * h;
    const cyp = oy + (j0 + (j1 - j0 - 1) * 0.5) * h;
    const czp = oz + (k0 + (k1 - k0 - 1) * 0.5) * h;
    const dc = f(cxp, cyp, czp);
    if (dc > blockR * 1.2 || dc < -blockR * 1.2) {
      // the iq ellipsoid & smooth-min are not exact distances; give a generous margin
      for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) {
        idx = i0 + nx * (j + ny * k);
        for (let i = i0; i < i1; i++) vals[idx++] = dc;
      }
      continue;
    }
    for (let k = k0; k < k1; k++) {
      const z = oz + k * h;
      for (let j = j0; j < j1; j++) {
        const y = oy + j * h;
        idx = i0 + nx * (j + ny * k);
        for (let i = i0; i < i1; i++) vals[idx++] = f(ox + i * h, y, z);
      }
    }
  }

  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cellVert = new Int32Array(cx * cy * cz).fill(-1);
  const pos = [];
  const cornerOff = CORNERS.map(c => c[0] + nx * (c[1] + ny * c[2]));
  const cv = new Float32Array(8);
  const eps = h * 0.3;
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const g = i + nx * (j + ny * k);
    let mask = 0;
    for (let c = 0; c < 8; c++) { const v = vals[g + cornerOff[c]]; cv[c] = v; if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (let e = 0; e < 12; e++) {
      const a = EDGES[e][0], b = EDGES[e][1];
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      const A = CORNERS[a], Bc = CORNERS[b];
      sx += A[0] + (Bc[0] - A[0]) * t;
      sy += A[1] + (Bc[1] - A[1]) * t;
      sz += A[2] + (Bc[2] - A[2]) * t;
      cnt++;
    }
    let px = ox + (i + sx / cnt) * h, py = oy + (j + sy / cnt) * h, pz = oz + (k + sz / cnt) * h;
    // project onto the true surface (Newton steps), clamped to stay near the cell
    const px0 = px, py0 = py, pz0 = pz;
    for (let it = 0; it < refine; it++) {
      const d = f(px, py, pz);
      const gx = f(px + eps, py, pz) - f(px - eps, py, pz);
      const gy = f(px, py + eps, pz) - f(px, py - eps, pz);
      const gz = f(px, py, pz + eps) - f(px, py, pz - eps);
      const gl2 = (gx * gx + gy * gy + gz * gz) / (4 * eps * eps);
      if (gl2 < 1e-8) break;
      const s = d / gl2 / (2 * eps);
      px -= gx * s; py -= gy * s; pz -= gz * s;
    }
    const mdx = px - px0, mdy = py - py0, mdz = pz - pz0;
    const md = sqrt(mdx * mdx + mdy * mdy + mdz * mdz);
    if (md > h * 0.9) { const s = h * 0.9 / md; px = px0 + mdx * s; py = py0 + mdy * s; pz = pz0 + mdz * s; }
    cellVert[i + cx * (j + cy * k)] = pos.length / 3;
    pos.push(px, py, pz);
  }

  const nv = pos.length / 3;
  const positions = new Float32Array(pos);
  const normals = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    const px = positions[v * 3], py = positions[v * 3 + 1], pz = positions[v * 3 + 2];
    let gx = f(px + eps, py, pz) - f(px - eps, py, pz);
    let gy = f(px, py + eps, pz) - f(px, py - eps, pz);
    let gz = f(px, py, pz + eps) - f(px, py, pz - eps);
    const l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
    normals[v * 3] = gx / l; normals[v * 3 + 1] = gy / l; normals[v * 3 + 2] = gz / l;
  }

  const ind = [];
  const cvIdx = (i, j, k) => cellVert[i + cx * (j + cy * k)];
  const pushQuad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    tri(a, b, c); tri(a, c, d);
  };
  const tri = (a, b, c) => {
    // orient using the field gradient so winding is always outward
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const e1x = positions[b * 3] - ax, e1y = positions[b * 3 + 1] - ay, e1z = positions[b * 3 + 2] - az;
    const e2x = positions[c * 3] - ax, e2y = positions[c * 3 + 1] - ay, e2z = positions[c * 3 + 2] - az;
    const fnx = e1y * e2z - e1z * e2y, fny = e1z * e2x - e1x * e2z, fnz = e1x * e2y - e1y * e2x;
    const snx = normals[a * 3] + normals[b * 3] + normals[c * 3];
    const sny = normals[a * 3 + 1] + normals[b * 3 + 1] + normals[c * 3 + 1];
    const snz = normals[a * 3 + 2] + normals[b * 3 + 2] + normals[c * 3 + 2];
    if (fnx * snx + fny * sny + fnz * snz >= 0) ind.push(a, b, c); else ind.push(a, c, b);
  };
  for (let k = 1; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 0; i < cx; i++) {
    // x-edge from grid (i,j,k) to (i+1,j,k)
    const g = i + nx * (j + ny * k);
    if ((vals[g] < 0) === (vals[g + 1] < 0)) continue;
    pushQuad(cvIdx(i, j - 1, k - 1), cvIdx(i, j, k - 1), cvIdx(i, j, k), cvIdx(i, j - 1, k));
  }
  for (let k = 1; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 1; i < cx; i++) {
    const g = i + nx * (j + ny * k);
    if ((vals[g] < 0) === (vals[g + nx] < 0)) continue;
    pushQuad(cvIdx(i - 1, j, k - 1), cvIdx(i, j, k - 1), cvIdx(i, j, k), cvIdx(i - 1, j, k));
  }
  for (let k = 0; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 1; i < cx; i++) {
    const g = i + nx * (j + ny * k);
    if ((vals[g] < 0) === (vals[g + nxy] < 0)) continue;
    pushQuad(cvIdx(i - 1, j - 1, k), cvIdx(i, j - 1, k), cvIdx(i, j, k), cvIdx(i - 1, j, k));
  }
  const indices = nv < 65535 ? new Uint16Array(ind) : new Uint32Array(ind);
  return { positions, normals, indices, count: nv };
}

// Find the surface point along a ray (sphere tracing). Used to seat eyes, brows, decals.
export function raySurface(f, origin, dir, maxDist = 2) {
  let t = 0;
  for (let i = 0; i < 128; i++) {
    const x = origin[0] + dir[0] * t, y = origin[1] + dir[1] * t, z = origin[2] + dir[2] * t;
    const d = f(x, y, z);
    if (abs(d) < 1e-4) break;
    t += d * 0.8;
    if (t > maxDist || t < -maxDist) break;
  }
  return [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
}

export function gradient(f, x, y, z, e = 0.002) {
  const gx = f(x + e, y, z) - f(x - e, y, z);
  const gy = f(x, y + e, z) - f(x, y - e, z);
  const gz = f(x, y, z + e) - f(x, y, z - e);
  const l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
  return [gx / l, gy / l, gz / l];
}
