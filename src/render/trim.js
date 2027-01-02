// Dresses contraptions, and the shots they fire, to match the skin of the Keeper who builds them: the outfit's own colours, the set's materials,
// and a few pieces of the set fastened on where this contraption has room for them. Made once per contraption and skin, then drawn like any other model.
import { LOOKS, DYES } from '../sim/looks.js'; import { HEROES, TOWERS } from '../sim/data.js';
const { sin, cos, min, max, abs, hypot, PI } = Math, D2R = PI / 180, rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, lin = (c) => c.map((v) => (v / 255) ** 2.2), SLOT = [null, 'a', 'b', 'c', 'g'];
// what main body, second colour and trim are made of: [material, roughness, metal]. Numbers are places in MATS (tools/sdf.mjs)
const SURF = { shore: { a: [0, 0.13, 0], b: [0, 0.18, 0], c: [11, 0.75, 0] }, rime: { a: [13, 0.12, 0], b: [6, 0.9, 0], c: [3, 0.3, 0.7] }, deep: { a: [8, 0.2, 0], b: [9, 0.28, 0], c: [14, 0.55, 0] } };
// the set's own colours, where the outfit's would be too dark or too close to each other to read on a contraption
const BASE = { shore: { b: '#fff6e3', c: '#e9c77a' }, rime: { b: '#f4f8ff', c: '#b9c8e6' }, deep: { c: '#e9dcc8' } };
// where the pieces go: foot, top, waist, sides, halo. Worked out from the shape; these say what a contraption does differently (false = nothing there)
const FIT = {
  breakwater: { flat: 1, foot: [1.55, 0.62], top: false, waist: false, sides: [[-1.12, 1.02, 0], [0.38, 1.18, 0.05]], halo: false }, thorn: { flat: 1, foot: [1.5, 0.55], top: false, waist: false, sides: [[-1.2, 0.9, 0], [1.2, 0.9, 0]], halo: false },
  glare: { top: false, waist: false, halo: false, foot: [1.02, 1.02] }, geyser: { top: false, waist: false, halo: false, foot: [1.04, 1.04] }, snare: { top: false, waist: false, halo: false, foot: [1.0, 1.0] }, keg: { waist: false, halo: false },
  mortar: { top: false, mouth: 1 }, scatter: { top: false, waist: false, sides: [[-0.50, 1.18, -0.28], [0.52, 1.16, -0.30]] }, chute: { top: false }, locker: { waist: false }, pinwheel: { waist: false }, bellows: { waist: false }, chime: { top: false }, moon: { top: false }, bubble: { top: false }, strangler: { top: false, mouth: 1 }, urchin: { top: false }, hearth: { top: false }, soul: { waist: false } };
// helpers that were never tagged: what their main body and light are
const EXTRA = { wraithship: { a: '#4c4640', b: '#9fe8c4', g: '#18ea64' }, kelpS: { a: '#1f6a4a', g: '#78ee16' }, pinp: { a: '#d2301e', b: '#ffe2cf', g: '#ff2a78' }, anchorp: { a: '#3b4770', c: '#dca440', g: '#ff8a10' }, decoy: { a: '#d2301e', b: '#ffe2cf', g: '#ff2a78' } };
const PIECE = { shore: { foot: 'sh_sand', top: 'sh_brolly', waist: 'sh_float', side: 'sh_star', halo: 'sh_bulbs', mouth: 'sh_float', alt: 'sh_palm' }, rime: { foot: 'ri_floe', top: 'ri_cap', waist: 'ri_ruff', side: 'ri_flake', halo: 'ri_flake', mouth: 'ri_ruff', alt: 'ri_cap' }, deep: { foot: 'de_reef', top: 'de_eye', waist: 'de_jaw', side: 'de_fin', halo: 'de_jelly', mouth: 'de_jaw', alt: 'de_eye' } };
// the set's own pieces: ice stays ice under a navy coat
const kitPal = (look, pal) => look.includes('#') ? pal : { g: pal.g };
export const palette = (models, look) => { const [base, d] = look.split('#'), set = LOOKS[base]?.set, own = models.dyes?.[base] || {}; const pal = { ...own, ...(DYES[d] || (set ? BASE[set] : {})) }; if (set === 'rime' && !d && pal.a && lum(rgb(pal.a)) > 140) pal.a = '#4f7fd0'; return pal; }; // a white coat on white snow would be lost
// size and reach of the parts that are there from the start
function measure(m) {
  const B = m.bones.map(() => null), up = m.bones.map((b, i) => { for (let j = i; j >= 0; j = m.bones[j].parent) if (/^(up\d|halo|pulse|float)/.test(m.bones[j].name)) return true; return false; }), pts = []; for (let i = 0; i < m.nv; i++) { const o = i * 4, b = m.B[o]; if (up[b]) continue; const p = [0, 1, 2].map((q) => m.P[o + q] / 32767 * m.s + m.c[q]); pts.push([p, b]); }
  let R0 = 0, top = -9, topB = 0; for (const [p, b] of pts) { const r = hypot(p[0], p[2]); if (p[1] < 0.22 && r > R0) R0 = r; if (r < 0.30 && p[1] > top) { top = p[1]; topB = b; } } const H = top, y = H * 0.42; let rw = 0, wb = 0, W = 0; for (const [p, b] of pts) { const r = hypot(p[0], p[2]); if (abs(p[1] - y) < 0.10 && r > rw) { rw = r; wb = b; } if (abs(p[0]) > W) W = abs(p[0]); } void B;
  return { R0: R0 || 0.6, H, topB, y, rw: min(rw, 1.1), wb, W, pts, up3: m.bones.findIndex((b) => b.name === 'up3') };
}
// m with pieces fastened on: list of [model, bone, [x, y, z], [pitch, yaw, roll] in degrees, scale or [sx, sy, sz]]
export function fasten(m, list) {
  const A = [m, ...list.map((l) => l[0])], nv = A.reduce((s, q) => s + q.nv, 0), W = new Float32Array(nv * 3), N = new Int8Array(nv * 4), C = new Uint8Array(nv * 4), B = new Uint8Array(nv * 4), E = new Uint8Array(nv * 4), D = new Uint8Array(nv), F = new Int16Array(nv), I = [], L = []; let at = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  A.forEach((q, k) => {
    const [, bone, pos, rot, sc] = k ? list[k - 1] : [0, 0, [0, 0, 0], [0, 0, 0], 1], S = Array.isArray(sc) ? sc : [sc, sc, sc], [a, b, c] = rot.map((v) => v * D2R), ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), cc = cos(c), sn = sin(c), turn = (x, y, z) => { const x1 = x * cc - y * sn, y1 = x * sn + y * cc, y2 = y1 * ca - z * sa, z2 = y1 * sa + z * ca; return [x1 * cb + z2 * sb, y2, -x1 * sb + z2 * cb]; };
    for (let i = 0; i < q.nv; i++) { const o = i * 4, d = (at + i) * 4, p = [0, 1, 2].map((j) => q.P[o + j] / 32767 * q.s + q.c[j]), w = k ? turn(p[0] * S[0], p[1] * S[1], p[2] * S[2]) : p; for (let j = 0; j < 3; j++) { const v = w[j] + (k ? pos[j] : 0); W[(at + i) * 3 + j] = v; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; } const n = k ? turn(q.N[o] / S[0], q.N[o + 1] / S[1], q.N[o + 2] / S[2]) : [q.N[o], q.N[o + 1], q.N[o + 2]], l = 127 / (hypot(...n) || 1); N[d] = n[0] * l; N[d + 1] = n[1] * l; N[d + 2] = n[2] * l; N[d + 3] = q.N[o + 3]; F[at + i] = k ? 0 : q.P[o + 3]; for (let j = 0; j < 4; j++) { C[d + j] = q.C[o + j]; E[d + j] = q.E[o + j]; B[d + j] = k && j < 3 ? (j ? 0 : bone) : q.B[o + j]; } D[at + i] = q.D ? q.D[i] : 0; }
    for (const v of q.I) I.push(v + at); for (const v of q.L || q.I) L.push(v + at); at += q.nv; });
  const c = lo.map((v, j) => (v + hi[j]) / 2), s = max(...lo.map((v, j) => hi[j] - v)) / 2 * 1.0005, P = new Int16Array(nv * 4); for (let i = 0; i < nv; i++) { for (let j = 0; j < 3; j++) P[i * 4 + j] = Math.round((W[i * 3 + j] - c[j]) / s * 32767); P[i * 4 + 3] = F[i]; }
  const U = nv > 65535 ? Uint32Array : Uint16Array; return { ...m, attrs: undefined, nv, c, s, P, N, C, B, E, D, I: new U(I), L: new U(L) };
}
// the slot of a vertex whose part was not tagged: light is light, anything else goes to the slot colour it is a shade of
const shade = (c) => { const k = max(c[0], c[1], c[2], 1); return [c[0] / k, c[1] / k, c[2] / k]; };
function guess(m, i, T) { const o = i * 4; if (m.B[o + 3] & 16 || m.E[o] > 63) return 0; if (m.N[o + 3] > 50) return 4; const c = shade([m.C[o], m.C[o + 1], m.C[o + 2]]); let b = 0.10, k = 0; for (const [s, t] of T) { const d = (c[0] - t[0]) ** 2 + (c[1] - t[1]) ** 2 + (c[2] - t[2]) ** 2; if (d < b) { b = d; k = s; } } return k; }
// new colours by slot, keeping the light and shade that were painted on; new materials; and the slot itself, tucked away where the shader's finish can read it
function paint(m, pal, set, ask = false, slots = m.dye) {
  const C = new Uint8Array(m.C), E = new Uint8Array(m.E), N = new Int8Array(m.N), K = SLOT.map((k) => k && pal[k] && slots?.[k] ? [rgb(pal[k]), max(18, lum(rgb(slots[k])))] : null), S = set && SURF[set], G = pal.g && rgb(pal.g), hot = G && G.map((v) => v + (255 - v) * 0.55), dim = G && [G[0] * 0.62, G[1] * 0.42, G[2] * 0.66], T = ask ? [[1, 'a'], [2, 'b'], [3, 'c']].filter(([, k]) => slots?.[k]).map(([s, k]) => [s, shade(rgb(slots[k]))]) : null;
  for (let i = 0; i < m.nv; i++) {
    const d = m.D?.[i] || (T ? guess(m, i, T) : 0), o = i * 4, t = K[d]; if (t && d === 4 && ask) { const k = min(1, max(0, (lum([C[o], C[o + 1], C[o + 2]]) / t[1] - 0.72) / 0.62)), a = k < 0.5 ? dim : G, b = k < 0.5 ? G : hot, f = k < 0.5 ? k * 2 : k * 2 - 1; for (let q = 0; q < 3; q++) C[o + q] = a[q] + (b[q] - a[q]) * f; } else if (t) { const k = lum([C[o], C[o + 1], C[o + 2]]) / t[1], w = k > 1 ? min(0.75, (k - 1) * 0.5) : 0, j = d < 4 ? 0.35 + 0.65 * min(k, 1) : min(k, 1); for (let q = 0; q < 3; q++) C[o + q] = min(255, t[0][q] * j * (1 - w) + 255 * w); }
    if (S && d > 0 && d < 4 && N[o + 3] < 30 && E[o] < 64) { const [mat, ro, me] = S[SLOT[d]]; E[o] = mat | (E[o] & 48); E[o + 1] = ro * 255; E[o + 2] = me * 255; } if (S && N[o + 3] < 3 && d < 4) N[o + 3] = -d;
  } return { ...m, attrs: undefined, C, E, N };
}
// a contraption (or shot) as this skin has it; name is `<contraption>@<look>`. bare: colours and materials only, nothing fastened on
export function trimmed(models, id, look, bare = false) {
  const key = id + '@' + look + (bare ? '!' : ''); if (key in models) return key; const m = models[id], base = look.split('#')[0], set = LOOKS[base]?.set || null; if (!m || look === base && !set) return id; const slots = m.dye || EXTRA[id]; if (!m.D && !slots) return id; const pal = palette(models, look), bit = /^(sh|ri|de)_/.test(id); let out = paint(m, bit ? kitPal(look, pal) : pal, bit ? null : set, !bit, slots);
  if (set && TOWERS[id] && !bare) {
    const M = measure(m), f = FIT[id] || {}, Q = PIECE[set], list = [], dress = (n) => { const q = models[n]; return q && (dressed[n] ||= paint(q, kitPal(look, pal), null)); }, dressed = {}, add = (n, bone, pos, rot, s) => { const q = dress(n); if (q) list.push([q, bone, pos, rot, s]); }, deg = (HEROES[TOWERS[id].hero].abil.length * 37 + id.length * 53) % 360;
    { const s = f.foot || [max(0.55, M.R0 * 1.05), max(0.55, M.R0 * 1.05)]; add(Q.foot, 0, [0, 0, 0], [0, f.flat ? 0 : deg, 0], [s[0], f.flat ? 0.8 : min(1, s[0] * 0.95), s[1]]); }
    if (f.top !== false) add(Q.top, M.topB, [0, M.H + (set === 'shore' ? 0.34 : set === 'deep' ? 0.16 : -0.02), 0], [0, 20, set === 'shore' ? 9 : 0], set === 'shore' ? 0.86 : set === 'rime' ? max(0.42, min(0.85, M.rw * 0.8)) : 0.78); else if (set === 'shore' && !f.flat && !f.mouth && M.H > 1) add('sh_palm', M.topB, [0, M.H - 0.04, 0], [0, 15, 0], 0.62);
    if (f.waist !== false && M.rw > 0.18 && M.rw < 0.72) add(Q.waist, M.wb, [0, M.y, 0], [0, 0, 0], (M.rw + 0.05) / (set === 'shore' ? 0.50 : set === 'rime' ? 0.44 : 0.56)); if (f.mouth) add(Q.mouth, M.topB, [0, M.H - 0.06, 0], [0, 0, 0], max(0.5, M.rw * 0.9) / (set === 'rime' ? 0.56 : 0.62));
    for (const [i, p] of (f.sides || []).entries()) add(i && set === 'shore' ? 'sh_palm' : Q.side, 0, p, [0, set === 'deep' ? 90 : 0, 0], set === 'shore' ? (i ? 0.5 : 0.95) : 0.72);
    if (f.halo !== false && M.up3 >= 0) { const hb = M.up3, y = M.H * 0.86, r = max(0.72, min(1.25, M.W)); if (set === 'shore') add('sh_bulbs', hb, [0, y, 0], [0, 0, 0], r / 0.80); else for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI + 0.5; add(Q.halo, hb, [sin(a) * r, y + 0.12 * (i % 2), cos(a) * r], [0, a / D2R, 0], set === 'rime' ? 0.50 : 0.62); } }
    out = fasten(out, list);
  }
  out.name = key; if (set) { const a = lin(rgb(pal.a || '#888888')); out.coat = { kind: { shore: 1, rime: 2, deep: 3 }[set], a: lum(a) || 0.1, b: lin(rgb(pal.b || '#ffffff')), g: LOOKS[base].glow, flat: FIT[id]?.flat ? 1 : 0 }; if (look !== base) out.coat.g = DYES[look.split('#')[1]]?.glow || out.coat.g; } models[key] = out; return key;
}
