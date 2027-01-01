// Terrain toolkit: 2D shapes -> layered heightfield -> chunky rock mesh, plus the gameplay grids.
import { meshField, simplify, compact, noise3, fbm3, hex, mixc, ready } from '../sdf.mjs';
export { noise3, fbm3, hex, mixc };
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const len = Math.hypot;
export const rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// shapes return signed distance in metres (negative inside)
export const circle = (cx, cz, r) => (x, z) => len(x - cx, z - cz) - r;
export const box = (cx, cz, hx, hz, rot = 0, r = 1.5) => { const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180); return (x, z) => { x -= cx; z -= cz; const a = Math.abs(x * c + z * s) - hx + r, b = Math.abs(-x * s + z * c) - hz + r; return len(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; }; };
export const path = (pts, r) => (x, z) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, az, ar = r] = pts[i], [bx, bz, br = r] = pts[i + 1], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)); d = Math.min(d, len(x - ax - ex * t, z - az - ez * t) - lerp(ar, br, t)); } return d; };
export const union = (...f) => (x, z) => Math.min(...f.map((g) => g(x, z)));
export const minus = (a, b) => (x, z) => Math.max(a(x, z), -b(x, z));
export const inter = (a, b) => (x, z) => Math.max(a(x, z), b(x, z));
export const wob = (f, amp = 1, fr = 0.18, seed = 0) => (x, z) => f(x + noise3(x * fr, seed + 0.5, z * fr) * amp, z + noise3(x * fr, seed + 9.5, z * fr) * amp) + noise3(x * fr * 2.7, seed + 3, z * fr * 2.7) * amp * 0.3;
export const ramp = (ax, az, ah, bx, bz, bh) => (x, z) => { const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)); return lerp(ah, bh, t); };

// walk the outline of a shape and call put(x, z, yaw) every step metres where the ground really drops
export function trace(sd, land, step, put, o = {}) {
  const done = [], near = (x, z, r) => done.some((p) => len(p[0] - x, p[1] - z) < r), g = (x, z) => { const e = 0.05, a = sd(x + e, z) - sd(x - e, z), b = sd(x, z + e) - sd(x, z - e), l = len(a, b) || 1; return [a / l, b / l]; }, snap = (x, z) => { for (let i = 0; i < 6; i++) { const d = sd(x, z), [a, b] = g(x, z); x -= a * d * 0.8; z -= b * d * 0.8; } return [x, z]; };
  const { x0, z0, x1, z1 } = land.o; for (let z = z0 + 4; z < z1 - 4; z += 1) for (let x = x0 + 4; x < x1 - 4; x += 1) { if (Math.abs(sd(x, z)) > 0.7) continue; let p = snap(x, z); if (near(p[0], p[1], step * 0.95)) continue;
    for (const dir of [1, -1]) { let q = p; for (let i = 0; i < 400; i++) { if (i || dir > 0) { if (near(q[0], q[1], step * 0.8)) break; done.push(q); const [a, b] = g(...q), hi = land.height(q[0] - a * 0.9, q[1] - b * 0.9), lo = land.height(q[0] + a * 1.0, q[1] + b * 1.0); if (hi - lo > (o.drop || 0.7) && (!o.ok || o.ok(q[0], q[1]))) put(q[0], q[1], Math.atan2(-b, a) * 180 / Math.PI + 90, hi); } const [a, b] = g(...q); q = snap(q[0] - b * step * dir, q[1] + a * step * dir); } } }
}
export class Land {
  constructor(o) { this.o = { x0: -60, z0: -60, x1: 60, z1: 60, voxel: 0.42, cliff: 0.5, block: 1.7, ...o }; this.L = []; this.base = o.base; }
  // set the ground to h inside shape; edge is the width of the transition in metres (small = cliff)
  set(sd, h, edge = 0.9, o = {}) { this.L.push({ sd, h, edge, ...o }); return this; }
  height(x, z) { let H = this.base(x, z); for (const l of this.L) { const d = l.sd(x, z); if (d > l.edge) continue; const t = smooth(l.edge, 0, d), h = typeof l.h === 'function' ? l.h(x, z) : l.h; H = l.max ? Math.max(H, lerp(H, h, t)) : lerp(H, h, t); } return H; }
}
export async function buildLand(def) {
  await ready(); const { land } = def, { x0, z0, x1, z1, voxel: vx } = land.o, FS = 0.25, fw = Math.round((x1 - x0) / FS) + 1, fh = Math.round((z1 - z0) / FS) + 1;
  const H = new Float32Array(fw * fh), S = new Float32Array(fw * fh); for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) H[i + j * fw] = land.height(x0 + i * FS, z0 + j * FS);
  const at = (A, x, z) => { let u = clamp((x - x0) / FS, 0, fw - 1.001), v = clamp((z - z0) / FS, 0, fh - 1.001); const i = Math.floor(u), j = Math.floor(v); u -= i; v -= j; const k = i + j * fw; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + fw] * (1 - u) + A[k + fw + 1] * u) * v; };
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { const a = H[Math.min(i + 1, fw - 1) + j * fw] - H[Math.max(i - 1, 0) + j * fw], b = H[i + Math.min(j + 1, fh - 1) * fw] - H[i + Math.max(j - 1, 0) * fw]; S[i + j * fw] = len(a, b) / (2 * FS); }
  // widen the steep mask a little so rock covers the lip and foot of a cliff
  const M = new Float32Array(fw * fh); for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { let m = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const s = S[clamp(i + a, 0, fw - 1) + clamp(j + b, 0, fh - 1) * fw]; if (s > m) m = s; } M[i + j * fw] = smooth(0.9, 2.2, m); }
  const { cliff, block } = land.o, wall = def.wall || (() => 0);
  const cell = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = 9, b = 9; for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = X + i, cy = Y + j, cz = Z + k, h = (q) => { const v = Math.sin(cx * 127.1 + cy * 311.7 + cz * 74.7 + q * 53.3) * 43758.5453; return v - Math.floor(v); }; const d = len(cx + 0.15 + h(1) * 0.7 - x, cy + 0.15 + h(2) * 0.7 - y, cz + 0.15 + h(3) * 0.7 - z); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b - a]; };
  const dist = (x, y, z) => { const h = at(H, x, z), g = at(S, x, z), m = at(M, x, z); let d = (y - h) / Math.sqrt(1 + g * g); if (m > 0.01) { const w = wall(x, z); if (w > 0.5) { const row = Math.floor(y / 0.55), u = (x + z) / 1.15 + (row & 1) * 0.5; const a = Math.abs(y / 0.55 - Math.round(y / 0.55)) * 0.55, b = Math.abs(u - Math.round(u)) * 1.15; d += m * 0.012 * (1 - clamp(Math.min(a, b) / 0.09)) + m * 0.05 * noise3(x * 0.7, y * 0.9, z * 0.7); } else { const [f, e] = cell(x / block, y / (block * 1.25), z / block); d -= m * cliff * ((0.62 - f) * 0.9 - 0.32 * (1 - clamp(e / 0.16))); } } return d; };
  let ymin = 1e9, ymax = -1e9; for (const h of H) { ymin = Math.min(ymin, h); ymax = Math.max(ymax, h); }
  const skip = (ax, ay, az, bx, by, bz) => { let lo = 1e9, hi = -1e9; for (let z = az - 0.5; z <= bz + 0.5; z += FS * 2) for (let x = ax - 0.5; x <= bx + 0.5; x += FS * 2) { const h = at(H, x, z); if (h < lo) lo = h; if (h > hi) hi = h; } return by < lo - 1 || ay > hi + 1; };
  let { P, I } = meshField(dist, [x0, ymin - 0.5, z0], [x1, ymax + 1, z1], vx, { skip, project: false });
  const nv = P.length / 3, A = new Float32Array(nv * 10), props = def.props, dirs = Array.from({ length: 10 }, (_, i) => [Math.cos(i * 0.628), Math.sin(i * 0.628)]);
  const occ = props.filter((p) => p.r).map((p) => [p.x, p.z, p.r]);
  for (let i = 0; i < nv; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], e = 0.3; let nx = dist(x + e, y, z) - dist(x - e, y, z), ny = dist(x, y + e, z) - dist(x, y - e, z), nz = dist(x, y, z + e) - dist(x, y, z - e); const l = len(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let o = 0; for (const [c, s] of dirs) { let m = 0; for (const t of [0.6, 1.3, 2.6, 5]) m = Math.max(m, (at(H, x + c * t, z + s * t) - y) / t); o += m / Math.sqrt(1 + m * m) * (0.6 + 0.4 * Math.max(0, 1 - (nx * c + nz * s))); }
    let ao = clamp(1.04 - o / dirs.length * 0.95, 0.2, 1); for (const [px, pz, r] of occ) { const d = len(x - px, z - pz); if (d < r * 1.9) ao *= lerp(0.5, 1, smooth(r * 0.75, r * 1.9, d)); }
    const { col, w } = def.paint(x, y, z, ny, at(S, x, z)), n = 1 + 0.1 * fbm3(x * 0.35, y * 0.35, z * 0.35, 3) * 2; const sw = w.reduce((a, b) => a + b, 0) || 1;
    A.set([nx, ny, nz, ...col.map((c) => clamp(c * n)), ...w.map((q) => q / sw)], i * 10); P0[i] = ao;
  }
  I = simplify(P, I, A, 10, [0.25, 0.25, 0.25, 0.5, 0.5, 0.5, 0.35, 0.35, 0.35, 0.35], def.err || 0.055, 0, ['ErrorAbsolute', 'LockBorder']);
  const [J, remap, cnt] = compact(I, nv), out = { name: def.id, P: new Float32Array(cnt * 4), N: new Float32Array(cnt * 4), C: new Float32Array(cnt * 4), B: new Uint8Array(cnt * 4), I: J, L: null, bones: [] };
  for (let i = 0; i < nv; i++) { const j = remap[i]; if (j === 0xffffffff) continue; out.P.set([P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0], j * 4); out.N.set([A[i * 10], A[i * 10 + 1], A[i * 10 + 2], 0], j * 4); out.C.set([A[i * 10 + 3], A[i * 10 + 4], A[i * 10 + 5], P0[i]], j * 4); out.B.set([0, 1, 2, 3].map((k) => Math.round(A[i * 10 + 6 + k] * 255)), j * 4); }
  // gameplay grids at half a metre: height in centimetres, surface kind
  const GS = 0.5, gw = Math.round((x1 - x0) / GS) + 1, gh = Math.round((z1 - z0) / GS) + 1, G = new Int16Array(gw * gh), K = new Uint8Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = x0 + i * GS, z = z0 + j * GS, h = at(H, x, z), s = at(S, x, z); G[i + j * gw] = Math.round(h * 100); const { w } = def.paint(x, h, z, 1 / Math.sqrt(1 + s * s), s); K[i + j * gw] = w.indexOf(Math.max(...w)); }
  return { out, G, K, gw, gh, GS };
}
const P0 = new Float32Array(4e6);
// prop placement helper
export function kit(seed, land) {
  const R = rng(seed), P = []; const add = (m, x, z, yaw = 0, s = 1, o = {}) => (P.push({ m, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +(yaw * Math.PI / 180).toFixed(3), s: +s.toFixed(3), ...o }), P[P.length - 1]);
  const lanes = []; const offLane = (x, z, r) => lanes.every((f) => f(x, z) > r);
  const scatter = (ms, n, ok, s0 = 0.8, s1 = 1.2, o = {}) => { const { x0, z0, x1, z1 } = land.o; let c = 0; for (let i = 0; i < n * 60 && c < n; i++) { const x = lerp(x0 + 3, x1 - 3, R()), z = lerp(z0 + 3, z1 - 3, R()), h = land.height(x, z), s = lerp(s0, s1, R()), gap = (o.gap ?? 1.4) * s; if (!ok(x, z, h) || !offLane(x, z, (o.lane ?? 1.2) + gap * 0.5)) continue; if (P.some((p) => len(p.x - x, p.z - z) < gap + (p.r || 0.6))) continue; const { gap: _, lane: __, ...rest } = o; const q = { ...rest }; if (q.c) q.c = +(q.c * s).toFixed(2); if (q.r) q.r = +(q.r * s).toFixed(2); add(ms[Math.floor(R() * ms.length)], x, z, R() * 360, s, q); c++; } };
  return { R, P, add, scatter, lane: (pts, w) => lanes.push(path(pts, w)) };
}
// ---- arena dressing ----
// walk a road: f(x, z, yaw, s, i) every step metres, off metres to the left (+) or right (-) of the way it runs; yaw looks back at the road
export function walk(pts, step, off, f, o = {}) { let s = o.from ?? 0, c = 0, i = 0; for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = len(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; while (s <= c + L) { const q = s - c, X = ax + ux * q + uz * off, Z = az + uz * q - ux * off; if (s <= (o.to ?? 1e9)) f(X, Z, Math.atan2(-uz * Math.sign(off), ux * Math.sign(off)) * 180 / Math.PI, s, i++); s += typeof step === 'function' ? step(i) : step; } c += L; } }
// a terrace of buildings shoulder to shoulder along a road; skips any that would stand on something already placed or fail ok
export function terrace(add, P, pts, off, list, o = {}) { const gap = o.gap ?? 0.22; let i = 0, s = o.from ?? 1; const total = pts.slice(1).reduce((a, p, k) => a + len(p[0] - pts[k][0], p[1] - pts[k][1]), 0), at = (d) => { let c = 0; for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = len(bx - ax, bz - az); if (d <= c + L || k === pts.length - 2) { const ux = (bx - ax) / L, uz = (bz - az) / L, q = d - c; return [ax + ux * q + uz * off, az + uz * q - ux * off, Math.atan2(-uz * Math.sign(off), ux * Math.sign(off)) * 180 / Math.PI]; } c += L; } };
  while (s < Math.min(total, o.to ?? 1e9)) { const [m, w, q] = list[i % list.length], [x, z, y] = at(s + w); i++; if ((!o.ok || o.ok(x, z)) && !P.some((p) => p.r > 1.5 && len(p.x - x, p.z - z) < (p.r + w) * 0.80)) add(m, x, z, y + (i * 37 % 7 - 3) * 0.8, 1, { ...q, t: o.tint ? o.tint[(i + (o.seed || 0)) % o.tint.length] : undefined, r: w + 0.3 }); s += w * 2 + gap; } }
