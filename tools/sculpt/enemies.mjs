import { Sculpt, SIDES, noise3, hex, mixc } from '../sdf.mjs';
// painted edge between two colours (or numbers) as v passes from a to b
const soft = (c, d, v, a, b, k = 1) => { let t = Math.max(0, Math.min(1, (v - a) / (b - a))); t = t * t * (3 - 2 * t) * k; return typeof c === 'number' ? c + (d - c) * t : c.map((q, i) => q + (d[i] - q) * t); };
const INK = '#1d1230', PLUM = '#5a3a80', PLUM2 = '#34235c', LILAC = '#b9a3da', CORAL = '#f0684f', GLOW = '#dcff62', AQUA = '#55f0dc';
const spots = (f, th, col, amt = 1) => (x, y, z, c) => noise3(x * f + 3, y * f, z * f + 7) > th ? mixc(c, hex(col), amt) : c;
const eyes = (s, at, r, o = {}) => { const { bone = 'body', col = GLOW, pupil = 1 } = o; const e = s.part(col, { bone, em: 0.85, ol: 0.4, cn: 0, edge: 0, ao: 0 }); const p = pupil ? s.part(INK, { bone, ol: 0, cn: 0, edge: 0, gl: 1 }) : null;
  for (const [x, q] of SIDES) { const b = o.bones ? o.bones + q : bone; e.sph([at[0] * x, at[1], at[2]], r, { bone: b }); if (p) p.ell([at[0] * x * (o.px ?? 1.02), at[1] + (o.py || 0), at[2] + r * 0.8], [r * 0.34, r * 0.62, r * 0.36], { bone: b }); } };
// walking leg that arcs out then down
const crabLeg = (p, x, a, b, c, r, bone) => p.cap([a[0] * x, a[1], a[2]], [b[0] * x, b[1], b[2]], r, r * 0.85, { bone, k: r }).cap([b[0] * x, b[1], b[2]], [c[0] * x, c[1], c[2]], r * 0.85, r * 0.22, { bone, k: r * 0.4 });
const claw = (s, x, c, r, bone, pin, col, tipCol) => { // chunky pincer opening forward
  s.part(col, { bone, gl: 0.45, k: r * 0.3, disp: (a, b, d) => 0.02 * r * noise3(a * 9 / r, b * 9 / r, d * 9 / r), g2: tipCol ? [c[1] + r * 0.6, c[1] - r * 0.8, tipCol] : null }).ell([c[0], c[1], c[2]], [r * 0.72, r * 0.8, r]).tube([[c[0] + x * r * 0.3, c[1] - r * 0.25, c[2] + r * 0.6], [c[0] + x * r * 0.42, c[1] - r * 0.3, c[2] + r * 1.25], [c[0] - x * r * 0.08, c[1] - r * 0.12, c[2] + r * 1.75]], r * 0.4, r * 0.08);
  s.part(col, { bone: pin, gl: 0.45, k: r * 0.2 }).tube([[c[0] - x * r * 0.3, c[1] + r * 0.35, c[2] + r * 0.45], [c[0] - x * r * 0.45, c[1] + r * 0.62, c[2] + r * 1.1], [c[0] - x * r * 0.02, c[1] + r * 0.3, c[2] + r * 1.68]], r * 0.34, r * 0.07);
};

function scuttlet() {
  const s = new Sculpt('scuttlet', { mat: 'chitin', size: 1.0, e: 2.2 }); s.bone('body', 'root', [0, 0.36, 0]).bone('hat', 'body', [0, 0.56, -0.02]);
  for (const [x, q] of SIDES) { s.bone('claw' + q, 'body', [0.33 * x, 0.36, 0.18]).bone('pin' + q, 'claw' + q, [0.38 * x, 0.4, 0.36]).bone('eye' + q, 'body', [0.12 * x, 0.5, 0.22]); for (let i = 0; i < 3; i++) s.bone('leg' + i + q, 'body', [0.3 * x, 0.32, 0.06 - i * 0.14]); }
  s.part(PLUM, { bone: 'body', gl: 0.5, k: 0.06, g2: [0.5, 0.24, PLUM2], cf: spots(7, 0.35, '#8f6bc4', 0.7), disp: (x, y, z) => -0.012 * Math.max(0, noise3(x * 11, y * 11, z * 11)) }).ell([0, 0.4, 0], [0.41, 0.2, 0.31]).ell([0, 0.33, 0.12], [0.3, 0.14, 0.22]).cap([0.3, 0.45, 0.1], [0.42, 0.52, 0.12], 0.05, 0.015, { mx: 1 }).cap([0.34, 0.44, -0.06], [0.46, 0.49, -0.08], 0.05, 0.015, { mx: 1 });
  s.part(LILAC, { bone: 'body' }).ell([0, 0.3, 0.05], [0.28, 0.12, 0.25]); s.part(INK, { bone: 'body', ol: 0 }).ell([0, 0.34, 0.325], [0.1, 0.03, 0.04]);
  s.part('#fff6dc', { bone: 'body', ol: 0 }).con([0.045, 0.355, 0.34], [0.04, 0.31, 0.355], 0.018, 0.003, 0.002, { mx: 1 });
  const st = s.part(PLUM, { k: 0.02 }); for (const [x, q] of SIDES) st.cap([0.12 * x, 0.48, 0.2], [0.15 * x, 0.62, 0.26], 0.035, 0.028, { bone: 'eye' + q }); eyes(s, [0.15, 0.665, 0.275], 0.068, { bones: 'eye', px: 1.05 });
  const lg = s.part(PLUM2, { gl: 0.4 }); for (const [x, q] of SIDES) for (let i = 0; i < 3; i++) crabLeg(lg, x, [0.28, 0.33, 0.06 - i * 0.14], [0.54, 0.42 - i * 0.02, 0.1 - i * 0.23], [0.66, 0.0, 0.14 - i * 0.29], 0.045, 'leg' + i + q);
  const ar = s.part(PLUM, { k: 0.03 }); for (const [x, q] of SIDES) ar.cap([0.3 * x, 0.36, 0.16], [0.42 * x, 0.34, 0.3], 0.055, 0.05, { bone: 'claw' + q });
  claw(s, 1, [0.4, 0.37, 0.42], 0.17, 'clawL', 'pinL', CORAL, '#a8343f'); claw(s, -1, [-0.42, 0.36, 0.38], 0.125, 'clawR', 'pinR', CORAL, '#a8343f');
  // found hat: a dented tin mug
  s.part('#dfe6ee', { bone: 'hat', gl: 0.8, tint: 1 }).con([0, 0.55, -0.04], [0.02, 0.76, -0.07], 0.13, 0.15, 0.015).con([0.004, 0.62, -0.05], [0.03, 0.82, -0.08], 0.11, 0.135, 0.01, { op: 'sub' }).sph([0.1, 0.68, 0.1], 0.05, { op: 'sub', k: 0.04 });
  s.part('#3f6fb5', { bone: 'hat', gl: 0.6, ol: 0.5 }).tor([0.02, 0.757, -0.07], 0.143, 0.013, { rot: [8, 0, -5] }).tor([-0.17, 0.66, -0.055], 0.05, 0.014, { rot: [90, 0, 0] });
  return s;
}
function inkjack() {
  const s = new Sculpt('inkjack', { mat: 'fish', size: 1.6 }); s.bone('body', 'root', [0, 0.72, 0]).bone('mantle', 'body', [0, 1.02, -0.02]).bone('tipb', 'mantle', [0, 1.4, -0.12]);
  for (const [x, q] of SIDES) { s.bone('arm' + q, 'body', [0.2 * x, 0.78, 0.06]).bone('fore' + q, 'arm' + q, [0.42 * x, 0.62, 0.16]).bone('fin' + q, 'mantle', [0.16 * x, 1.4, -0.1]).bone('leg0' + q, 'body', [0.12 * x, 0.55, 0.06]).bone('leg1' + q, 'body', [0.12 * x, 0.55, -0.1]).bone('kn0' + q, 'leg0' + q, [0.22 * x, 0.3, 0.12]).bone('kn1' + q, 'leg1' + q, [0.22 * x, 0.3, -0.18]); }
  const M = '#a23c86', M2 = '#5b2a78', cf = spots(5.5, 0.3, '#ff9ab8', 0.75);
  s.part(M, { bone: 'body', gl: 0.6, k: 0.1, g2: [1.5, 0.5, M2], cf }).ell([0, 0.8, 0], [0.25, 0.24, 0.23]).ell([0, 0.6, 0], [0.19, 0.14, 0.18]).ell([0, 1.13, -0.03], [0.225, 0.3, 0.2], { bone: 'mantle' }).cap([0, 1.3, -0.06], [0, 1.68, -0.24], 0.17, 0.02, { bone: 'tipb' });
  const f = s.part('#ff8fb0', { gl: 0.3, thin: 1 }); for (const [x, q] of SIDES) f.ext([0.08 * x, 1.42, -0.13], [[0, 0.24], [0.1, 0.12], [0.36, -0.13], [0.22, -0.17], [0, -0.24]].map(([a, b]) => [a * x, b]), 0.03, 0.026, { bone: 'fin' + q, rot: [-22, 0, 0] });
  eyes(s, [0.155, 0.86, 0.165], 0.098, { px: 1.12 }); const lid = s.part(M2, { bone: 'body', gl: 0.5 }); for (const [x] of SIDES) lid.ell([0.155 * x, 0.93, 0.175], [0.115, 0.05, 0.1], { rot: [15, 0, -18 * x] });
  s.part('#3b1f58', { bone: 'body', gl: 0.6, k: 0.02 }).con([0, 0.7, 0.2], [0, 0.69, 0.42], 0.05, 0.085, 0.015).con([0, 0.7, 0.34], [0, 0.69, 0.5], 0.035, 0.062, 0.01, { op: 'sub' }); s.point('mouth', 'body', [0, 0.69, 0.46]);
  const a = s.part(M, { gl: 0.6, k: 0.03, cf }); for (const [x, q] of SIDES) { a.cap([0.18 * x, 0.76, 0.06], [0.42 * x, 0.62, 0.16], 0.06, 0.045, { bone: 'arm' + q }).tube([[0.42 * x, 0.62, 0.16], [0.52 * x, 0.52, 0.26], [0.46 * x, 0.42, 0.36], [0.38 * x, 0.46, 0.38]], 0.045, 0.02, { bone: 'fore' + q });
    a.tube([[0.1 * x, 0.56, 0.06], [0.2 * x, 0.42, 0.12], [0.22 * x, 0.28, 0.13]], 0.075, 0.055, { bone: 'leg0' + q }).tube([[0.22 * x, 0.28, 0.13], [0.24 * x, 0.1, 0.12], [0.32 * x, 0.045, 0.24]], 0.055, 0.03, { bone: 'kn0' + q }).tube([[0.1 * x, 0.56, -0.08], [0.2 * x, 0.42, -0.16], [0.22 * x, 0.28, -0.19]], 0.075, 0.055, { bone: 'leg1' + q }).tube([[0.22 * x, 0.28, -0.19], [0.26 * x, 0.1, -0.22], [0.36 * x, 0.045, -0.2]], 0.055, 0.03, { bone: 'kn1' + q }); }
  s.part('#e6b552', { bone: 'body', gl: 0.8 }).tor([0, 0.62, 0], 0.2, 0.02, { rot: [6, 0, 4] }).sph([0.05, 0.6, 0.21], 0.035);
  return s;
}
function gulper() {
  const s = new Sculpt('gulper', { mat: 'chitin', size: 1.15, e: 1.7 }); s.bone('body', 'root', [0, 0.52, 0]).bone('jaw', 'body', [0, 0.42, 0.1]).bone('fuse', 'body', [0, 0.95, -0.1]); for (const [x, q] of SIDES) s.bone('leg' + q, 'body', [0.17 * x, 0.24, 0]).bone('fin' + q, 'body', [0.4 * x, 0.55, 0]);
  s.part('#ef9a34', { bone: 'body', gl: 0.35, k: 0.05, g2: [0.68, 0.42, '#fff0cf'], cf: (x, y, z, c) => soft(c, [0.62, 0.26, 0.2], noise3(x * 8, y * 8, z * 8), 0.10, 0.36, soft(0, 1, y, 0.54, 0.66)) }).ell([0, 0.55, 0], [0.4, 0.38, 0.4]).ell([0, 0.45, 0.35], [0.17, 0.1, 0.12], { k: 0.06 });
  s.part('#5a1d33', { bone: 'body', ol: 0 }).ell([0, 0.45, 0.462], [0.115, 0.045, 0.03]); s.part('#fffbea', { bone: 'body', ol: 0.3 }).box([0.036, 0.468, 0.475], [0.032, 0.035, 0.018], 0.01, { mx: 1 });
  const sp = s.part('#7a3326', { bone: 'body', gl: 0.3 }); for (let i = 0; i < 26; i++) { const y = 0.75 - i / 25 * 1.35, a = i * 2.4, r = Math.sqrt(Math.max(0, 1 - y * y)); const d = [r * Math.cos(a), y, r * Math.sin(a)]; if (d[2] > 0.55 && d[1] < 0.5) continue; sp.cap([d[0] * 0.37, 0.55 + d[1] * 0.35, d[2] * 0.37], [d[0] * 0.53, 0.55 + d[1] * 0.51, d[2] * 0.53], 0.04, 0.006); }
  eyes(s, [0.2, 0.66, 0.29], 0.1, { col: '#fff7d6', px: 1.02 }); const f = s.part('#f7c04a', { thin: 1 }); for (const [x, q] of SIDES) f.ell([0.47 * x, 0.55, -0.02], [0.12, 0.1, 0.03], { bone: 'fin' + q, rot: [0, 30 * x, 20 * x] });
  const l = s.part('#f7c04a', { k: 0.03 }); for (const [x, q] of SIDES) l.cap([0.17 * x, 0.24, 0], [0.18 * x, 0.06, 0], 0.06, 0.045, { bone: 'leg' + q }).ell([0.19 * x, 0.035, 0.08], [0.1, 0.035, 0.14], { bone: 'leg' + q });
  // strapped-on mine cap with a fuse
  s.part('#48566f', { bone: 'body', gl: 0.65 }).ell([0, 0.8, -0.06], [0.27, 0.17, 0.27]).tor([0, 0.77, -0.05], 0.28, 0.035, { rot: [-8, 0, 0] }).con([0.18, 0.86, -0.06], [0.24, 0.96, -0.06], 0.04, 0.03, 0.01, { rep: { n: 5, c: [0, 0, -0.06] } });
  s.part('#d8c49a', { bone: 'fuse', ol: 0.5 }).tube([[0, 0.94, -0.08], [0.03, 1.06, -0.12], [-0.03, 1.15, -0.1]], 0.022); s.part('#ff7a2e', { bone: 'fuse', em: 1, ol: 0 }).sph([-0.03, 1.17, -0.1], 0.042); s.point('spark', 'fuse', [-0.03, 1.18, -0.1]);
  return s;
}
function drifter() {
  const s = new Sculpt('drifter', { mat: 'skin', size: 1.5, ground: false, e: 1.4 }); s.bone('body', 'root', [0, 1.0, 0]).bone('bell', 'body', [0, 1.0, 0]);
  s.part('#ff8dbb', { bone: 'bell', gl: 0.8, k: 0.04, g2: [1.35, 0.9, '#c04fa8'], disp: (x, y, z) => 0.018 * Math.cos(Math.atan2(x, z) * 8) * Math.max(0, 1.3 - y), cf: (x, y, z, c) => Math.cos(Math.atan2(x, z) * 8) > 0.86 && y < 1.33 ? mixc(c, [1, 0.88, 0.8], 0.7) : c }).ell([0, 1.02, 0], [0.5, 0.42, 0.5]).ell([0, 0.78, 0], [0.44, 0.28, 0.44], { op: 'sub', k: 0.05 }).box([0, 0.5, 0], [0.7, 0.32, 0.7], 0.01, { op: 'sub', k: 0.06 });
  s.part(AQUA, { bone: 'body', em: 0.9, ol: 0, cn: 0 }).ell([0, 0.95, 0], [0.2, 0.17, 0.2]).sph([0, 0.8, 0], 0.11, { k: 0.05 }); const sp = s.part(AQUA, { bone: 'bell', em: 0.8, ol: 0 }); for (let i = 0; i < 8; i++) sp.sph([Math.cos(i * 0.785 + 0.39) * 0.435, 1.13, Math.sin(i * 0.785 + 0.39) * 0.435], 0.035);
  const t = s.part('#ffb7d2', { gl: 0.5, thin: 1 }), t2 = s.part(AQUA, { em: 0.6, ol: 0.3, thin: 1 });
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, c = Math.cos(a), z = Math.sin(a), r = 0.28; s.bone('t' + i, 'body', [c * r, 0.85, z * r]).bone('u' + i, 't' + i, [c * r * 1.1, 0.45, z * r * 1.1]); t.tube([[c * r, 0.88, z * r], [c * r * 1.25, 0.65, z * r * 1.25], [c * r * 1.1, 0.45, z * r * 1.1]], 0.05, 0.036, { bone: 't' + i }).tube([[c * r * 1.1, 0.45, z * r * 1.1], [c * r * 0.85, 0.25, z * r * 0.85], [c * r * 1.15, 0.05, z * r * 1.15]], 0.036, 0.012, { bone: 'u' + i }); t2.sph([c * r * 1.15, 0.05, z * r * 1.15], 0.035, { bone: 'u' + i }); }
  eyes(s, [0.16, 1.0, 0.43], 0.055, { bone: 'bell', col: '#2a1240', pupil: 0 });
  return s;
}
function bruiser() {
  const s = new Sculpt('bruiser', { mat: 'chitin', size: 2.6, e: 1.8 }); s.bone('body', 'root', [0, 0.8, 0]).bone('shell', 'body', [0, 1.0, -0.35]);
  for (const [x, q] of SIDES) { s.bone('claw' + q, 'body', [0.6 * x, 0.85, 0.35]).bone('pin' + q, 'claw' + q, [0.85 * x, 0.85, 0.85]).bone('eye' + q, 'body', [0.2 * x, 1.05, 0.5]); for (let i = 0; i < 2; i++) s.bone('leg' + i + q, 'body', [0.5 * x, 0.6, 0.1 - i * 0.4]); }
  const B = '#7a4bb0'; s.part(B, { bone: 'body', gl: 0.5, k: 0.15, g2: [1.2, 0.5, PLUM2], cf: spots(3, 0.3, '#b48ae0', 0.6) }).ell([0, 0.82, 0.12], [0.62, 0.42, 0.55]).ell([0, 0.98, 0.42], [0.36, 0.26, 0.24]).ell([0, 0.72, 0.5], [0.3, 0.14, 0.2]);
  s.part(INK, { bone: 'body', ol: 0 }).ell([0, 0.8, 0.68], [0.23, 0.07, 0.07]); const te = s.part('#fff3d0', { bone: 'body', ol: 0.4 }); for (const x of [-0.15, -0.05, 0.05, 0.15]) te.con([x, 0.85, 0.7], [x, 0.76, 0.73], 0.035, 0.006, 0.004);
  const st = s.part(B, { k: 0.04 }); for (const [x, q] of SIDES) st.cap([0.2 * x, 1.05, 0.45], [0.24 * x, 1.36, 0.6], 0.08, 0.06, { bone: 'eye' + q }); eyes(s, [0.24, 1.43, 0.62], 0.13, { bones: 'eye', px: 1.04 });
  const lg = s.part(PLUM2, { gl: 0.4 }); for (const [x, q] of SIDES) for (let i = 0; i < 2; i++) crabLeg(lg, x, [0.5, 0.62, 0.1 - i * 0.4], [0.95, 0.85, 0.2 - i * 0.6], [1.12, 0.0, 0.3 - i * 0.75], 0.13, 'leg' + i + q);
  const ar = s.part(B, { k: 0.08 }); for (const [x, q] of SIDES) ar.cap([0.55 * x, 0.85, 0.35], [0.85 * x, 0.8, 0.65], 0.17, 0.15, { bone: 'claw' + q }); claw(s, 1, [0.86, 0.8, 0.95], 0.4, 'clawL', 'pinL', CORAL, '#96304a'); claw(s, -1, [-0.84, 0.8, 0.88], 0.32, 'clawR', 'pinR', CORAL, '#96304a');
  // barrel shell, tipped back
  const A = [0, 0.95, -0.28], Z = [0, 1.75, -1.0], v = [0, 0.744, -0.669]; const along = (x, y, z) => (y - A[1]) * v[1] + (z - A[2]) * v[2];
  s.part('#a8643c', { bone: 'shell', gl: 0.15, k: 0.1, cw: 0.1, disp: (x, y, z) => { const t = along(x, y, z), py = y - A[1] - v[1] * t, pz = z - A[2] - v[2] * t; const a = Math.atan2(x, py * v[2] * -1 + pz * v[1]); return -0.09 * (1 - ((t - 0.53) / 0.6) ** 2) + 0.022 * Math.max(0, Math.cos(a * 14) * 6 - 5); }, cf: (x, y, z, c) => { const k = noise3(Math.round(Math.atan2(x, z + 0.7) * 6) * 3, 0, 1) * 0.16; return c.map((q) => q * (1 + k)); } }).con(A, Z, 0.52, 0.52, 0.03);
  s.part('#53617d', { bone: 'shell', gl: 0.6 }).con([0, 1.09, -0.41], [0, 1.18, -0.49], 0.64, 0.645, 0.02).con([0, 1.52, -0.8], [0, 1.6, -0.87], 0.645, 0.63, 0.02); s.part('#e8dcc0', { bone: 'shell', ol: 0.5 }).sph([0.4, 1.5, -0.3], 0.1).sph([0.5, 1.36, -0.36], 0.07).sph([-0.45, 1.62, -0.5], 0.09).sph([-0.3, 1.72, -0.42], 0.06);
  return s;
}
function hatchguard() {
  const s = new Sculpt('hatchguard', { mat: 'chitin', size: 1.9, e: 1.6 }); s.bone('hips', 'root', [0, 0.7, 0]).bone('chest', 'hips', [0, 0.95, 0]).bone('head', 'chest', [0, 1.36, 0.04]).bone('tail', 'hips', [0, 0.72, -0.18]).bone('tail2', 'tail', [0, 0.45, -0.5]);
  for (const [x, q] of SIDES) s.bone('arm' + q, 'chest', [0.32 * x, 1.25, 0]).bone('fore' + q, 'arm' + q, [0.5 * x, 1.0, 0.12]).bone('thigh' + q, 'hips', [0.16 * x, 0.66, 0]).bone('shin' + q, 'thigh' + q, [0.2 * x, 0.36, 0.02]).bone('ant' + q, 'head', [0.06 * x, 1.6, 0.16]);
  s.bone('shield', 'foreL', [0.52, 0.9, 0.42]).bone('wpn', 'foreR', [-0.54, 0.86, 0.2]);
  const L = '#3a62b0', L2 = '#223a78', J = '#ff8a5c'; const seg = (x, y) => 0.014 * Math.sin(y * 52);
  s.part(L, { bone: 'chest', gl: 0.65, k: 0.08, g2: [1.4, 0.6, L2], disp: seg }).ell([0, 1.1, 0], [0.31, 0.3, 0.24]).ell([0, 0.78, 0], [0.22, 0.2, 0.19], { bone: 'hips' }).ell([0.3, 1.27, 0], [0.16, 0.12, 0.15], { mx: 1 });
  s.part(J, { bone: 'chest', gl: 0.4 }).ell([0, 1.06, 0.12], [0.2, 0.24, 0.15]).ell([0, 0.78, 0.08], [0.15, 0.14, 0.14], { bone: 'hips' });
  s.part(L, { bone: 'tail', gl: 0.6, k: 0.04, g2: [0.75, 0.2, L2] }).ell([0, 0.66, -0.26], [0.19, 0.15, 0.15]).ell([0, 0.52, -0.42], [0.165, 0.13, 0.13]).ell([0, 0.36, -0.55], [0.14, 0.11, 0.12], { bone: 'tail2' }).ell([0, 0.22, -0.68], [0.2, 0.04, 0.14], { bone: 'tail2', rot: [30, 0, 0] });
  const lm = s.part(L, { gl: 0.6, k: 0.03 }); for (const [x, q] of SIDES) lm.cap([0.32 * x, 1.25, 0], [0.5 * x, 1.0, 0.1], 0.09, 0.075, { bone: 'arm' + q }).cap([0.5 * x, 1.0, 0.1], [0.53 * x, 0.88, 0.24], 0.085, 0.075, { bone: 'fore' + q }).cap([0.16 * x, 0.66, 0], [0.2 * x, 0.36, 0.03], 0.1, 0.075, { bone: 'thigh' + q }).cap([0.2 * x, 0.36, 0.03], [0.21 * x, 0.08, -0.02], 0.08, 0.055, { bone: 'shin' + q }).ell([0.22 * x, 0.05, 0.07], [0.085, 0.052, 0.17], { bone: 'shin' + q });
  const jt = s.part(J, { gl: 0.4 }); for (const [x, q] of SIDES) jt.sph([0.5 * x, 1.0, 0.1], 0.088, { bone: 'fore' + q }).sph([0.2 * x, 0.36, 0.03], 0.088, { bone: 'shin' + q });
  s.part(L, { bone: 'head', gl: 0.7, k: 0.05, g2: [1.7, 1.35, L2] }).ell([0, 1.5, 0.04], [0.19, 0.2, 0.22]).cap([0, 1.6, 0.18], [0, 1.68, 0.42], 0.07, 0.008).ell([0, 1.42, 0.2], [0.12, 0.08, 0.09]); eyes(s, [0.15, 1.54, 0.16], 0.058, { bone: 'head' });
  const an = s.part(J, { ol: 0.5 }); for (const [x, q] of SIDES) an.tube([[0.06 * x, 1.6, 0.18], [0.2 * x, 1.9, 0.18], [0.42 * x, 2.0, -0.1], [0.55 * x, 1.85, -0.4]], 0.018, 0.007, { bone: 'ant' + q });
  // ship's hatch as a shield, porthole in the middle
  const C = [0.5, 0.95, 0.5]; s.part('#b26a3e', { bone: 'shield', gl: 0.2, cw: 0.1, disp: (x) => 0.012 * Math.max(0, Math.cos((x - 0.5) * 38) * 5 - 4), cf: (x, y, z, c) => c.map((q) => q * (1 + 0.16 * noise3(Math.round((x - 0.5) * 6.05) * 4.3, 1, 1))) }).ext(C, [[-0.42, 0.45], [-0.3, 0.6], [0.3, 0.6], [0.42, 0.45], [0.42, -0.55], [0.3, -0.66], [-0.3, -0.66], [-0.42, -0.55]], 0.04, 0.02);
  s.part('#5a6b88', { bone: 'shield', gl: 0.7 }).box([0.5, 1.34, 0.53], [0.43, 0.05, 0.04], 0.014).box([0.5, 0.5, 0.53], [0.43, 0.05, 0.04], 0.014).sph([0.83, 1.34, 0.57], 0.026).sph([0.17, 1.34, 0.57], 0.026).sph([0.83, 0.5, 0.57], 0.026).sph([0.17, 0.5, 0.57], 0.026); s.part('#e6b552', { bone: 'shield', gl: 0.95 }).tor([0.5, 0.95, 0.55], 0.17, 0.035, { rot: [90, 0, 0] }); s.part(AQUA, { bone: 'shield', em: 0.7, ol: 0 }).ell([0.5, 0.95, 0.54], [0.155, 0.155, 0.03]);
  s.part('#8a5638', { bone: 'wpn', noao: 1 }).cap([-0.54, 0.86, -0.5], [-0.54, 0.86, 0.95], 0.026); s.part('#8fa0bd', { bone: 'wpn', gl: 0.9, noao: 1 }).ext([-0.54, 0.86, 1.13], [[0, 0.3], [0.09, 0.02], [0.05, -0.2], [-0.05, -0.2], [-0.09, 0.02]], 0.026, 0.008, { rot: [90, 0, 0] }).tube([[-0.54, 0.86, 0.98], [-0.54, 0.7, 1.0], [-0.54, 0.62, 0.88]], 0.028, 0.008);
  const h = s.part(L, { gl: 0.5 }); for (const [x, q] of SIDES) h.sph([0.54 * x, 0.86, x > 0 ? 0.32 : 0.24], 0.09, { bone: 'fore' + q });
  return s;
}
function cantor() {
  const s = new Sculpt('cantor', { mat: 'skin', size: 1.8, ground: false, e: 1.4 }); s.bone('body', 'root', [0, 1.05, 0]).bone('shell', 'body', [0, 1.35, -0.12]).bone('halo', 'body', [0, 2.0, -0.1]);
  // spiral shell
  const sh = s.part('#fbe7c6', { bone: 'shell', gl: 0.55, k: 0.05, cw: 0.12, cf: (x, y, z, c) => { const a = Math.atan2(y - 1.42, z + 0.2), r = Math.hypot(y - 1.42, z + 0.2); return soft(c, [0.80, 0.33, 0.25], Math.sin(a * 9 + r * 14), 0.13, 0.55); } });
  for (let i = 0; i < 26; i++) { const t = i / 25, a = -0.9 + t * 8.2, r = 0.36 * Math.exp(-t * 1.75), w = 0.3 * Math.exp(-t * 1.6); sh.ell([0, 1.42 + Math.sin(a) * r, -0.2 + Math.cos(a) * r], [w * 0.92, w, w], { k: 0.04 }); }
  s.part('#5cc9c4', { bone: 'body', gl: 0.5, k: 0.07, g2: [1.3, 0.85, '#2c6f8f'] }).ell([0, 1.12, 0.12], [0.25, 0.25, 0.24]).ell([0, 1.0, 0.0], [0.2, 0.22, 0.2]); eyes(s, [0.15, 1.18, 0.3], 0.072, { col: '#fff2a8' });
  s.part('#f2c14e', { bone: 'halo', em: 0.75, ol: 0.3 }).tor([0, 2.02, -0.1], 0.3, 0.022, { rot: [-14, 0, 0] }).sph([0, 2.1, 0.19], 0.045).cap([0.29, 2.02, -0.1], [0.4, 2.02, -0.1], 0.016, 0.004, { rep: { n: 10, c: [0, 0, -0.1] } });
  const rb = s.part('#7b2f63', { gl: 0.1, thin: 1, g2: [1.0, 0.2, '#c9457a'], disp: (x, y, z) => 0.03 * Math.cos(Math.atan2(x, z) * 7) * Math.max(0, 1 - y) }); rb.con([0, 1.0, 0.0], [0, 0.32, -0.02], 0.2, 0.42, 0.03, { bone: 'body' }).con([0, 0.85, 0], [0, 0.2, -0.02], 0.12, 0.37, 0.02, { op: 'sub' });
  const t = s.part('#8fe6d8', { gl: 0.5, thin: 1 }); for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.085; s.bone('t' + i, 'body', [x, 0.98, 0.26]); t.tube([[x, 1.0, 0.24], [x * 1.5, 0.82, 0.38], [x * 1.9, 0.62, 0.36], [x * 1.7, 0.5, 0.44]], 0.045, 0.014, { bone: 't' + i }); }
  return s;
}
function lurefiend() {
  const s = new Sculpt('lurefiend', { mat: 'fish', size: 1.8, e: 1.4 }); s.bone('body', 'root', [0, 0.95, 0]).bone('jaw', 'body', [0, 0.82, -0.05]).bone('lure1', 'body', [0, 1.45, 0.1]).bone('lure2', 'lure1', [0, 1.85, 0.42]).bone('tail', 'body', [0, 0.95, -0.42]);
  for (const [x, q] of SIDES) s.bone('thigh' + q, 'body', [0.28 * x, 0.75, -0.12]).bone('shin' + q, 'thigh' + q, [0.42 * x, 0.52, 0.18]).bone('foot' + q, 'shin' + q, [0.4 * x, 0.18, -0.16]).bone('fin' + q, 'body', [0.42 * x, 0.92, 0.05]);
  const N = '#2b6a80', N2 = '#173a55', cf = spots(5, 0.32, '#53b8b0', 0.6);
  s.part(N, { bone: 'body', gl: 0.55, k: 0.1, g2: [1.4, 0.8, N2], cf }).ell([0, 1.08, -0.03], [0.44, 0.4, 0.46]).ell([0, 1.16, 0.3], [0.33, 0.2, 0.2]).ell([0, 0.86, 0.42], [0.34, 0.16, 0.34], { op: 'sub', k: 0.05 }).cap([0, 1.42, -0.05], [0, 1.55, -0.3], 0.06, 0.012, { k: 0.05 }).cap([0, 1.3, -0.28], [0, 1.4, -0.52], 0.06, 0.012, { k: 0.05 });
  s.part('#ff4f86', { bone: 'body', em: 0.25, ol: 0 }).ell([0, 0.92, 0.12], [0.31, 0.2, 0.3]); s.part(N2, { bone: 'jaw', gl: 0.5, k: 0.05, cf }).ell([0, 0.68, 0.12], [0.38, 0.17, 0.42]).ell([0, 0.83, 0.2], [0.32, 0.15, 0.36], { op: 'sub', k: 0.04 });
  const up = s.part('#fff6da', { bone: 'body', ol: 0.35 }), dn = s.part('#fff6da', { bone: 'jaw', ol: 0.35 }); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.5, L = 0.13 + 0.07 * ((i * 7) % 3) / 2; up.con([Math.sin(a) * 0.34, 1.03, 0.1 + Math.cos(a) * 0.38], [Math.sin(a) * 0.33, 1.03 - L, 0.12 + Math.cos(a) * 0.39], 0.035, 0.004, 0.003); dn.con([Math.sin(a + 0.13) * 0.34, 0.74, 0.1 + Math.cos(a + 0.13) * 0.4], [Math.sin(a + 0.13) * 0.33, 0.74 + L, 0.12 + Math.cos(a + 0.13) * 0.41], 0.035, 0.004, 0.003); }
  eyes(s, [0.27, 1.26, 0.3], 0.095, { col: '#ff5a6e' }); s.part(N, { ol: 0.6 }).tube([[0, 1.42, 0.12], [0, 1.72, 0.18], [0, 1.85, 0.42]], 0.032, 0.022, { bone: 'lure1' }).tube([[0, 1.85, 0.42], [0, 1.84, 0.62], [0, 1.7, 0.72]], 0.022, 0.016, { bone: 'lure2' }); s.part(GLOW, { bone: 'lure2', em: 1, ol: 0 }).sph([0, 1.64, 0.73], 0.085); s.point('lure', 'lure2', [0, 1.64, 0.73]);
  const lg = s.part(N, { gl: 0.5, k: 0.05, cf }); for (const [x, q] of SIDES) lg.cap([0.28 * x, 0.75, -0.12], [0.44 * x, 0.54, 0.18], 0.17, 0.09, { bone: 'thigh' + q }).cap([0.44 * x, 0.54, 0.18], [0.4 * x, 0.18, -0.16], 0.085, 0.06, { bone: 'shin' + q }).ell([0.42 * x, 0.05, 0.04], [0.13, 0.05, 0.25], { bone: 'foot' + q });
  const fn = s.part('#53b8b0', { thin: 1, gl: 0.3 }); for (const [x, q] of SIDES) fn.ell([0.55 * x, 0.95, 0.05], [0.18, 0.13, 0.03], { bone: 'fin' + q, rot: [0, 40 * x, 25 * x] }); fn.cap([0, 0.98, -0.4], [0, 1.0, -0.62], 0.12, 0.06, { bone: 'tail' }).ell([0, 1.04, -0.78], [0.03, 0.26, 0.18], { bone: 'tail', k: 0.04 });
  return s;
}
function slick() {
  const s = new Sculpt('slick', { mat: 'fish', size: 2.2, ground: false }); const P = []; for (let i = 0; i < 7; i++) P.push([0, 0.35, 0.95 - i * 0.36]); s.bone('b0', 'root', P[0]); for (let i = 1; i < 7; i++) s.bone('b' + i, 'b' + (i - 1), P[i]); s.bone('jaw', 'b0', [0, 0.3, 0.9]);
  const R = [0.2, 0.215, 0.2, 0.18, 0.15, 0.11, 0.06], C = '#2c8a6c'; const b = s.part(C, { gl: 0.8, k: 0.12, g2: [0.5, 0.2, '#e8f08a'], cw: 0.08, cf: (x, y, z, c) => soft(c, [0.07, 0.2, 0.25], Math.sin(z * 17 + 1.6 * Math.abs(x)), 0.20, 0.62, soft(0, 1, y, 0.27, 0.36)), jb: 0.16 }); for (let i = 0; i < 6; i++) b.cap(P[i], P[i + 1], R[i], R[i + 1], { bone: 'b' + i });
  b.ell([0, 0.38, 1.12], [0.19, 0.15, 0.26], { bone: 'b0' }); s.part('#e8f08a', { bone: 'jaw', gl: 0.6 }).ell([0, 0.25, 1.12], [0.16, 0.075, 0.24]); s.part('#b0305a', { bone: 'b0', ol: 0 }).ell([0, 0.3, 1.15], [0.155, 0.05, 0.22]);
  const tt = s.part('#fffbe0', { bone: 'b0', ol: 0.3 }); for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.4; tt.con([Math.sin(a) * 0.145, 0.33, 1.13 + Math.cos(a) * 0.2], [Math.sin(a) * 0.145, 0.23, 1.14 + Math.cos(a) * 0.21], 0.02, 0.003, 0.002); } eyes(s, [0.13, 0.46, 1.17], 0.06, { bone: 'b0' });
  const f = s.part('#ffd34d', { thin: 1, em: 0.25 }); for (let i = 0; i < 6; i++) f.ell([0, 0.35 + R[i] + 0.05, P[i][2] - 0.2], [0.018, 0.13 * (1 - i * 0.1), 0.24], { bone: 'b' + i, k: 0.03 });
  return s;
}
function raft() {
  const s = new Sculpt('raft', { size: 3.2 }); s.bone('sail', 'root', [0, 0.5, -0.3]); const w = s.part('#9a6240', { gl: 0.1, cw: 0.1 }); for (let i = 0; i < 6; i++) w.box([(i - 2.5) * 0.42, 0.38 + (i % 3) * 0.02, (i % 2) * 0.12 - 0.05], [0.195, 0.06, 1.35 - (i % 3) * 0.12], 0.03, { rot: [0, (i % 3 - 1) * 2, 0], col: ['#9a6240', '#b57a4c', '#7f4f3a'][i % 3] });
  s.part('#7f4f3a').box([0, 0.3, 0.8], [1.3, 0.06, 0.1], 0.02).box([0, 0.3, -0.8], [1.3, 0.06, 0.1], 0.02); const b = s.part('#c98743', { gl: 0.2 }); for (const [x] of SIDES) b.con([1.15 * x, 0.12, -0.9], [1.15 * x, 0.12, -0.05], 0.24, 0.24, 0.05).con([1.15 * x, 0.12, 0.1], [1.15 * x, 0.12, 0.95], 0.24, 0.24, 0.05);
  s.part('#7f4f3a', { bone: 'sail' }).cap([0, 0.4, -0.3], [0.05, 2.7, -0.4], 0.07, 0.05).cap([-0.85, 2.35, -0.36], [0.9, 2.4, -0.4], 0.045); s.part('#6d4aa0', { bone: 'sail', thin: 1, cw: 0.15, disp: (x, y) => 0.02 * Math.sin(x * 9), cf: (x, y, z, c) => { const r = Math.hypot(x, y - 1.62); return (r < 0.32 && r > 0.22) || (r < 0.1) ? [0.86, 1, 0.45] : c; } }).ext([0, 1.65, -0.28], [[-0.78, 0.7], [0.82, 0.72], [0.74, 0.1], [0.8, -0.55], [0.45, -0.4], [0.2, -0.68], [-0.15, -0.45], [-0.45, -0.7], [-0.72, -0.5], [-0.66, 0.1]], 0.03, 0.012, { rot: [-4, 0, 0] });
  return s;
}
// ---- bosses ----
function hullabaloo() {
  const s = new Sculpt('hullabaloo', { mat: 'chitin', size: 7, detail: 1.35 }); s.bone('body', 'root', [0, 2.0, 0]).bone('shell', 'body', [0, 2.6, -0.8]).bone('bell', 'shell', [0, 6.15, -2.2]);
  for (const [x, q] of SIDES) { s.bone('claw' + q, 'body', [1.5 * x, 2.0, 1.0]).bone('pin' + q, 'claw' + q, [2.3 * x, 2.1, 2.4]).bone('eye' + q, 'body', [0.55 * x, 2.6, 1.4]).bone('gun' + q, 'shell', [1.55 * x, 3.0, -1.0]); for (let i = 0; i < 3; i++) s.bone('leg' + i + q, 'body', [1.2 * x, 1.6, 0.5 - i * 0.8]); }
  const B = '#7c3f9c'; s.part(B, { bone: 'body', gl: 0.5, k: 0.4, g2: [3, 1.2, PLUM2], cf: spots(1.1, 0.28, '#c07ae0', 0.6), disp: (x, y, z) => 0.04 * noise3(x * 2.4, y * 2.4, z * 2.4) }).ell([0, 2.0, 0.2], [1.6, 1.0, 1.4]).ell([0, 2.35, 1.05], [0.95, 0.68, 0.65]).ell([0, 1.65, 1.2], [0.8, 0.4, 0.55]);
  s.part(INK, { bone: 'body', ol: 0 }).ell([0, 1.95, 1.72], [0.62, 0.2, 0.18]); const te = s.part('#fff0c8', { bone: 'body', ol: 0.5 }); for (let i = 0; i < 7; i++) te.con([(i - 3) * 0.17, 2.08, 1.8 - Math.abs(i - 3) * 0.05], [(i - 3) * 0.16, 1.82 + (i % 2) * 0.06, 1.88 - Math.abs(i - 3) * 0.05], 0.085, 0.012, 0.01);
  const st = s.part(B, { k: 0.1 }); for (const [x, q] of SIDES) st.cap([0.5 * x, 2.6, 1.2], [0.68 * x, 3.5, 1.75], 0.22, 0.17, { bone: 'eye' + q }); eyes(s, [0.68, 3.68, 1.8], 0.36, { bones: 'eye', px: 1.03 });
  const lg = s.part(PLUM2, { gl: 0.4 }); for (const [x, q] of SIDES) for (let i = 0; i < 3; i++) crabLeg(lg, x, [1.2, 1.6, 0.5 - i * 0.8], [2.5, 2.35 - i * 0.12, 0.9 - i * 1.35], [3.05, 0, 1.2 - i * 1.7], 0.32, 'leg' + i + q);
  const ar = s.part(B, { k: 0.2 }); for (const [x, q] of SIDES) ar.cap([1.35 * x, 2.0, 0.95], [2.2 * x, 1.9, 1.75], 0.42, 0.38, { bone: 'claw' + q }); claw(s, 1, [2.3, 1.95, 2.7], 1.08, 'clawL', 'pinL', CORAL, '#8d2c4c'); claw(s, -1, [-2.25, 1.95, 2.45], 0.85, 'clawR', 'pinR', CORAL, '#8d2c4c');
  // the ship's stern it lives in
  const W1 = '#b56a3c', W2 = '#7c4430', plank = (x, y, z) => 0.03 * Math.max(0, Math.cos(y * 17) * 6 - 5); const hull = s.part(W1, { bone: 'shell', gl: 0.15, cw: 0.08, k: 0.12, disp: plank, cf: (x, y, z, c) => c.map((q) => q * (1 + 0.15 * noise3(Math.round(y * 2.7) * 7.1, Math.round(x + z * 0.8) * 3.3, 2))) });
  hull.box([0, 3.5, -1.5], [1.45, 1.35, 1.7], 0.35).box([0, 4.7, -2.1], [1.55, 0.75, 1.15], 0.2).ell([0, 2.5, -1.3], [1.35, 0.9, 1.9], { k: 0.4 }).box([0, 3.0, 0.9], [1.1, 1.0, 0.9], 0.3, { op: 'sub', k: 0.3 });
  s.part(W2, { bone: 'shell', gl: 0.2 }).box([0, 4.02, -2.0], [1.72, 0.1, 1.35], 0.05).box([0, 5.45, -2.1], [1.72, 0.1, 1.3], 0.05).box([1.62, 4.75, -2.1], [0.09, 0.7, 1.22], 0.04, { mx: 1 }).box([0, 5.8, -3.3], [1.7, 0.07, 0.07], 0.03).box([1.6, 5.8, -2.2], [0.07, 0.07, 1.15], 0.03, { mx: 1 }).cap([1.6, 5.45, -3.3], [1.6, 5.8, -3.3], 0.07, 0.07, { mx: 1 }).cap([0.55, 5.45, -3.3], [0.55, 5.8, -3.3], 0.06, 0.06, { mx: 1 }).cap([1.6, 5.45, -1.1], [1.6, 5.8, -1.1], 0.07, 0.07, { mx: 1 });
  const wn = s.part('#ffcf66', { bone: 'shell', em: 0.9, ol: 0, cn: 0 }), fr = s.part('#e6b552', { bone: 'shell', gl: 0.7 }); for (const x of [-0.95, 0, 0.95]) { wn.box([x, 4.75, -3.24], [0.28, 0.36, 0.06], 0.05); fr.box([x, 4.75, -3.26], [0.36, 0.44, 0.05], 0.05).box([x, 4.75, -3.26], [0.28, 0.36, 0.2], 0.03, { op: 'sub' }).box([x, 4.75, -3.29], [0.025, 0.36, 0.03], 0.01).box([x, 4.75, -3.29], [0.28, 0.025, 0.03], 0.01); } for (const [x] of SIDES) for (const z of [-2.6, -1.7]) { wn.box([1.71 * x, 4.75, z], [0.05, 0.3, 0.24], 0.04); }
  const g = s.part('#46526b', { gl: 0.75 }); for (const [x, q] of SIDES) g.con([1.3 * x, 3.15, -1.0], [2.35 * x, 3.2, -0.75], 0.3, 0.24, 0.05, { bone: 'gun' + q }).tor([2.32 * x, 3.2, -0.76], 0.22, 0.07, { bone: 'gun' + q, rot: [0, 14 * x, 90] }); s.point('gunL', 'gunL', [2.5, 3.2, -0.7]).point('gunR', 'gunR', [-2.5, 3.2, -0.7]);
  s.part(W2, { bone: 'shell' }).cap([0, 5.4, -2.2], [0, 6.9, -2.3], 0.13, 0.09).cap([0, 6.6, -2.3], [0, 6.55, -1.75], 0.07, 0.06); s.part('#f0c04c', { bone: 'bell', gl: 0.95, em: 0.1 }).con([0, 6.42, -1.75], [0, 6.0, -1.75], 0.12, 0.3, 0.06).tor([0, 6.0, -1.75], 0.3, 0.05).sph([0, 5.95, -1.75], 0.09);
  const bn = s.part('#efe3c8', { bone: 'shell', ol: 0.5 }); [[1.4, 2.9, 0.1, .22], [1.5, 3.3, -0.1, .16], [-1.45, 3.1, 0.05, .2], [-1.3, 2.7, 0.2, .15], [1.45, 2.6, -1.9, .2], [-1.5, 2.8, -2.1, .24], [0.8, 4.0, 0.15, .14], [-0.6, 4.05, 0.15, .17]].forEach(([x, y, z, r]) => bn.con([x * 0.95, y, z], [x * 1.08, y + 0.04, z + r * 0.4], r, r * 0.55, r * 0.2));
  return s;
}
function bellwether() {
  const s = new Sculpt('bellwether', { mat: 'fish', size: 6.5, detail: 1.35 }); s.bone('body', 'root', [0, 3.1, 0]).bone('jaw', 'body', [0, 2.7, -0.2]).bone('lure1', 'body', [0, 4.9, 0.3]).bone('lure2', 'lure1', [0, 6.5, 1.3]).bone('bell', 'lure2', [0, 6.2, 2.7]).bone('tail', 'body', [0, 3.2, -1.7]).bone('tail2', 'tail', [0, 3.3, -2.7]);
  for (const [x, q] of SIDES) s.bone('thigh' + q, 'body', [1.0 * x, 2.4, -0.4]).bone('shin' + q, 'thigh' + q, [1.55 * x, 1.6, 0.6]).bone('foot' + q, 'shin' + q, [1.45 * x, 0.55, -0.6]).bone('fin' + q, 'body', [1.55 * x, 3.1, 0.2]);
  const N = '#1f7f86', N2 = '#123f5e', cf = spots(1.3, 0.3, '#ffc46b', 0.65);
  s.part(N, { bone: 'body', gl: 0.55, k: 0.35, g2: [4.6, 2.6, N2], cf, disp: (x, y, z) => 0.05 * noise3(x * 2, y * 2, z * 2) }).ell([0, 3.6, -0.1], [1.6, 1.4, 1.75]).ell([0, 3.95, 1.0], [1.25, 0.75, 0.75]).ell([0, 2.75, 1.5], [1.25, 0.6, 1.25], { op: 'sub', k: 0.18 });
  for (let i = 0; i < 5; i++) s.part('#ffc46b', { bone: 'body', gl: 0.3, thin: 1 }).ell([0, 4.95 - i * i * 0.07, -0.2 - i * 0.38], [0.06, 0.55 - i * 0.05, 0.22], { rot: [-25 - i * 8, 0, 0] });
  s.part('#ff3f74', { bone: 'body', em: 0.35, ol: 0 }).ell([0, 3.0, 0.45], [1.15, 0.75, 1.05]); s.part(N2, { bone: 'jaw', gl: 0.5, k: 0.18, cf }).ell([0, 2.15, 0.45], [1.4, 0.62, 1.6]).ell([0, 2.7, 0.75], [1.18, 0.55, 1.35], { op: 'sub', k: 0.14 }); s.part('#ff6a90', { bone: 'jaw', gl: 0.6 }).ell([0, 2.35, 0.9], [0.6, 0.16, 0.85]);
  const up = s.part('#fff3cf', { bone: 'body', ol: 0.5 }), dn = s.part('#fff3cf', { bone: 'jaw', ol: 0.5 }); for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.6, L = 0.5 + 0.35 * ((i * 7) % 4) / 3; up.con([Math.sin(a) * 1.25, 3.42, 0.35 + Math.cos(a) * 1.45], [Math.sin(a) * 1.22, 3.42 - L, 0.42 + Math.cos(a) * 1.5], 0.13, 0.012, 0.01); dn.con([Math.sin(a + 0.12) * 1.25, 2.4, 0.4 + Math.cos(a + 0.12) * 1.5], [Math.sin(a + 0.12) * 1.22, 2.4 + L, 0.48 + Math.cos(a + 0.12) * 1.55], 0.13, 0.012, 0.01); }
  eyes(s, [1.02, 4.25, 1.05], 0.36, { col: '#ff6a5a' }); s.part(N, { ol: 0.7, k: 0.1 }).tube([[0, 4.8, 0.3], [0, 5.9, 0.5], [0, 6.5, 1.3]], 0.15, 0.11, { bone: 'lure1' }).tube([[0, 6.5, 1.3], [0, 6.75, 2.1], [0, 6.35, 2.7]], 0.11, 0.08, { bone: 'lure2' });
  s.part('#f4c553', { bone: 'bell', gl: 0.95, em: 0.25, k: 0.05 }).lat([0, 5.5, 2.7], [[0, 0.75], [0.2, 0.72], [0.32, 0.5], [0.38, 0.2], [0.55, 0], [0.45, -0.03], [0.28, 0.2], [0.22, 0.5], [0, 0.6]], 0.02).tor([0, 5.52, 2.7], 0.53, 0.05); s.part(GLOW, { bone: 'bell', em: 1, ol: 0 }).sph([0, 5.45, 2.7], 0.2); s.point('bell', 'bell', [0, 5.6, 2.7]);
  const lg = s.part(N, { gl: 0.5, k: 0.15, cf }); for (const [x, q] of SIDES) lg.cap([1.0 * x, 2.4, -0.4], [1.55 * x, 1.6, 0.6], 0.6, 0.34, { bone: 'thigh' + q }).cap([1.55 * x, 1.6, 0.6], [1.45 * x, 0.55, -0.6], 0.32, 0.22, { bone: 'shin' + q }).ell([1.5 * x, 0.18, 0.1], [0.5, 0.18, 0.95], { bone: 'foot' + q });
  const fn = s.part('#ffc46b', { thin: 1, gl: 0.3 }); for (const [x, q] of SIDES) fn.ell([2.05 * x, 3.2, 0.1], [0.7, 0.5, 0.1], { bone: 'fin' + q, rot: [0, 35 * x, 20 * x] }); s.part(N, { gl: 0.5, k: 0.2, cf }).cap([0, 3.3, -1.5], [0, 3.35, -2.7], 0.7, 0.32, { bone: 'tail' }); fn.ell([0, 3.5, -3.35], [0.1, 1.05, 0.7], { bone: 'tail2' });
  return s;
}
function rime() {
  const s = new Sculpt('rime', { mat: 'ice', size: 6.5, ground: false, detail: 1.3 }); s.bone('body', 'root', [0, 3.2, 0]).bone('shell', 'body', [0, 4.2, -0.6]).bone('halo', 'body', [0, 6.4, -0.4]);
  const sh = s.part('#bfe9ff', { bone: 'shell', gl: 0.95, k: 0.12, cw: 0.1, cf: (x, y, z, c) => { const a = Math.atan2(y - 4.5, z + 0.9), r = Math.hypot(y - 4.5, z + 0.9); return soft(c, [0.36, 0.5, 0.86], Math.sin(a * 9 + r * 4), 0.18, 0.60); } }); for (let i = 0; i < 26; i++) { const t = i / 25, a = -0.9 + t * 8.2, r = 1.25 * Math.exp(-t * 1.75), w = 1.08 * Math.exp(-t * 1.6); sh.ell([0, 4.5 + Math.sin(a) * r, -0.9 + Math.cos(a) * r], [w * 0.92, w, w], { k: 0.12 }); }
  const cr = s.part('#e6f8ff', { bone: 'shell', gl: 1, em: 0.15, k: 0.02 }); for (let i = 0; i < 11; i++) { const a = 0.3 + i * 0.28, r = 1.9, L = 0.8 + 0.5 * ((i * 5) % 3) / 2, y = 4.5 + Math.sin(a) * r, z = -0.9 - Math.cos(a) * r, x = ((i % 3) - 1) * 0.5; cr.con([x * 0.8, y, z], [x * 1.4, y + Math.sin(a) * L, z - Math.cos(a) * L], 0.26, 0.02, 0.01); }
  s.part('#6f86d8', { bone: 'body', gl: 0.6, k: 0.2, g2: [4.2, 2.6, '#3c3f8f'] }).ell([0, 3.5, 0.5], [0.95, 0.95, 0.9]).ell([0, 3.0, 0], [0.75, 0.9, 0.75]); eyes(s, [0.52, 3.75, 1.15], 0.27, { col: '#b8fff2' }); s.part('#4b3fa0', { bone: 'body' }).ell([0.5, 4.03, 1.15], [0.4, 0.14, 0.32], { mx: 1, rot: [12, 0, -14] });
  s.part('#b8fff2', { bone: 'halo', em: 0.9, ol: 0 }).tor([0, 6.5, -0.4], 1.0, 0.07, { rot: [-14, 0, 0] }).con([1.0, 6.5, -0.4], [1.5, 6.5, -0.4], 0.09, 0.01, 0.01, { rep: { n: 12, c: [0, 0, -0.4] } });
  s.part('#3c3f8f', { thin: 1, bone: 'body', g2: [3, 0.6, '#a7c8ff'], disp: (x, y, z) => 0.1 * Math.cos(Math.atan2(x, z) * 9) * Math.max(0, 1.1 - y / 3) }).con([0, 3.0, 0], [0, 0.7, -0.1], 0.75, 1.7, 0.08).con([0, 2.6, 0], [0, 0.4, -0.1], 0.45, 1.55, 0.06, { op: 'sub' });
  const t = s.part('#9fd8ff', { gl: 0.6, thin: 1 }); for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.3; s.bone('t' + i, 'body', [x, 3.0, 0.95]).bone('u' + i, 't' + i, [x * 2.0, 1.9, 1.3]); t.tube([[x, 3.05, 0.9], [x * 1.6, 2.5, 1.35], [x * 2.0, 1.9, 1.3]], 0.17, 0.11, { bone: 't' + i }).tube([[x * 2.0, 1.9, 1.3], [x * 2.2, 1.4, 1.25], [x * 1.9, 1.0, 1.55]], 0.11, 0.03, { bone: 'u' + i }); }
  return s;
}
function undertow() {
  const s = new Sculpt('undertow', { mat: 'chitin', size: 7.5, detail: 1.3 }); s.bone('body', 'root', [0, 1.6, 0]).bone('mantle', 'body', [0, 3.4, -0.4]).bone('tipb', 'mantle', [0, 5.6, -1.4]).bone('beak', 'body', [0, 1.4, 1.5]); for (const [x, q] of SIDES) s.bone('fin' + q, 'mantle', [0.9 * x, 5.4, -1.3]);
  const K = '#b23a55', K2 = '#4c1f56', cf = spots(1.1, 0.28, '#ff9a6b', 0.7);
  s.part(K, { bone: 'body', gl: 0.6, k: 0.4, g2: [5.5, 0.6, K2], cf, disp: (x, y, z) => 0.06 * noise3(x * 1.7, y * 1.7, z * 1.7) }).ell([0, 1.9, 0], [1.75, 1.35, 1.65]).ell([0, 0.7, 0], [2.0, 0.8, 1.9]).ell([0, 3.9, -0.55], [1.4, 1.75, 1.3], { bone: 'mantle' }).cap([0, 4.9, -0.95], [0, 7.4, -2.3], 1.05, 0.12, { bone: 'tipb' }).ell([0.95, 2.75, 1.0], [0.75, 0.3, 0.6], { mx: 1, rot: [18, 0, -20], k: 0.2 });
  const f = s.part('#ff9a6b', { gl: 0.3, thin: 1 }); for (const [x, q] of SIDES) f.ext([0.3 * x, 5.8, -1.65], [[0, 1.3], [0.55, 0.7], [2.05, -0.85], [1.3, -0.95], [0, -1.4]].map(([a, b]) => [a * x, b]), 0.14, 0.12, { bone: 'fin' + q, rot: [-28, 0, 0] }); eyes(s, [0.95, 2.3, 1.2], 0.52, { px: 1.06, col: '#ffe95a' });
  s.part('#2a1a38', { bone: 'beak', gl: 0.8, k: 0.05 }).con([0, 1.5, 1.3], [0, 1.05, 2.25], 0.5, 0.05, 0.03).con([0, 1.0, 1.3], [0, 0.9, 2.0], 0.42, 0.06, 0.03); s.part('#8fa0bd', { bone: 'body', gl: 0.7 }).tor([0, 1.05, 0], 1.95, 0.09, { rot: [4, 0, 3] });
  const ch = s.part('#8fa0bd', { bone: 'body', gl: 0.7 }); for (let i = 0; i < 6; i++) ch.tor([-1.3 + i * 0.18, 1.6 - i * 0.24, 1.35 + i * 0.05], 0.15, 0.05, { rot: [90 * (i % 2), 0, 40] });
  return s;
}
function tentacle() {
  const s = new Sculpt('tentacle', { mat: 'chitin', size: 6, detail: 1.1 }); const n = 8, P = []; for (let i = 0; i <= n; i++) P.push([0, i * 0.8, 0]); s.bone('b0', 'root', P[0]); for (let i = 1; i < n; i++) s.bone('b' + i, 'b' + (i - 1), P[i]);
  const R = (i) => 0.62 * (1 - i / n) ** 0.8 + 0.09, t = s.part('#b23a55', { gl: 0.6, k: 0.25, jb: 0.3, g2: [5.5, 0, '#4c1f56'], cf: spots(1.3, 0.28, '#ff9a6b', 0.7) }), u = s.part('#ffc2a0', { gl: 0.4, ol: 0.4 }); for (let i = 0; i < n; i++) { t.cap(P[i], P[i + 1], R(i), R(i + 1), { bone: 'b' + i }); for (const y of [0.2, 0.6]) for (const [x] of SIDES) { const r = R(i + y); u.tor([x * r * 0.4, P[i][1] + y * 0.8 + 0.05, r * 0.98], r * 0.24, r * 0.11, { bone: 'b' + i, rot: [90, 0, 0] }); } }
  return s;
}
export default () => [scuttlet(), inkjack(), gulper(), drifter(), bruiser(), hatchguard(), cantor(), lurefiend(), slick(), raft(), hullabaloo(), bellwether(), rime(), undertow(), tentacle()];
