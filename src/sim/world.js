// Mission state and rules. No DOM, no three.js: the same code runs headless in tests.
import { HEROES, TOWERS, TIER, ENEMIES, MISSIONS, PORT, MAP_IDS, DIFFS, MUTES, ELEM, GIFTS, CREW } from './data.js';
import { rollItem, rollGlass } from './profile.js';
import * as H from './heroes.js'; import * as T from './towers.js'; import * as E from './enemies.js'; import * as A from './allies.js';
export const hyp = Math.hypot, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a = 1, b = 0) => b + Math.random() * (a - b), wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const GRAV = 22;

export class World {
  // players: [{ hero, stats(heroId) => derived stats, bot }]
  constructor(o) {
    this.map = o.map; this.g = o.ground; this.mode = o.mode || 'voyage'; this.diff = DIFFS[o.diff || 0]; this.mis = MISSIONS[o.map.id] || PORT; this.home = this.mode === 'harbour'; this.meter = o.players.map(() => ({ sum: 0, t: 0, idle: 9, top: 0 })); this.tier = this.diff.id; this.mk = this.mis.k ** this.diff.gap; this.mutes = Object.keys(MUTES).filter((k) => MUTES[k].from <= this.tier); this.met = new Set(); this.np = o.players.length; this.crew = globalThis.TW_CREW?.[this.np] || CREW[this.home ? 1 : this.np]; this.events = []; this.tail = 0; this.t = 0; this.nid = 1;
    this.phase = 'build'; this.wave = 0; this.waves = this.mode === 'night' ? [] : this.mis.waves; this.tide = this.waveDef(0)[0]; this.water = this.map.tide[this.tide]; this.phaseT = 0; this.over = null;
    this.lampMax = this.mis.lampHp; this.lamp = { x: this.map.lamp[0], z: this.map.lamp[1], y: this.g.h(...this.map.lamp), hp: this.lampMax, r: 2.15, h: 4.6, hit: 0 };
    this.enemies = []; this.allies = []; this.towers = []; this.shots = []; this.zones = []; this.picks = []; this.queue = []; this.links = []; this.rigMax = this.mis.rig + 8 * (this.np - 1); this.rig = 0; this.total = 0; this.dead = 0; this.boss = null;
    this.stats = o.players.map(() => ({ dmg: 0, kills: 0, tdmg: 0, built: 0, up: 0, heal: 0, downs: 0, crit: 0 })); this.haul = o.players.map(() => []); this.xp = o.players.map(() => 0); this.salvage = o.players.map(() => Math.round(this.mis.salvage * (1 + 0.07 * this.tier) / 10) * 10); this.counts = {};
    this._colliders(); this._lanes(); this.g.floats = (this.map.floes || []).map(([x, z, r]) => ({ x, z, r, y: -9, on: false })); this._floes();
    this.heroes = o.players.map((p, i) => H.make(this, i, p)); this.ready = o.players.map((p) => false); this._forecast(); this._wrecks(); this.snap = null; this.save(); if (this.home) this._yard();
  }
  get live() { return this.phase === 'wave' || this.home; }
  _yard() { // practice buoys: one big one and four small ones, always back on their feet
    const [cx, cz, yaw] = this.map.spots?.yard || [this.lamp.x, this.lamp.z + 9, 0], c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b, k] of [[0, 0.6, 1.5], [-2.6, 1.6, 1], [2.6, 1.6, 1], [-1.3, 2.9, 1], [1.3, 2.9, 1]]) { const x = cx + a * c + b * s, z = cz - a * s + b * c, e = E.make(this, 'dummy', null, { x, z, k, quiet: 1 }); e.yaw = yaw + Math.PI; e.hx = x; e.hz = z; }
  }
  // keeper: the Keeper behind whatever is being worked out right now (themselves, or their contraption). Events, shots and zones carry it, so that the picture can follow the skin
  ev(t, o) { if (this.events.length < 400) this.events.push(this.keeper ? { t, keeper: this.keeper, ...o } : { t, ...o }); }
  say(text, o = {}) { this.ev('say', { text, ...o }); }
  cnt(k, n = 1) { this.counts[k] = (this.counts[k] || 0) + n; }
  _colliders() { // scenery footprints on a coarse grid
    const C = []; for (const p of this.map.props) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), y0 = p.y ?? this.g.h(p.x, p.z), hh = p.hgt || 3 * p.s; if (p.float || p.far) continue; if (p.box) C.push({ x: p.x, z: p.z, hx: p.box[0] * p.s, hz: p.box[1] * p.s, c, s, r: hyp(...p.box) * p.s, y0, y1: y0 + hh }); else if (p.c) C.push({ x: p.x, z: p.z, r: p.c, y0, y1: y0 + hh }); if (p.col) for (const [dx, dz, r] of p.col) C.push({ x: p.x + dx * c + dz * s, z: p.z - dx * s + dz * c, r, y0, y1: y0 + 6 }); }
    if (this.home) for (const k in this.map.spots?.folk || {}) { const [x, z] = this.map.spots.folk[k], y = this.g.h(x, z); C.push({ x, z, r: 0.42, y0: y, y1: y + 2 }); }
    this.cols = C; this.cg = new Map(); for (const c of C) for (let i = Math.floor((c.x - c.r - 1) / 4); i <= Math.floor((c.x + c.r + 1) / 4); i++) for (let j = Math.floor((c.z - c.r - 1) / 4); j <= Math.floor((c.z + c.r + 1) / 4); j++) { const k = i * 1000 + j; if (!this.cg.has(k)) this.cg.set(k, []); this.cg.get(k).push(c); }
  }
  _lanes() { this.lanes = this.map.lanes.map((l) => { const n = [0]; for (let i = 1; i < l.pts.length; i++) n.push(n[i - 1] + hyp(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1])); return { ...l, cum: n, len: n[n.length - 1] }; }); this.air = this.map.fly.map((p, i) => { const pts = [p, [this.lamp.x, this.lamp.z]], L = hyp(p[0] - this.lamp.x, p[1] - this.lamp.z); return { id: 'air' + i, pts, cum: [0, L], len: L, w: 6, air: 1 }; }); }
  open(l, tide = this.tide) { return l.when ? l.when[tide] : 1; }
  _floes() { for (const f of this.g.floats) { f.on = this.water > 1.0; f.y = f.on ? this.water + 0.44 : -9; } }
  waveDef(i) {
    if (this.mode !== 'night') return this.waves[Math.min(i, this.waves.length - 1)];
    while (this.waves.length <= i) { // the Long Night writes itself
      const n = this.waves.length, tide = ['mid', 'low', 'high'][(n + (Math.random() < 0.3 ? 1 : 0)) % 3], b = 14 + n * 5.5, m = {}; const put = (k, c) => { c = Math.round(c); if (c > 0) m[k] = c; };
      put('scuttlet', b * 0.6); if (n > 0) put('inkjack', b * 0.14); if (tide === 'high') { put('slick', b * 0.35); put('raft', b / 16); put('drifter', b * 0.2); } else { if (n > 1) put('gulper', b * 0.16); if (n > 2) put('hatchguard', b * 0.12); } if (n > 2) put('bruiser', b / 24); if (n > 3) put('cantor', b / 20); if (n > 3) put('lurefiend', b / 22); if (n % 5 === 4) m[['hullabaloo', 'bellwether', 'rime'][Math.floor(n / 5) % 3]] = 1; this.waves.push([tide, m]);
    } return this.waves[i];
  }
  get hpK() { return this.diff.hp * this.mk; }
  get dmgK() { return this.diff.dmg * this.crew.dmg * Math.sqrt(this.mk) * (1 + 0.05 * this.wave) * this.fury; }
  get lampK() { return this.diff.lamp * this.crew.lamp * Math.sqrt(this.mk) * (1 + 0.05 * this.wave) * this.fury; }
  get fury() { return this.phase === 'wave' ? 1 + Math.max(0, this.phaseT - 270) / 40 : 1; } // a wave that drags on turns on the lamp, so nobody is stuck in a fight they can neither win nor lose
  get lastWave() { return this.mode === 'night' ? 1e9 : this.waves.length - 1; }
  _forecast() { // which lanes the coming wave will use, and how much of it
    const [tide, mix, only] = this.waveDef(this.wave); let L = this.lanes.filter((l) => this.open(l, tide) > 0); if (only) L = L.filter((l) => only.includes(l.id)); this.plan = { tide, mix, lanes: L, boss: Object.keys(mix).find((k) => ENEMIES[k].boss), wave: this.wave }; this.plan.queue = this.home ? [] : E.schedule(this, mix, L);
  }
  _wrecks() { // salvage exposed by the low tide
    this.picks = this.picks.filter((p) => p.k !== 'chest'); if (this.tide !== 'low') return; const b = this.map.bounds; let n = 0;
    for (let i = 0; i < 900 && n < 3; i++) { const x = rnd(b[2], b[0]), z = rnd(b[3], b[1]), h = this.g.h(x, z); if (h < this.map.tide.low + 0.12 || h > this.map.tide.mid - 0.2 || hyp(x - this.lamp.x, z - this.lamp.z) < 13 || this.g.flat(x, z, 1) > 0.5 || this.blocked(x, z, 1.1, h) || this.picks.some((p) => p.k === 'chest' && hyp(p.x - x, p.z - z) < 12)) continue; this.picks.push({ id: this.nid++, k: 'chest', x, z, y: h, yaw: rnd(6.28), t: 0 }); n++; }
  }
  // ---- queries ----
  near(x, z, r, f) { for (const e of this.enemies) if (!e.dead && !e.hide && hyp(e.x - x, e.z - z) < r + e.r) f(e); }
  sight(x0, y0, z0, x1, y1, z1) { for (const t of [0.2, 0.4, 0.6, 0.8]) if (this.g.h(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) > y0 + (y1 - y0) * t + 0.5) return false; return true; }
  blocked(x, z, r, y) { const l = this.cg.get(Math.floor(x / 4) * 1000 + Math.floor(z / 4)); if (l) for (const c of l) { if (y > c.y1 - 0.2) continue; const dx = x - c.x, dz = z - c.z; if (c.hx) { const a = Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), b = Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz); if (a * a + b * b < r * r) return true; } else if (hyp(dx, dz) < c.r + r) return true; } return hyp(x - this.lamp.x, z - this.lamp.z) < this.lamp.r + r; }
  push(o, r) { // slide a body out of scenery, the lamp and contraptions
    const l = this.cg.get(Math.floor(o.x / 4) * 1000 + Math.floor(o.z / 4)); if (l) for (const c of l) { if (o.y > c.y1 - 0.3 || o.y + 2 < c.y0) continue; let dx = o.x - c.x, dz = o.z - c.z; if (c.hx) { const a = dx * c.c - dz * c.s, b = dx * c.s + dz * c.c, qa = clamp(a, -c.hx, c.hx), qb = clamp(b, -c.hz, c.hz); let ex = a - qa, ez = b - qb, d = hyp(ex, ez); if (d >= r) continue; if (d < 1e-4) { const pa = c.hx - Math.abs(a), pb = c.hz - Math.abs(b); if (pa < pb) { ex = Math.sign(a) || 1; ez = 0; d = -pa; } else { ex = 0; ez = Math.sign(b) || 1; d = -pb; } } else { ex /= d; ez /= d; } const m = r - d; o.x += (ex * c.c + ez * c.s) * m; o.z += (-ex * c.s + ez * c.c) * m; } else { const d = hyp(dx, dz) || 1e-3, m = c.r + r - d; if (m > 0) { o.x += dx / d * m; o.z += dz / d * m; } } }
    { const dx = o.x - this.lamp.x, dz = o.z - this.lamp.z, d = hyp(dx, dz) || 1e-3, m = this.lamp.r + r - d; if (m > 0) { o.x += dx / d * m; o.z += dz / d * m; } }
  }
  pushTowers(o, r, wallsOnly) { let hit = null; for (const t of this.towers) { if (t.d.kind === 'trap' || (wallsOnly && t.d.kind !== 'wall') || o.y > t.y + 1.5) continue; const dx = o.x - t.x, dz = o.z - t.z; if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue; if (t.d.w) { const c = Math.cos(t.yaw), s = Math.sin(t.yaw), a = dx * c - dz * s, b = dx * s + dz * c, qa = clamp(a, -t.d.w + 0.35, t.d.w - 0.35); const ex = a - qa, d = hyp(ex, b) || 1e-3, m = 0.4 + r - d; if (m > 0) { const nx = ex / d, nz = b / d; o.x += (nx * c + nz * s) * m; o.z += (-nx * s + nz * c) * m; hit = t; } } else { const d = hyp(dx, dz) || 1e-3, m = t.d.r * 0.85 + r - d; if (m > 0) { o.x += dx / d * m; o.z += dz / d * m; hit = t; } } } return hit; }
  // ---- damage ----
  hurt(e, dmg, s = {}) { // s: { pi, tower, elem, crit, knock, dx, dz, up, wet, burn, stun, slow, quiet, from:[x,z], prime: seconds, det: 1 = finisher, gain: nerve, ab: 1 = ability }
    if (e.dead || e.hide) return 0; const S = s.S; let crit = false; if (s.wet) e.wet = Math.max(e.wet, s.wet); if (S && s.pi !== undefined && !s.quiet && Math.random() < S.crit + (s.critP || 0)) { crit = true; dmg *= 1.75 + (S.critD || 0) + (s.critD || 0); }
    if (S?.perks.bell && this.phase === 'wave' && this.phaseT < 15) dmg *= 1.3; if (s.elem === 'storm' && e.wet > 0) dmg *= 1.5; if (e.d.boss && s.stun) s.stun *= 0.25; if (e.vuln > 0) dmg *= 1.6; if (e.mark > 0) dmg *= e.markK || 1.2; if (e.hex > 0) dmg *= 1.15;
    if (e.d.shield && !e.rout && !s.pierceShield && s.from && !e.stun && e.air <= 0) { const a = Math.abs(wrap(Math.atan2(s.from[0] - e.x, s.from[1] - e.z) - e.yaw)); if (a < 1.1) { dmg *= 1 - e.d.shield; this.ev('block', { x: e.x + Math.sin(e.yaw) * 0.8, y: e.y + 1, z: e.z + Math.cos(e.yaw) * 0.8 }); if (s.knock) s = { ...s, knock: s.knock * 0.3, stun: 0 }; } }
    if (e.mute === 'warded') { dmg *= s.tower ? 0.3 : 1.3; if (s.tower && !s.quiet && Math.random() < 0.25) this.ev('block', { x: e.x, y: e.y + e.d.h * 0.6, z: e.z, k: 'ward' }); } if (e.armor) dmg *= 1 - e.armor; if (e.sh > 0) { const a = Math.min(e.sh, dmg); e.sh -= a; dmg -= a * 0.8; }
    e.hp -= dmg; e.flash = Math.max(e.flash, s.quiet ? 0.28 : 1); e.hurtT = 0; if (s.pi !== undefined) { const st = this.stats[s.pi], real = Math.min(dmg, dmg + Math.min(0, e.hp)); if (s.tower) { st.tdmg += real; s.tower.dealt += real; } else { st.dmg += real; e.aggro = s.pi; e.aggT = 4; const h = this.heroes[s.pi]; if (!s.quiet) { h.flare = Math.min(100, h.flare + 0.35 * (S ? S.regen / 6 : 1)); if (s.gain && h.gainN < 3) { h.gainN++; h.nerve = Math.min(100, h.nerve + s.gain); } } if (S?.perks.thief) H.heal(this, h, real * 0.03, true); } if (e.kind === 'dummy') { const m = this.meter[s.pi]; if (m.idle > 4) { m.sum = m.t = 0; } m.sum += dmg; m.idle = 0; m.top = Math.max(m.top, dmg); } }
    if (!s.quiet || crit) this.ev('num', { x: e.x, y: e.y + e.d.h * e.k + 0.2, z: e.z, n: Math.max(1, Math.round(dmg)), crit, elem: s.elem, tw: !!s.tower, pi: s.pi, id: e.id, ab: s.ab ? 1 : 0 });
    if (s.burn && e.wet <= 0) { e.burn = Math.max(e.burn, 4); e.burnD = Math.max(e.burnD, s.burn); e.burnBy = s; } if (s.elem === 'flame') e.frozen = 0; const ck = 1 / this.fury; if (s.stun) e.stun = Math.max(e.stun, s.stun * (e.d.big ? 0.5 : 1) * ck); if (s.slow) { e.slow = Math.max(e.slow, s.slow); e.slowT = Math.max(e.slowT, 1); } if (s.hex) e.hex = Math.max(e.hex || 0, 3);
    if (s.knock && !e.d.still) { const m = s.knock * ck * (e.d.boss ? 0.04 : e.d.big ? 0.25 : 1); let dx = s.dx, dz = s.dz; if (dx === undefined) { dx = e.x - (s.from?.[0] ?? e.x); dz = e.z - (s.from?.[1] ?? e.z); } const l = hyp(dx, dz) || 1; e.kx += dx / l * m; e.kz += dz / l * m; } if (s.up && !e.d.boss && !e.d.fly && !e.d.still) { e.vy = Math.max(e.vy, s.up * (e.d.big ? 0.35 : 1)); e.air = Math.max(e.air, 0.05); }
    // spliced and perk extras
    if (!s.echo && S && !s.quiet) { if (S.perks.ember && !s.tower && Math.random() < 0.12 && e.wet <= 0) { e.burn = 4; e.burnD = Math.max(e.burnD, 8 * S.dmg); e.burnBy = s; } if ((S.perks.eelskin && !s.tower && Math.random() < 0.1) || s.arc) this.arc(e, dmg * (s.arc || 0.5), { ...s, arc: 0, echo: 1, elem: 'storm', knock: 0, up: 0 }, 1, 5.5); if (s.frag) { let n = 0; this.near(e.x, e.z, 2.3, (q) => { if (q !== e && n < 5) { n++; this.hurt(q, dmg * s.frag, { ...s, frag: 0, arc: 0, echo: 1, quiet: 1, knock: 0, up: 0 }); } }); if (n) this.ev('spark', { x: e.x, y: e.y + e.d.h * 0.5, z: e.z, r: 2 }); } }
    if (s.hs) e.hs = Math.max(e.hs || 0, s.hs); if (s.pi !== undefined && (!s.tower || s.gl)) { if (s.det && e.prime > 0) this.burst(e, s); else if (s.prime) { if (!(e.prime > 0)) this.ev('prime', { x: e.x, y: e.y + e.d.h * e.k, z: e.z, elem: s.pe || this.heroes[s.pi].d.elem }); e.prime = Math.max(e.prime || 0, s.prime); e.primeE = s.pe || this.heroes[s.pi].d.elem; } }
    if (e.kind === 'dummy') { e.hp = e.max; e.sh = 0; } else if (e.hp <= 0 && !e.dead) E.kill(this, e, s); return dmg;
  }
  // a finisher on a primed enemy: a named blast, and every primed neighbour goes off in turn
  burst(e, s) {
    const el = e.primeE, h = this.heroes[s.pi], S = s.S || h.S; e.prime = 0; if (this.t - (h.chT ?? -9) > 1.3) h.chain = 0; h.chT = this.t; const n = ++h.chain, cross = el !== h.d.elem ? 1.5 : 1, r = (el === 'powder' ? 4 : 3.1) + (h.S.burstR || 0), D = 58 * S.abil * (h.S.burst || 1) * cross * (1 + Math.min(n - 1, 14) * 0.05) * (el === 'powder' ? 1.3 : 1), q = { pi: s.pi, S, elem: el, echo: 1, ab: 1, from: [e.x, e.z] }, x = e.x, z = e.z, next = [];
    h.flare = Math.min(100, h.flare + 1.4); h.nerve = Math.min(100, h.nerve + (el === 'steam' ? 5 : 2)); h.best = Math.max(h.best || 0, n); this.ev('combo', { x, y: e.y + e.d.h * e.k * 0.5, z, elem: el, n, pi: s.pi, r, cross: cross > 1 ? h.d.elem : null });
    const fx = el === 'iron' ? { stun: 0.9 } : el === 'flame' ? { burn: 7 * S.abil } : el === 'wind' ? { up: 6 } : el === 'steam' ? { knock: 9, up: 3 } : el === 'bloom' ? { slow: 0.5, stun: 0.35 } : el === 'powder' ? { knock: 5 } : {}; if (el === 'iron') e.sh = 0;
    if (!e.dead) this.hurt(e, D, { ...q, ...fx, hs: 0.07 }); this.near(x, z, r, (o) => { if (o === e) return; this.hurt(o, D * 0.32, { ...q, ...fx, ...(el === 'wind' ? { knock: 7, dx: x - o.x, dz: z - o.z } : {}) }); if (o.prime > 0) next.push(o); });
    if (el === 'storm') this.arc(e, D * 0.4, { ...q, knock: 0 }, 3, 7); else if (el === 'spirit') { H.heal(this, h, h.S.hp * 0.012, true); if (n % 3 === 1) H.wisp(this, [x, e.y + 1.2, z], { vx: rnd(6, -6), vy: 6, vz: rnd(6, -6) }, D * 0.5, { ...q, echo: 1 }, null); } else if (el === 'bloom') for (const o of this.heroes) if (hyp(o.x - x, o.z - z) < 14) H.heal(this, o, o.S.hp * 0.010, true);
    next.forEach((o, i) => this.zone({ k: 'none', x: 0, y: 0, z: 0, life: 0.07 + i * 0.045, every: 99, tick: 99, end: (w) => { if (o.prime > 0) w.burst(o, s); } }));
  }
  arc(from, dmg, s, jumps, range, seen = new Set([from])) { let c = from; for (let i = 0; i < jumps; i++) { let b = null, bd = range; for (const e of this.enemies) { if (e.dead || e.hide || seen.has(e)) continue; const d = hyp(e.x - c.x, e.z - c.z); if (d < bd + e.r) { bd = d; b = e; } } if (!b) break; seen.add(b); this.ev('bolt', { a: [c.x, c.y + (c.d ? c.d.h * 0.6 : 0), c.z], b: [b.x, b.y + b.d.h * 0.6, b.z] }); this.hurt(b, dmg, s); c = b; } }
  blast(x, y, z, r, dmg, s) { this.near(x, z, r, (e) => { if (Math.abs(e.y + e.d.h * 0.4 - y) > r + 1.2) return; const d = Math.max(0, hyp(e.x - x, e.z - z) - e.r) / r; this.hurt(e, dmg * (1 - 0.5 * d), { ...s, dx: e.x - x, dz: e.z - z, from: [x, z] }); }); }
  // mercy: switches on the owner's copy; what is spared cannot lose health at all, however hard the blow
  hitLamp(d) { if (this.mercy?.lamp) { this.lamp.hit = 0.4; return; } d *= this.lampK * 0.62; this.lamp.hp = Math.max(0, this.lamp.hp - d); if (this.lamp.hit <= 0) this.ev('lamphit', {}); this.lamp.hit = 0.4; if (this.lamp.hp <= 0 && !this.over) { this.over = 'lose'; this.phase = 'lose'; this.phaseT = 0; this.ev('lose', {}); } }
  shot(o) { this.shots.push({ id: this.nid++, keeper: this.keeper, t: 0, life: 3, r: 0.25, pierce: 0, seen: new Set(), g: 0, ...o }); return this.shots[this.shots.length - 1]; }
  zone(o) { const z = { id: this.nid++, keeper: this.keeper, t: 0, tick: 0, ...o }; this.zones.push(z); return z; }
  gain(pi, n) { const h = this.heroes[pi]; this.salvage[pi] = Math.min(9999, this.salvage[pi] + n * h.S.sal); }
  drop(x, y, z, item, pi) { this.picks.push({ id: this.nid++, k: 'float', x, y: y + 0.6, z, vx: rnd(2, -2), vz: rnd(2, -2), vy: 6, item, t: 0, pi }); }
  // what the sea gives up: strength comes from the difficulty level, a little from the map, the wave and luck
  loot(bonus = 0, min = 0, pi = 0) { const h = this.heroes[pi]; return rollItem({ tier: this.tier, map: MAP_IDS.indexOf(this.map.id), wave: this.wave, bonus, min, luck: h.S.luck, hero: Math.random() < 0.6 ? h.id : null }); }
  glass(pi, atLeast = 0) { const g = rollGlass({ tier: this.tier, luck: this.heroes[pi].S.luck, atLeast: Math.min(5, atLeast + (this.diff.odds.findIndex((v) => v > 0))) }); this.haul[pi].push(g); this.ev('glass', { pi, item: g }); }
  // the lamp's thanks: three gifts on the side the crew starts from; the Long Night gives on every second wave
  offer() {
    if (this.home || (this.mode === 'night' && this.wave % 2)) return; const L = Object.keys(GIFTS).filter((k) => this.heroes.some((h) => h.gifts.filter((g) => g === k).length < 3) && (k !== 'wick' || this.lamp.hp < this.lampMax * 0.8)), pick = []; while (pick.length < 3 && L.length) pick.push(L.splice(Math.floor(Math.random() * L.length), 1)[0]);
    const s = this.map.start[0], a0 = Math.atan2(s[0] - this.lamp.x, s[1] - this.lamp.z), R = this.lamp.r + 2.6; this.gifts = pick.map((k, i) => { let x = 0, z = 0; for (let n = 0; n < 12; n++) { const a = a0 + (i - 1) * 0.72 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.35, r = R + (n > 7 ? 1.2 : 0); x = this.lamp.x + Math.sin(a) * r; z = this.lamp.z + Math.cos(a) * r; if (!this.blocked(x, z, 0.5, this.g.at(x, z)) && !this.towers.some((t) => hyp(t.x - x, t.z - z) < 1.3)) break; } return { k, x, z, y: this.g.at(x, z), t: 0 }; }); this.ev('offer', {});
  }
  // gear, glass or a gift changed: the Keeper and everything they built feel it at once
  restat(h) { const f = h.hp / h.S.hp; h.S = h.stats(h.id); h.hp = h.S.hp * f; const S = { [h.id]: h.S }; for (const t of this.towers) if (t.pi === h.pi) { t.S = S[t.d.hero] = S[t.d.hero] || h.stats(t.d.hero); T.scale(this, t); } }
  gift(h, k) {
    if (!this.gifts || h.gaveW === this.wave || !this.gifts.some((g) => g.k === k)) return false; h.gaveW = this.wave; h.gifts.push(k); this.restat(h); GIFTS[k].now?.(this, h); const g = this.gifts.find((q) => q.k === k); this.ev('gift', { pi: h.pi, k, x: g.x, y: g.y + 1.2, z: g.z }); if (this.heroes.every((o) => o.gaveW === this.wave)) this.gifts = null; return true;
  }
  // ---- phases ----
  start() { // the bell: build phase ends
    this.gifts = null;
    this.phase = 'wave'; this.phaseT = 0; this.save(); if (this.plan.wave !== this.wave || !this.plan.queue) { const q = this.tide; this._forecast(); void q; } this.queue = this.plan.queue; this.plan.queue = null; this.total = this.queue.length; this.dead = 0; for (const h of this.heroes) { h.ghost = null; h.wick = 1; h.streak = 0; } this.ev('wave', { n: this.wave + 1, boss: this.plan.boss });
  }
  endWave() {
    this.ev('clear', { n: this.wave + 1 }); this.cnt('waves'); for (let i = 0; i < this.np; i++) if (this.wave % 2 === 1 || Math.random() < 0.3) this.glass(i); for (const t of this.towers) t.kw = 0; for (let i = 0; i < this.np; i++) { this.gain(i, 60 + this.wave * 14); this.xp[i] += Math.round((30 + this.wave * 12) * this.diff.xp * this.mk); } for (const h of this.heroes) { if (h.down) H.revive(this, h); h.hp = h.S.hp; h.nerve = 100; }
    for (const t of this.towers) t.hp = Math.min(t.max, t.hp + t.max * 0.25); this.lamp.hp = Math.min(this.lampMax, this.lamp.hp + this.lampMax * 0.06); this.zones = this.zones.filter((z) => z.keep); this.shots = []; this.allies = this.allies.filter((a) => a.home);
    if (this.wave >= this.lastWave) { this.over = 'win'; this.phase = 'win'; this.phaseT = 0; for (let i = 0; i < this.np; i++) for (let k = 0; k < this.diff.prizes; k++) this.haul[i].push(this.loot(2.5, k === 0 ? 2 : 1, i)); this.ev('win', {}); return; }
    this.wave++; this.phase = 'build'; this.phaseT = 0; this.ready = this.ready.map(() => false); this._forecast(); if (this.plan.tide !== this.tide) { this.ev('tide', { from: this.tide, to: this.plan.tide }); this.tide = this.plan.tide; } this._wrecks(); this.ev('build', {}); this.offer();
  }
  save() { this.snap = { wave: this.wave, lamp: this.lamp.hp, salvage: [...this.salvage], towers: this.towers.map((t) => ({ id: t.id, pi: t.pi, x: t.x, z: t.z, yaw: t.yaw, tier: t.tier, hp: t.hp, S: t.S })) }; }
  retry() { // back to the start of the wave that went wrong
    const s = this.snap; this.over = null; this.gifts = null; this.wave = s.wave; this.phase = 'build'; this.phaseT = 0; this.enemies = []; this.allies = []; this.shots = []; this.zones = []; this.queue = []; this.boss = null; this.towers = []; this.links = []; this.rig = 0; this.lamp.hp = Math.max(s.lamp, this.lampMax * 0.5); this.salvage = s.salvage.map((v) => v + 60); for (const t of s.towers) { const n = T.add(this, t.id, t.pi, t.x, t.z, t.yaw, t.S, true); n.tier = t.tier; T.scale(this, n); n.hp = Math.max(n.max * 0.5, t.hp); } this.ready = this.ready.map(() => false); this.heroes.forEach((h) => { if (h.down) H.revive(this, h); h.hp = h.S.hp; }); this._forecast(); this.tide = this.plan.tide; this.ev('build', {});
  }
  update(dt, inputs) {
    this.t += dt; this.phaseT += dt; for (const m of this.meter) { m.idle += dt; if (m.idle < 4 && m.sum) m.t += dt; } if (this.home) { for (let i = 0; i < this.np; i++) { this.salvage[i] = 9999; this.heroes[i].flare = Math.min(100, this.heroes[i].flare + dt * 14); } } this.lamp.hit = Math.max(0, this.lamp.hit - dt); const tw = this.map.tide[this.tide], dw = tw - this.water; if (Math.abs(dw) > 0.004) { this.water += Math.sign(dw) * Math.min(Math.abs(dw), dt * (0.12 + Math.abs(dw) * 0.35)); this._floes(); }
    if (this.over === 'lose') dt *= 0.25; for (const h of this.heroes) { this.keeper = h.id; H.update(this, h, dt, inputs[h.pi]); } this.keeper = null;
    if (this.phase === 'build' && !this.home) { if (this.ready.every((r, i) => r || this.heroes[i].bot) && this.phaseT > 0.5 && this.ready.some((r) => r)) this.start(); else if (this.mode === 'night' && this.phaseT > 40) this.start(); }
    if (this.gifts) for (const g of this.gifts) g.t += dt; if (this.phase === 'wave' && this.phaseT > 270 && this.furyW !== this.wave) { this.furyW = this.wave; this.say('The tide is turning. The Murk hit harder with every moment.'); } if (this.phase === 'wave' && !this.queue.length && !this.boss && this.enemies.length && this.enemies.length < 5) { this.tail += dt; if (this.tail > 30) { if (this.tail - dt <= 30) this.say('The last of them are losing their nerve. Finish it.'); for (const e of this.enemies) { e.rout = 1; e.vuln = Math.max(e.vuln, 0.2); e.lureT = e.aggT = 0; } } } else this.tail = 0; // stragglers drop their guard and run for the lamp
    if (this.phase === 'wave') { E.spawn(this, dt); if (!this.queue.length && !this.enemies.length) this.endWave(); }
    for (const e of this.enemies) E.update(this, e, dt); E.separate(this); for (const a of this.allies) { this.keeper = 'morrow'; A.update(this, a, dt); } for (const t of this.towers) { this.keeper = t.d.hero; T.update(this, t, dt); } this.keeper = null; this._shots(dt); this.keeper = null; this._zones(dt); this._picks(dt);
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead); if (this.allies.some((a) => a.gone)) this.allies = this.allies.filter((a) => !a.gone); if (this.towers.some((t) => t.gone)) { this.towers = this.towers.filter((t) => !t.gone); T.relink(this); }
  }
  _shots(dt) {
    for (const s of this.shots) { this.keeper = s.keeper;
      s.t += dt; if (s.t > s.life) { s.gone = 1; if (s.fuse) this._burst(s); continue; } if (s.think) s.think(this, s, dt); if (s.gone) continue; const sp = hyp(s.vx, s.vy, s.vz), n = Math.max(1, Math.ceil(sp * dt / 0.7)), d = dt / n;
      for (let i = 0; i < n && !s.gone; i++) { s.vy -= s.g * d; s.x += s.vx * d; s.y += s.vy * d; s.z += s.vz * d;
        if (s.foe) { // enemy fire
          for (const h of this.heroes) if (!h.down && !h.inv && hyp(h.x - s.x, h.z - s.z) < h.d.r + s.r && s.y > h.y - 0.2 && s.y < h.y + h.d.h + 0.2) { H.hit(this, h, s.dmg, s); this._burst(s); break; } if (s.gone) break; for (const a of this.allies) if (!a.gone && hyp(a.x - s.x, a.z - s.z) < 0.45 + s.r && s.y > a.y - 0.2 && s.y < a.y + 1.9) { A.hit(this, a, s.dmg); this._burst(s); break; } if (s.gone) break;
          for (const t of this.towers) if (t.d.kind !== 'trap' && hyp(t.x - s.x, t.z - s.z) < (t.d.w || t.d.r) + s.r && s.y < t.y + 2) { T.hit(this, t, s.dmg, s); this._burst(s); break; } if (s.gone) break;
          if (hyp(this.lamp.x - s.x, this.lamp.z - s.z) < this.lamp.r + s.r && s.y < this.lamp.y + 5) { this.hitLamp(s.dmg * 0.6); this._burst(s); }
        } else for (const e of this.enemies) { if (e.dead || e.hide || s.seen.has(e) || (s.ground && e.d.fly)) continue; if (hyp(e.x - s.x, e.z - s.z) < e.r + s.r && s.y > e.y - 0.35 && s.y < e.y + e.d.h * e.k + 0.35) { s.seen.add(e); if (s.splash) { this._burst(s); break; } this.hurt(e, s.dmg * (s.airMul && e.d.fly ? s.airMul : 1), { ...s.src, dx: s.vx, dz: s.vz, from: [e.x - s.vx, e.z - s.vz] }); this.ev('hit', { x: s.x, y: s.y, z: s.z, elem: s.src.elem, k: s.k }); if (s.onHit) s.onHit(this, s, e); if (s.pierce-- <= 0) { s.gone = 1; break; } } }
        if (!s.gone && !s.ghost) { const g = this.g.h(s.x, s.z); if (s.y < g + s.r * 0.4) { if (s.bounce) { s.y = g + s.r * 0.4; s.vy = Math.abs(s.vy) * 0.4; s.vx *= 0.6; s.vz *= 0.6; s.bounce--; } else { s.y = g + 0.1; if (s.splash || s.foe) this._burst(s); else { this.ev('hit', { x: s.x, y: s.y, z: s.z, elem: s.src?.elem, k: s.k, wall: 1 }); s.gone = 1; } } } else if (s.y < this.water && !s.wetd) { s.wetd = 1; this.ev('splash', { x: s.x, y: this.water, z: s.z, s: 0.5 }); } }
      }
    }
    this.shots = this.shots.filter((s) => !s.gone);
  }
  _burst(s) { s.gone = 1; if (s.splash && !s.foe) this.blast(s.x, s.y, s.z, s.splash, s.dmg, s.src); this.ev('burst', { x: s.x, y: s.y, z: s.z, k: s.k, r: s.splash || 0.6, foe: s.foe }); if (s.after) s.after(this, s); }
  _zones(dt) { for (const z of this.zones) { this.keeper = z.keeper; z.t += dt; z.tick -= dt; if (z.run) z.run(this, z, dt); if (z.tick <= 0) { z.tick += z.every || 0.25; if (z.fx) z.fx(this, z); } if (z.t > z.life) { z.gone = 1; if (z.end) z.end(this, z); } } this.keeper = null; this.zones = this.zones.filter((z) => !z.gone); }
  _picks(dt) {
    for (const p of this.picks) { p.t += dt; if (p.k === 'chest') { for (const h of this.heroes) if (!h.down && hyp(h.x - p.x, h.z - p.z) < 1.5) { p.gone = 1; this.cnt('dig'); for (let i = 0; i < this.np; i++) this.gain(i, 36 + this.wave * 6); this.ev('chest', { x: p.x, y: p.y, z: p.z, yaw: p.yaw }); if (Math.random() < 0.45) this.drop(p.x, p.y, p.z, this.loot(1, 1, h.pi)); break; } if (p.y < this.water - 0.9) p.gone = 1; continue; }
      p.vy -= 16 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; const g = Math.max(this.g.h(p.x, p.z), this.water - 0.1); if (p.y < g) { p.y = g; p.vy = p.vy < -2 ? -p.vy * 0.4 : 0; p.vx *= 0.5; p.vz *= 0.5; } if (p.t < 0.6) continue;
      for (const h of this.heroes) { if (h.down) continue; const dx = h.x - p.x, dz = h.z - p.z, d = hyp(dx, dz), R = h.S.pet === 'puffin' ? 11 : 4; if (d < R) { const v = (1 - d / R) * 16 + 4; p.x += dx / (d || 1) * v * dt; p.z += dz / (d || 1) * v * dt; } if (d < 1.1) { p.gone = 1; if (p.k === 'mug') { H.heal(this, h, h.S.hp * 0.25); h.nerve = Math.min(100, h.nerve + 25); this.ev('mug', { x: h.x, y: h.y, z: h.z }); } else { this.haul[h.pi].push(p.item); this.ev('item', { x: h.x, y: h.y + 1, z: h.z, pi: h.pi, item: p.item }); } break; } } }
    this.picks = this.picks.filter((p) => !p.gone);
  }
}
export { H, T, E, A };
