// Camera moments: the flight over a map when a voyage begins, a boss walking on, the last look when it is over.
// One picture fills the whole screen, however many people are playing, and any key or tap ends it.
const { sin, cos, min, max, hypot, PI } = Math, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ez = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// evenly spaced points along a lane, with the corners rounded off
function rail(pts, step = 2.5) { const P = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(L / step)); for (let k = 0; k < n; k++) P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } P.push(pts.at(-1)); for (let r = 0; r < 6; r++) for (let i = 1; i < P.length - 1; i++) P[i] = [(P[i - 1][0] + 2 * P[i][0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * P[i][1] + P[i + 1][1]) / 4]; return P; }
const on = (P, s) => { const i = cl(s, 0, P.length - 1.001), k = Math.floor(i), f = i - k, a = P[k], b = P[min(P.length - 1, k + 1)]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
export const MOMENTS = {
  // from the gate the Murk will use, down its road to the lamp, and round behind the Keeper
  fly(G) {
    const w = G.w, L = w.plan.lanes.find((l) => !l.swim && !l.air) || w.plan.lanes[0] || w.lanes[0], P = rail(L.pts), n = P.length - 1, home = () => G.cams[Math.max(0, G.players.findIndex((p) => p.dev.type !== 'bot'))], sm = { p: null, l: null }, y = (q) => max(w.g.h(q[0], q[1]), w.water);
    return { dur: 5.4, slow: 0, view(t, dt) { const u = cl(t / 4.1), s = (0.02 + 0.66 * (u * 0.55 + 0.45 * ez(u))) * n, q = on(P, s), f = on(P, s + 5.5), g = y(q); let pos = [q[0], g + 7.4 - 2.6 * u, q[1]], look = [f[0], y(f) + 1.2 + 0.8 * u, f[1]]; const e = 1 - Math.exp(-dt * 4); sm.p = sm.p ? mix(sm.p, pos, e) : pos; sm.l = sm.l ? mix(sm.l, look, e) : look; const c = home(), k = ez(cl((t - 3.9) / 1.5)); return { pos: mix(sm.p, c.pos, k), look: mix(sm.l, c.look, k), fov: 62 + (c.fov - 62) * k }; } };
  },
  // low on its own road, in front of it, creeping closer
  boss(G, o) {
    const e = o.e, w = G.w, H = max(2.6, e.d.h * e.k), P = e.lane && e.kind !== 'undertow' ? rail(e.lane.pts) : rail([[e.x, e.z], [w.lamp.x, w.lamp.z]]), side = Math.random() < 0.5 ? 1 : -1; let i0 = 0, bd = 1e9; P.forEach((p, i) => { const d = hypot(p[0] - e.x, p[1] - e.z); if (d < bd) { bd = d; i0 = i; } });
    return { dur: 3.3, slow: 0.12, view(t) { const u = ez(cl(t / 3.3)), D = H * (1.15 - 0.30 * u) + e.r + 1.5, q = on(P, i0 + D / 2.5), n = on(P, i0 + D / 2.5 + 1), dx = n[0] - q[0], dz = n[1] - q[1], l = hypot(dx, dz) || 1, k = side * (1.5 - 1.1 * u), x = q[0] - dz / l * k, z = q[1] + dx / l * k, g = max(w.g.h(x, z), w.water); return { pos: [x, max(g + 0.95, e.y + H * 0.22), z], look: [e.x, e.y + H * (0.50 + 0.05 * u), e.z], fov: 58, roll: side * 0.05 * (1 - u) }; } };
  },
  // over the Keeper's shoulder while somebody is speaking; stays until it is put away
  talk(G, o) { const f = o.f, h = o.h, a = Math.atan2(h.x - f.x, h.z - f.z), side = 1, T = { p: null, l: null }, c = G.cams[h.pi]; return { dur: 1e9, slow: 1, view(t, dt) { const D = 2.0 + f.h * 0.42, b = a + 0.30 * side, pos = [f.x + sin(b) * D, f.y + f.h * 0.80, f.z + cos(b) * D], look = [f.x + cos(a) * 0.10 * side, f.y + f.h * 0.70, f.z - sin(a) * 0.10 * side], e = 1 - Math.exp(-dt * 7); T.p = T.p ? mix(T.p, pos, e) : c.pos; T.l = T.l ? mix(T.l, look, e) : c.look.map((v, i) => c.pos[i] + (v - c.pos[i]) * 0.3); return { pos: T.p, look: T.l, fov: 48 }; } }; },
  // round the lamp and the crew while they cheer, or back and away from it while it dies
  end(G, o) { const L = G.w.lamp, h = G.w.heroes[0], a0 = Math.atan2(h.x - L.x, h.z - L.z); return { dur: o.win ? 3.4 : 1.6, slow: 1, view(t) { const a = a0 + (o.win ? 0.5 - t * 0.24 : 0.2 + t * 0.10), D = o.win ? 11.5 - t * 0.9 : 9 + t * 2.4, x = L.x + sin(a) * D, z = L.z + cos(a) * D, g = G.w.g.h(x, z); return { pos: [x, max(g + 1.4, L.y + (o.win ? 2.6 + t * 0.5 : 2.2 + t)), z], look: [L.x + (h.x - L.x) * 0.25, L.y + 2.4, L.z + (h.z - L.z) * 0.25], fov: 58 }; } }; } };
// ---- the opening: five shots in the harbour, told in captions ----
// each shot: how long, what is said, where the camera is at u (0 to 1) of the way through, and what happens when it starts
export const OPENING = [
  [5.2, 'Every harbour has a lamp. Ours has never gone out.', (G, u, L, y) => ({ pos: [L.x + 30 - 9 * u, y + 9 - 2.4 * u, L.z + 34 - 11 * u], look: [L.x - 4, y + 5.2, L.z], fov: 50 })],
  [4.6, 'The sea remembers light. It wants it back.', (G, u, L, y) => { const a = 0.5 + u * 0.85; return { pos: [L.x + Math.sin(a) * (6.4 - u * 1.1), y + 2.1 + u * 2.2, L.z + Math.cos(a) * (6.4 - u * 1.1)], look: [L.x, y + 4.5 + u * 0.4, L.z], fov: 46 }; }],
  [5.4, 'So every night, when the tide turns, the Murk comes up to take it.', (G, u, L, y, S) => ({ pos: [S[0] - 3.4 + 1.4 * u, 2.55 + 0.15 * u, S[1] - 6.6 + 1.6 * u], look: [S[0] + 0.6, 1.5 + 0.5 * u, S[1] + 2], fov: 52 }), 'murk'],
  [5.2, 'And every night, somebody has to stand in front of it.', (G, u, L, y, S, K) => ({ pos: [K[0] + 2.7 - 5.2 * u, y + 0.75 + 0.45 * u, K[1] + 5.9 - 0.9 * u], look: [K[0] + 0.7 - 1.4 * u, y + 1.35, K[1] - 0.6], fov: 50 }), 'crew'],
  [3.4, 'Tonight that is you.', (G, u, L, y, S, K) => ({ pos: [K[0] + 0.2, y + 1.2 + 0.25 * u, K[1] + 6.4 - 1.5 * u], look: [K[0], y + 1.45, K[1]], fov: 44 })]];
export class Cine {
  constructor(G, kind, o = {}) { this.G = G; this.kind = kind; this.t = 0; Object.assign(this, MOMENTS[kind](G, o)); this.o = o; }
  // returns false when it is over
  tick(dt) { this.t += dt; this.now = this.view(this.t, dt); return this.t < this.dur; }
}
