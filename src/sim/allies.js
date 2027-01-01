// Ghost deckhands: raised by Nan Morrow or kept by a Deckhand Locker. They hold ground, soak blows and fight.
import { hyp, wrap } from './world.js'; import { srcOf } from './towers.js';
const { sin, cos, min, max, PI } = Math, D = { role: 'ally', r: 0.42, h: 1.65 };
// o: x, z, pi, S, elem, hp, dmg, life?, lead (a Keeper) or home (a contraption), slot
export function add(w, o) { const a = { uid: w.nid++, ally: 1, d: D, k: 'deckhand', y: w.g.at(o.x, o.z), vx: 0, vz: 0, yaw: 0, max: o.hp, t: 0, cd: 0.5, atk: 9, flash: 0, tgt: null, life: 1e9, down: 0, ...o }; w.allies.push(a); w.ev('rise', { x: a.x, y: a.y, z: a.z }); return a; }
export function hit(w, a, dmg) { if (a.gone) return; a.hp -= dmg * w.dmgK; a.flash = 1; if (a.hp <= 0) { a.gone = 1; w.ev('fade', { x: a.x, y: a.y, z: a.z }); } }
export function update(w, a, dt) {
  a.t += dt; a.atk += dt; a.cd -= dt; a.flash = max(0, a.flash - dt * 5); if (a.t > a.life || (a.home && a.home.gone) || (a.lead && a.lead.down > 0)) { a.gone = 1; w.ev('fade', { x: a.x, y: a.y, z: a.z }); return; }
  const O = a.home || a.lead, ang = a.home ? a.home.yaw + (a.slot - 0.5) * 1.5 : (a.lead.face || 0) + (a.slot - 1) * 1.15 + PI * 0.12, R = a.home ? 2.1 : 2.4, px = O.x + sin(ang) * R, pz = O.z + cos(ang) * R, leash = a.home ? 7.5 : 11;
  if (!a.tgt || a.tgt.dead || a.tgt.hide || (a.scan = (a.scan || 0) - dt) <= 0) { a.scan = 0.35; let b = null, bd = 1e9; w.near(O.x, O.z, leash, (e) => { if (e.d.fly && e.y - a.y > 2.2) return; const d = hyp(e.x - a.x, e.z - a.z); if (d < bd) { bd = d; b = e; } }); a.tgt = b; }
  const e = a.tgt, tx = e ? e.x : px, tz = e ? e.z : pz, dx = tx - a.x, dz = tz - a.z, d = hyp(dx, dz) || 1, stop = e ? e.r + 0.95 : 0.35, sp = d > stop ? min(6.4, 2 + (d - stop) * 4) : 0, k = min(1, dt * 9); a.vx += (dx / d * sp - a.vx) * k; a.vz += (dz / d * sp - a.vz) * k; a.x += a.vx * dt; a.z += a.vz * dt;
  for (const o of w.allies) if (o !== a && !o.gone) { const ox = a.x - o.x, oz = a.z - o.z, l = hyp(ox, oz) || 0.01; if (l < 0.85) { a.x += ox / l * (0.85 - l) * 0.5; a.z += oz / l * (0.85 - l) * 0.5; } } w.push(a, 0.4); w.pushTowers(a, 0.4, true); const g = max(w.g.at(a.x, a.z, a.y + 0.8), w.water - 0.4); a.y += (g - a.y) * min(1, dt * 12); if (d > 0.3) a.yaw = wrap(a.yaw + wrap(Math.atan2(dx, dz) - a.yaw) * min(1, dt * 10));
  if (e && d < e.r + 1.35 && a.cd <= 0) { a.cd = 0.95 / (1 + (a.home?.G.swift || 0)); a.atk = 0; w.hurt(e, a.dmg, { ...(a.home ? srcOf(a.home) : { pi: a.pi, S: a.S, elem: a.elem || 'spirit', prime: 4 }), from: [a.x, a.z], knock: 2.5, quiet: Math.random() > 0.6 }); w.ev('hit', { x: e.x, y: e.y + e.d.h * 0.5, z: e.z, elem: 'spirit' }); }
}
