// SDF sculpting kit. A Sculpt is a list of parts; each part is a small signed-distance scene with its own colour,
// meshed separately so colour regions stay crisp where shapes intersect. Runs at build time only.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

const D2R = Math.PI / 180;
export const MATS = ['none', 'cloth', 'leather', 'metal', 'wood', 'skin', 'hair', 'stone', 'chitin', 'fish', 'plaster', 'rope', 'leaf', 'ice', 'coral', 'paper'];
// colours used across the sculpts and what they are made of; a part's own `mat` wins
const AM = { wood: '#9a6238 #6b4230 #b8723f #7d4a33 #b26a3e #a8643c #8a5638 #c98f55 #9a5a36 #9a6240 #7f4f3a #b56a3c #7c4430 #8c6a5c #7a5248 #7a4a35 #c98743 #c98f55 #a5613a', metal: '#58678a #5b6a86 #e6b04a #e6b552 #d8a84a #dca548 #d27843 #53617d #48566f #46526b #59698a #5a657f #8fa0bd #c3cde0 #d4deee #f0c04c #f4c553 #5f6a80 #3b4660 #5a6b88 #8d9cb8 #cfe3f5', rope: '#e2cc9c #c8b18a #cbb58a #d8c49a', stone: '#a99bb0 #8b7f98 #b3a3a4 #d9cdb8 #8a6a7c #a48ca8 #6f7f86 #8aa0c8', leather: '#7b4630 #7b4a35 #8a5038 #93573a #74452f #6b4334 #59382f #4b3431 #6b3f30', cloth: '#ffffff' };
const AUTO_MAT = {}; for (const k in AM) if (k !== 'cloth') for (const h of AM[k].split(' ')) AUTO_MAT[h] = k;
export const SIDES = [[1, 'L'], [-1, 'R']];
export const hex = (h) => {
  if (Array.isArray(h)) return h;
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
};
export const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function rotInv(rot) { // inverse (transpose) of Rz*Ry*Rx given degrees
  if (!rot) return null;
  const [x, y, z] = rot.map((v) => v * D2R);
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  const m = [cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz,
    cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz,
    -sy, sx * cy, cx * cy];
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}
const len = Math.hypot;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function sdPoly(poly, px, py) {
  const n = poly.length;
  let d = (px - poly[0][0]) ** 2 + (py - poly[0][1]) ** 2, s = 1;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const vi = poly[i], vj = poly[j];
    const ex = vj[0] - vi[0], ey = vj[1] - vi[1], wx = px - vi[0], wy = py - vi[1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    const bx = wx - ex * t, by = wy - ey * t;
    const q = bx * bx + by * by;
    if (q < d) d = q;
    const c1 = py >= vi[1], c2 = py < vj[1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

// Value noise used for surface wobble and colour variation.
const PERM = new Uint8Array(512);
{ let s = 1337; const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
export function noise3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let fx = x - X, fy = y - Y, fz = z - Z;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const h = (i, j, k) => PERM[PERM[PERM[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)] / 255;
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(0, 0, 0), h(1, 0, 0), fx), l(h(0, 1, 0), h(1, 1, 0), fx), fy),
    l(l(h(0, 0, 1), h(1, 0, 1), fx), l(h(0, 1, 1), h(1, 1, 1), fx), fy), fz) * 2 - 1;
}
export const fbm3 = (x, y, z, o = 3) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise3(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; };
export const hash2 = (x, y) => PERM[PERM[x & 255] + (y & 255)] / 255;

class Part {
  constructor(sculpt, col, o) {
    this.s = sculpt; this.prims = [];
    this.o = { bone: 'root', k: 0, em: 0, gl: 0.15, tint: 0, ol: 1, sw: 0, ...o };
    const m = this.o.mat || (this.o.em > 0.4 ? 'none' : typeof col === 'string' && AUTO_MAT[col]) || sculpt.o.mat || 'none'; this.mat = MATS.indexOf(m); if (this.mat < 0) throw new Error('material ' + m); this.me = this.o.me ?? (m === 'metal' ? 1 : 0); this.rough = this.o.ro ?? (m === 'metal' ? Math.max(0.2, 0.62 - this.o.gl * 0.42) : Math.max(0.08, 0.92 - this.o.gl * 0.62));
    this.col = hex(col);
  }
  _add(kind, c, R, f, o = {}) {
    const b = this.s.boneIndex(o.bone ?? this.o.bone);
    const m = rotInv(o.rot);
    let g = f;
    const cx = c[0], cy = c[1], cz = c[2];
    g = m
      ? (x, y, z) => { x -= cx; y -= cy; z -= cz; return f(m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z); }
      : (x, y, z) => f(x - cx, y - cy, z - cz);
    let bc = c, bR = R;
    if (o.rep) { // radial repetition around a y/x/z axis through rep.c
      const { n, axis = 'y', c: rc = [0, 0, 0] } = o.rep, inner = g, st = 2 * Math.PI / n;
      const ax = axis === 'y' ? [0, 2] : axis === 'x' ? [1, 2] : [0, 1];
      const rad0 = len(c[ax[0]] - rc[ax[0]], c[ax[1]] - rc[ax[1]]), off = o.rep.at ?? (rad0 > 1e-6 ? Math.atan2(c[ax[1]] - rc[ax[1]], c[ax[0]] - rc[ax[0]]) : 0);
      g = (x, y, z) => {
        const q = [x, y, z]; const u = q[ax[0]] - rc[ax[0]], v = q[ax[1]] - rc[ax[1]];
        const r = len(u, v); let a = Math.atan2(v, u) - off; a -= Math.round(a / st) * st; a += off;
        q[ax[0]] = rc[ax[0]] + r * Math.cos(a); q[ax[1]] = rc[ax[1]] + r * Math.sin(a);
        return inner(q[0], q[1], q[2]);
      };
      const third = 3 - ax[0] - ax[1];
      const rad = len(c[ax[0]] - rc[ax[0]], c[ax[1]] - rc[ax[1]]);
      bc = [...rc]; bc[third] = c[third]; bR = R + rad;
    }
    if (o.mx) { const inner = g; g = (x, y, z) => inner(Math.abs(x), y, z); bR = R + Math.abs(c[0]); bc = [0, c[1], c[2]]; }
    this.prims.push({ kind, f: g, c: bc, R: bR, k: o.k ?? this.o.k, op: o.op || 'add', b,
      th: o.th ?? 1e9, col: o.col ? hex(o.col) : null, soft: o.soft ?? 0.02, key: [kind, c, R, o] });
    return this;
  }
  sph(c, r, o) { return this._add('sph', c, r, (x, y, z) => len(x, y, z) - r, o); }
  ell(c, r, o) {
    const [a, b, d] = r, R = Math.max(a, b, d), m = Math.min(a, b, d);
    return this._add('ell', c, R, (x, y, z) => {
      const k0 = len(x / a, y / b, z / d), k1 = len(x / (a * a), y / (b * b), z / (d * d));
      return k1 < 1e-9 ? -m : k0 * (k0 - 1) / k1;
    }, { ...o, rk: r, th: m * 2 });
  }
  box(c, h, r = 0.01, o) {
    const [a, b, d] = [h[0] - r, h[1] - r, h[2] - r];
    return this._add('box', c, len(...h), (x, y, z) => {
      const qx = Math.abs(x) - a, qy = Math.abs(y) - b, qz = Math.abs(z) - d;
      return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
    }, { ...o, rk: [h, r], th: Math.min(...h) * 2 });
  }
  cap(a, b, r1, r2 = r1, o) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz || 1e-9;
    const mid = [0, 1, 2].map((i) => (a[i] + b[i]) / 2), hx = bx / 2, hy = by / 2, hz = bz / 2;
    return this._add('cap', mid, Math.sqrt(l2) / 2 + Math.max(r1, r2), (x, y, z) => {
      const px = x + hx, py = y + hy, pz = z + hz, t = clamp((px * bx + py * by + pz * bz) / l2, 0, 1);
      return len(px - bx * t, py - by * t, pz - bz * t) - (r1 + (r2 - r1) * t);
    }, { ...o, rot: undefined, rk: [a, b, r1, r2], th: Math.max(r1, r2) * 1.6 });
  }
  // capped cone / cylinder between two points with rounded rims
  con(a, b, ra, rb = ra, r = 0.01, o) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = len(bx, by, bz) || 1e-6;
    const ux = bx / L, uy = by / L, uz = bz / L, h = L / 2;
    const mid = [0, 1, 2].map((i) => (a[i] + b[i]) / 2);
    const r1 = Math.max(ra - r, 1e-4), r2 = Math.max(rb - r, 1e-4), hh = Math.max(h - r, 1e-4), k2x = r2 - r1, k2y = 2 * hh, kk = k2x * k2x + k2y * k2y;
    return this._add('con', mid, len(h, Math.max(ra, rb)), (x, y, z) => {
      const py = x * ux + y * uy + z * uz, px = Math.sqrt(Math.max(0, x * x + y * y + z * z - py * py));
      const cax = px - Math.min(px, py < 0 ? r1 : r2), cay = Math.abs(py) - hh;
      const t = clamp(((r2 - px) * k2x + (hh - py) * k2y) / kk, 0, 1);
      const cbx = px - r2 + k2x * t, cby = py - hh + k2y * t;
      const s = cbx < 0 && cay < 0 ? -1 : 1;
      return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby)) - r;
    }, { ...o, rot: undefined, rk: [a, b, ra, rb, r], th: Math.min(2 * h, Math.max(ra, rb) * 1.6) });
  }
  tor(c, R, r, o) { return this._add('tor', c, R + r, (x, y, z) => len(len(x, z) - R, y) - r, { ...o, rk: [R, r], th: r * 2 }); }
  // tube through points (Catmull-Rom), radius from r1 to r2 (or a function of t)
  tube(pts, r1, r2 = r1, o = {}) {
    const n = o.seg || Math.max(6, pts.length * 5), P = [];
    const at = (i) => pts[clamp(i, 0, pts.length - 1)];
    for (let i = 0; i <= n; i++) {
      const u = i / n * (pts.length - 1), j = Math.min(Math.floor(u), pts.length - 2), t = u - j;
      const [p0, p1, p2, p3] = [at(j - 1), at(j), at(j + 1), at(j + 2)];
      P.push([0, 1, 2].map((q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t * t + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t * t * t)));
    }
    const rf = typeof r1 === 'function' ? r1 : (t) => r1 + (r2 - r1) * t;
    const rs = P.map((_, i) => rf(i / n));
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    P.forEach((p, i) => { for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], p[q] - rs[i]); hi[q] = Math.max(hi[q], p[q] + rs[i]); } });
    const c = lo.map((v, i) => (v + hi[i]) / 2), R = len(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
    const Q = P.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
    return this._add('tube', c, R, (x, y, z) => {
      let d = 1e9;
      for (let i = 0; i < n; i++) {
        const a = Q[i], b = Q[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
        const px = x - a[0], py = y - a[1], pz = z - a[2];
        const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1e-9), 0, 1);
        const e = len(px - bx * t, py - by * t, pz - bz * t) - (rs[i] + (rs[i + 1] - rs[i]) * t);
        if (e < d) d = e;
      }
      return d;
    }, { ...o, rot: undefined, rk: [pts, rs], th: Math.max(...rs) * 1.6 });
  }
  // extruded 2D polygon (x,y), depth along z
  ext(c, poly, hz, r = 0.008, o) {
    const R = len(Math.max(...poly.map((p) => len(p[0], p[1]))), hz);
    return this._add('ext', c, R, (x, y, z) => {
      const d = sdPoly(poly, x, y) + r, w = Math.abs(z) - hz + r;
      return Math.min(Math.max(d, w), 0) + len(Math.max(d, 0), Math.max(w, 0)) - r;
    }, { ...o, rk: [poly, hz, r], th: hz * 2 });
  }
  // lathe: polygon in (radius, y) spun round y
  lat(c, poly, r = 0.004, o) {
    const R = Math.max(...poly.map((p) => len(p[0], p[1])));
    return this._add('lat', c, R, (x, y, z) => sdPoly(poly, len(x, z), y) - r, { ...o, rk: [poly, r] });
  }
  fn(c, R, f, o) { return this._add('fn', c, R, f, { ...o, rk: f.toString() }); }

  // ready-made triangles (leaves, shingles): {P,N,C,I,A,S} flat arrays, second set for the distance
  raw(m, lod) { (this.raws ||= []).push(m); if (lod) (this.rawl ||= []).push(lod); return this; }

  dist(x, y, z) {
    let d = 1e9;
    for (const p of this.prims) {
      if (p.op === 'paint') continue;
      const lb = len(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R;
      if (p.op === 'add') {
        if (lb > d + p.k) continue;
        const e = p.f(x, y, z);
        if (p.k > 0) { const h = Math.max(p.k - Math.abs(d - e), 0) / p.k; d = Math.min(d, e) - h * h * p.k * 0.25; } else if (e < d) d = e;
      } else if (p.op === 'sub') {
        if (lb > p.k - d + 1e-3 && lb > 0) continue;
        const e = -p.f(x, y, z);
        if (p.k > 0) { const h = Math.max(p.k - Math.abs(d - e), 0) / p.k; d = Math.max(d, e) + h * h * p.k * 0.25; } else if (e > d) d = e;
      } else if (p.op === 'int') { const e = p.f(x, y, z); d = Math.max(d, e); }
    }
    return this.o.disp ? d + this.o.disp(x, y, z) : d;
  }
  bounds() {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of this.prims) if (p.op === 'add') for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.c[i] - p.R - p.k * 0.3); hi[i] = Math.max(hi[i], p.c[i] + p.R + p.k * 0.3); }
    return [lo, hi];
  }
}

export class Sculpt {
  constructor(name, o = {}) { this.name = name; this.o = { size: 1, ground: true, detail: 1, ...o }; this.bones = [{ name: 'root', parent: -1, pos: [0, 0, 0] }]; this.parts = []; this.pts = {}; }
  bone(name, parent, pos) { this.bones.push({ name, parent: this.boneIndex(parent), pos }); return this; }
  boneIndex(n) { if (typeof n === 'number') return n; const i = this.bones.findIndex((b) => b.name === n); if (i < 0) throw new Error(`${this.name}: no bone ${n}`); return i; }
  part(col, o) { const p = new Part(this, col, o || {}); this.parts.push(p); return p; }
  point(name, bone, pos) { this.pts[name] = [this.boneIndex(bone), ...pos]; return this; }
  key() { return JSON.stringify([this.name, this.o, this.bones, this.parts.map((p) => [p.col, p.mat, p.me, p.rough, p.o, p.raws ? [p.raws.map((m) => [m.P.length, m.k]), (p.rawl || []).map((m) => [m.P.length, m.k])] : 0, p.prims.map((q) => [q.key, q.k, q.op, q.b, q.col])])], (k, v) => typeof v === 'function' ? v.toString() + (v.k || '') : v); }
}

// Surface nets over a sparse block grid, then Newton-project vertices to the surface.
export function meshField(dist, lo, hi, h, o = {}) {
  lo = lo.map((v) => v - h * 2); const n = [0, 1, 2].map((i) => Math.ceil((hi[i] + h * 2 - lo[i]) / h) + 1);
  const [nx, ny, nz] = n, sx = 1, sy = nx, sz = nx * ny;
  const g = new Float32Array(nx * ny * nz).fill(1e3);
  const B = 6, safety = o.safety || 1.6;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const ex = Math.min(bx + B, nx), ey = Math.min(by + B, ny), ez = Math.min(bz + B, nz);
    const d = dist(lo[0] + (bx + ex - 1) / 2 * h, lo[1] + (by + ey - 1) / 2 * h, lo[2] + (bz + ez - 1) / 2 * h);
    const far = o.skip ? o.skip(lo[0] + bx * h, lo[1] + by * h, lo[2] + bz * h, lo[0] + ex * h, lo[1] + ey * h, lo[2] + ez * h) : Math.abs(d) > B * h * 0.87 * safety + h;
    for (let z = bz; z < ez; z++) for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++)
      g[x + y * sy + z * sz] = far ? d : dist(lo[0] + x * h, lo[1] + y * h, lo[2] + z * h);
  }
  const vi = new Int32Array(nx * ny * nz).fill(-1), P = [];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const i = x + y * sy + z * sz; let m = 0;
    const c = [g[i], g[i + 1], g[i + sy], g[i + sy + 1], g[i + sz], g[i + sz + 1], g[i + sz + sy], g[i + sz + sy + 1]];
    for (let q = 0; q < 8; q++) if (c[q] < 0) m |= 1 << q;
    if (m === 0 || m === 255) continue;
    let ax = 0, ay = 0, az = 0, cnt = 0;
    const E = EDGES;
    for (let e = 0; e < 24; e += 2) {
      const a = E[e], b = E[e + 1]; if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      ax += (a & 1) + ((b & 1) - (a & 1)) * t; ay += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; az += (a >> 2) + ((b >> 2) - (a >> 2)) * t; cnt++;
    }
    let px = lo[0] + (x + ax / cnt) * h, py = lo[1] + (y + ay / cnt) * h, pz = lo[2] + (z + az / cnt) * h;
    if (o.project !== false) for (let it = 0; it < 2; it++) {
      const e = h * 0.25, d = dist(px, py, pz);
      const gx = (dist(px + e, py, pz) - d) / e, gy = (dist(px, py + e, pz) - d) / e, gz = (dist(px, py, pz + e) - d) / e;
      const g2 = gx * gx + gy * gy + gz * gz; if (g2 < 0.05) break;
      const s = clamp(d / g2, -h * 0.5, h * 0.5); px -= gx * s; py -= gy * s; pz -= gz * s;
    }
    vi[i] = P.length / 3; P.push(px, py, pz);
  }
  const I = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const L = (p, q) => (P[p * 3] - P[q * 3]) ** 2 + (P[p * 3 + 1] - P[q * 3 + 1]) ** 2 + (P[p * 3 + 2] - P[q * 3 + 2]) ** 2;
    if (flip) [b, d] = [d, b];
    if (L(a, c) <= L(b, d)) I.push(a, b, c, a, c, d); else I.push(a, b, d, b, c, d);
  };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = x + y * sy + z * sz, s = g[i] < 0;
    if (s !== (g[i + sx] < 0)) quad(vi[i - sy - sz], vi[i - sz], vi[i], vi[i - sy], !s);
    if (s !== (g[i + sy] < 0)) quad(vi[i - sx - sz], vi[i - sx], vi[i], vi[i - sz], !s);
    if (s !== (g[i + sz] < 0)) quad(vi[i - sx - sy], vi[i - sy], vi[i], vi[i - sx], !s);
  }
  return { P: new Float32Array(P), I: new Uint32Array(I) };
}
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];

export function gradAt(dist, x, y, z, e) {
  const gx = dist(x + e, y, z) - dist(x - e, y, z), gy = dist(x, y + e, z) - dist(x, y - e, z), gz = dist(x, y, z + e) - dist(x, y, z - e);
  const l = len(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l];
}

const DIRS = []; for (let i = 0; i < 18; i++) { const u = (i + 0.5) / 18, a = i * 2.399963, r = Math.sqrt(u); DIRS.push([r * Math.cos(a), Math.sqrt(1 - u), r * Math.sin(a)]); }
export function aoAt(dist, x, y, z, n, S, strength = 1) {
  const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let tx = up[1] * n[2] - up[2] * n[1], ty = up[2] * n[0] - up[0] * n[2], tz = up[0] * n[1] - up[1] * n[0]; const l = len(tx, ty, tz); tx /= l; ty /= l; tz /= l;
  const bx = n[1] * tz - n[2] * ty, by = n[2] * tx - n[0] * tz, bz = n[0] * ty - n[1] * tx;
  let occ = 0;
  for (const d of DIRS) {
    const dx = tx * d[0] + n[0] * d[1] + bx * d[2], dy = ty * d[0] + n[1] * d[1] + by * d[2], dz = tz * d[0] + n[2] * d[1] + bz * d[2];
    let o = 0;
    for (const t of [0.05, 0.12, 0.24, 0.42]) { const s = t * S; const q = dist(x + n[0] * S * 0.012 + dx * s, y + n[1] * S * 0.012 + dy * s, z + n[2] * S * 0.012 + dz * s); o = Math.max(o, clamp(1 - q / (s * 0.45), 0, 1) * (1 - t * 1.3)); }
    occ += o;
  }
  return clamp(1 - occ / DIRS.length * 1.25 * strength, 0.12, 1);
}

export async function ready() { await MeshoptSimplifier.ready; await MeshoptEncoder.ready; }

export function simplify(P, I, attrs, stride, weights, err, target = 0, flags = ['ErrorAbsolute', 'Prune']) {
  const [J] = attrs ? MeshoptSimplifier.simplifyWithAttributes(I, P, 3, attrs, stride, weights, null, target, err, flags)
    : MeshoptSimplifier.simplify(I, P, 3, target, err, flags);
  return J;
}
export function compact(I, nv) { // vertex-cache optimise and drop unused vertices; returns [indices, remap(old->new), count]
  const J = new Uint32Array(I); const [remap, count] = MeshoptEncoder.reorderMesh(J, true, true); return [J, remap, count];
}

// Dyes. A figure may name the colours that can be dyed: { a: main cloth, b: second cloth, c: trim, g: glow }, each a list of its hex colours with the
// one the dye is measured against first. Every vertex then knows which slot it belongs to (0 none, 1 to 4), by the nearest colour its part is painted with.
const SLOT = { a: 1, b: 2, c: 3, g: 4 }, near = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
function dyer(s, p) {
  const dy = s.o.dye; if (!dy) return null; if (p.o.dye !== undefined) { const k = SLOT[p.o.dye] || 0; return () => k; }
  const all = Object.keys(dy).flatMap((k) => dy[k].map((h) => [hex(h), SLOT[k]])), slot = (c) => all.find(([h]) => near(h, c) < 1e-5)?.[1] || 0; if (p.o.em > 0.4 && slot(p.col) === 4) return () => 4;
  const L = [p.col, ...p.prims.filter((q) => q.col).map((q) => q.col)].map((c) => [c, slot(c)]); if (p.o.g2) L.push([hex(p.o.g2[2]), slot(hex(p.o.g2[2])) || L[0][1]]); if (p.o.cf) L.push(...all); if (L.every((q) => q[1] === L[0][1])) return () => L[0][1];
  return (c) => { let b = 9, k = 0; for (const [h, q] of L) { const d = near(h, c); if (d < b) { b = d; k = q; } } return k; };
}
export function buildSculpt(s) {
  const S = s.o.size, out = { P: [], N: [], C: [], B: [], E: [], I: [], L: [], D: [] };
  const full = (x, y, z) => { let d = s.o.ground ? y + 0.002 * S : 1e9; for (const p of s.parts) { if (p.o.noao || !p.prims.length) continue; if (p._lo && (x < p._lo[0] - d || y < p._lo[1] - d || z < p._lo[2] - d || x > p._hi[0] + d || y > p._hi[1] + d || z > p._hi[2] + d)) continue; const e = p.dist(x, y, z); if (e < d) d = e; } return d; };
  for (const p of s.parts) [p._lo, p._hi] = p.bounds();
  let base = 0;
  for (const p of s.parts) {
    const dye = dyer(s, p);
    if (p.raws) { const put = (m, L) => { const n = m.P.length / 3, b = m.bone === undefined ? s.boneIndex(p.o.bone) : s.boneIndex(m.bone); for (let i = 0; i < n; i++) { out.P.push(m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2], m.S ? m.S[i] : 0); out.N.push(m.N[i * 3], m.N[i * 3 + 1], m.N[i * 3 + 2], p.o.em); out.C.push(m.C[i * 3], m.C[i * 3 + 1], m.C[i * 3 + 2], m.A ? m.A[i] : 1); out.D.push(dye ? dye([m.C[i * 3], m.C[i * 3 + 1], m.C[i * 3 + 2]]) : 0); out.B.push(b, 0, 0, (p.o.tint ? 16 : 0)); if (m.U && m.U[i * 2] >= 0) out.E.push(p.mat | 64, Math.round(p.rough * 255), Math.round(m.U[i * 2] * 255), Math.round(m.U[i * 2 + 1] * 255)); else out.E.push(p.mat, Math.round(p.rough * 255), Math.round(p.me * 255), 128); } for (const j of m.I) L.push(j + base); base += n; }; for (const m of p.raws) { const b0 = base; put(m, out.I); if (!p.rawl && !p.o.nolod) for (const j of m.I) out.L.push(j + b0); } for (const m of p.rawl || []) put(m, out.L); if (!p.prims.length) continue; }
    const [lo, hi] = [p._lo, p._hi], ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    let h = p.o.res || (p.o.shell ? p.o.shell * 0.62 : 0) || clamp(ext / 46, S * 0.0035, S * 0.022) / s.o.detail;
    if (!p.o.res && !p.o.shell) { let th = 1e9; for (const q of p.prims) if (q.op === 'add') th = Math.min(th, q.th); const vol = (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]); h = Math.max(Math.min(h, th * 0.5), S * 0.0015, Math.cbrt(vol / 9e6)); }
    const dist = (x, y, z) => p.dist(x, y, z);
    let { P, I } = meshField(dist, lo, hi, h);
    if (!I.length) { console.warn(`${s.name}: empty part ${p.col}`); continue; }
    const nv = P.length / 3, e = h * 0.6, CV = new Float32Array(nv), dm3 = [0, 1, 2].map((i) => hi[i] - lo[i]), axm = p.o.ax ?? (dm3[0] > dm3[1] * 1.6 && dm3[0] > dm3[2] ? 1 : dm3[2] > dm3[1] * 1.6 ? 2 : 0);
    const A = new Float32Array(nv * 7); // normal, colour, bone id mix
    const N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), BW = new Array(nv), DS = dye ? new Uint8Array(nv) : null;
    for (let i = 0; i < nv; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      const n = gradAt(dist, x, y, z, e); N.set(n, i * 3);
      // colour and bone weights from the nearest primitives
      let dm = 1e9; const ds = [];
      for (const q of p.prims) { if (q.op !== 'add') { ds.push(0); continue; } const d = q.f(x, y, z); ds.push(d); if (d < dm) dm = d; }
      const bl = p.o.blend || Math.max(h * 0.7, S * 0.006), wb = new Map(); let c = [0, 0, 0], wt = 0;
      const jb = p.o.jb || Math.max(h * 1.2, S * 0.022);
      p.prims.forEach((q, j) => {
        if (q.op !== 'add') return; const w = Math.exp(-(ds[j] - dm) / bl); const qc = q.col || p.col;
        c[0] += qc[0] * w; c[1] += qc[1] * w; c[2] += qc[2] * w; wt += w;
        const w2 = Math.exp(-(ds[j] - dm) / jb); wb.set(q.b, Math.max(wb.get(q.b) || 0, w2));
      });
      c = c.map((v) => v / wt);
      p.prims.forEach((q) => { if (q.op === 'paint') { const d = q.f(x, y, z), t = clamp(0.5 - d / q.soft, 0, 1); if (t > 0) c = mixc(c, q.col, t); } });
      if (p.o.g2) { const [y0, y1, c2] = p.o.g2, t = clamp((y - y0) / (y1 - y0), 0, 1); c = mixc(c, hex(c2), t * t * (3 - 2 * t)); }
      if (p.o.cf) c = p.o.cf(x, y, z, c, n) || c; if (DS) DS[i] = dye(c);
      const cn = p.o.cn ?? 0.06; if (cn) { const f = 3.2 / S; const v = 1 + cn * (fbm3(x * f + 9, y * f, z * f + 4, 2) * 2); c = c.map((u) => u * v); }
      // convex edges catch light, creases go dark: reads as hand painting
      const L = (dist(x + e, y, z) + dist(x - e, y, z) + dist(x, y + e, z) + dist(x, y - e, z) + dist(x, y, z + e) + dist(x, y, z - e) - 6 * dist(x, y, z)) / (e * e);
      const ed = p.o.edge ?? 1, lk = clamp((L * S * 0.012 - 0.06) * ed, -0.24, 0.22); CV[i] = clamp(L * S * 0.030 - 0.10, -1, 1); c = c.map((u) => clamp(u * (1 + lk * 0.55), 0, 1));
      C.set(c, i * 3);
      const wl = [...wb.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2); BW[i] = wl.length > 1 ? [wl[0][0], wl[1][0], wl[1][1] / (wl[0][1] + wl[1][1])] : [wl[0][0], 0, 0];
      A.set(n, i * 7); A.set(c, i * 7 + 3); A[i * 7 + 6] = BW[i][2];
    }
    const err = S * (p.o.err || 0.0022) * (s.o.e || 1) / s.o.detail;
    const nw = S * 0.012, cw = S * (p.o.cw || 0.03);
    I = simplify(P, I, A, 7, [nw, nw, nw, cw, cw, cw, cw], err);
    // drop triangles buried in other parts that move with the same bone
    const inside = (x, y, z, b) => { for (const q of s.parts) { if (q === p || q.o.noao || q.o.thin || !q.prims.length) continue; if (q.prims.some((r) => r.b !== b)) continue; if (q.dist(x, y, z) < -S * 0.014) return true; } return false; };
    const memo = new Int8Array(nv).fill(-1), ins = (i) => memo[i] < 0 ? (memo[i] = inside(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], BW[i][0]) ? 1 : 0) : memo[i];
    const W = [[.5, .5, 0], [.5, 0, .5], [0, .5, .5], [.34, .33, .33], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6]];
    const K = []; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; let bury = ins(a) && ins(b) && ins(c); if (bury) for (const w of W) { const q = [0, 1, 2].map((k) => P[a * 3 + k] * w[0] + P[b * 3 + k] * w[1] + P[c * 3 + k] * w[2]); if (!inside(q[0], q[1], q[2], BW[a][0])) { bury = false; break; } } if (!bury) K.push(a, b, c); }
    const [J, remap, cnt] = compact(new Uint32Array(K), nv);
    const lodI = p.o.nolod ? [] : null;
    const np = new Float32Array(cnt * 3), inv = new Int32Array(cnt); for (let i = 0; i < nv; i++) if (remap[i] !== 0xffffffff) inv[remap[i]] = i;
    for (let v = 0; v < cnt; v++) {
      const i = inv[v], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
      np.set([x, y, z], v * 3);
      const ao = p.o.em > 0.6 ? 1 : aoAt(full, x, y, z, n, S, p.o.ao ?? 1);
      out.P.push(x, y, z, typeof p.o.sw === 'function' ? p.o.sw(x, y, z) : p.o.sw); out.N.push(...n, p.o.em); out.C.push(C[i * 3], C[i * 3 + 1], C[i * 3 + 2], ao); out.D.push(DS ? DS[i] : 0);
      out.E.push(p.mat | (axm << 4), Math.round(p.rough * 255), Math.round(p.me * 255), Math.round((CV[i] * 0.5 + 0.5) * 255)); out.B.push(BW[i][0], BW[i][1], Math.round(BW[i][2] * 255), Math.round(clamp(p.o.gl, 0, 1) * 15) | (p.o.tint ? 16 : 0) | (Math.round(clamp(p.o.ol, 0, 1) * 7) << 5));
    }
    if (process.env.STAT) (out.stat ||= []).push([J.length / 3, p.col.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''), MATS[p.mat], +h.toFixed(4)]);
    for (const j of J) out.I.push(j + base);
    if (!lodI) { const L1 = simplify(np, J, null, 0, null, S * 0.0075); for (const j of L1) out.L.push(j + base); }
    base += cnt;
  }
  return { name: s.name, bones: s.bones, pts: s.pts, size: S, P: new Float32Array(out.P), N: out.N, C: out.C, B: out.B, E: out.E, I: out.I, L: out.L, stat: out.stat, ...(s.o.dye ? { D: out.D, dye: Object.fromEntries(Object.entries(s.o.dye).map(([k, L]) => [k, L[0]])) } : {}), x: s.o.two || s.parts.some((p) => p.raws) ? { two: 1, ...(s.parts.some((p) => p.raws?.some((m) => m.U?.some((u) => u >= 0))) ? { leaf: 1 } : {}) } : undefined };
}
