// The save: hero levels, talents, gear, pets, logbook. Plus derived stats and item generation.
import { GLASS, SOCKETS, TOWERS, HEROES, HERO_IDS, STATS, RARITY, SLOTS, BASES, PERKS, TALENTS, PETS, QUESTS, MAP_IDS, DIFFS, MISSIONS, xpNeed, MAXLVL } from './data.js'; import { SETS, DYES, lookKey } from './looks.js';
let uid = 1;
export const newProfile = () => ({ v: 1, pearls: 150, heroes: Object.fromEntries(HERO_IDS.map((h) => [h, { lvl: 1, xp: 0, tal: {}, gear: {}, pet: 'puffin' }])), bag: [], glass: [], fit: {}, pets: ['puffin'], unlocked: ['quay'], best: {}, counts: {}, claimed: [], tips: {}, last: [...HERO_IDS], looks: { own: [], on: {}, dyes: [], dye: {}, free: 1 }, story: { i: 0, on: false }, set: { shots: true, music: 0.6, sfx: 0.8, sens: 1, invert: false, shake: 1, quality: 'auto', split: 'auto', numbers: true, auto: true } });
export function load(raw) { const d = newProfile(); try { const p = JSON.parse(raw); if (!p || p.v !== 1) return d; const o = { ...d, ...p, set: { ...d.set, ...p.set }, heroes: { ...d.heroes, ...p.heroes }, looks: { ...d.looks, ...p.looks }, story: { ...d.story, ...p.story } }; o.bag = (p.bag || []).filter((i) => i && SLOTS[i.slot]); for (const i of o.bag) uid = Math.max(uid, i.id + 1); o.glass = (p.glass || []).filter((g) => g && GLASS[g.k]); o.fit = p.fit || {}; for (const g of o.glass) uid = Math.max(uid, g.id + 1); for (const h of HERO_IDS) for (const s in o.heroes[h].gear) uid = Math.max(uid, (o.heroes[h].gear[s]?.id || 0) + 1); return o; } catch { return d; } }

const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
// ---- item strength ----
// A drop's depth is set by where it was found: ten per difficulty level, plus a little for later maps, later waves, bosses and prizes.
// The stat budget grows by about 1.45 times per level, and rarity multiplies it.
export const depthOf = ({ tier = 0, map = 0, wave = 0, bonus = 0 }) => tier * 10 + 1 + map * (1.4 + 3.3 * (DIFFS[tier].gap - 0.28)) + Math.min(14, wave * 0.45) + bonus;
export const budget = (depth) => 3.4 + depth + 6 * (Math.exp(0.0465 * depth) - 1);
export const floorOf = (tier) => DIFFS[tier].odds.findIndex((v) => v > 0);
const luckK = (luck) => 1 + 0.5 * luck / (luck + 300);
export function rollItem({ tier = 0, map = 0, wave = 0, bonus = 0, luck = 0, hero = null, min = 0, atLeast = 0 }) { // min counts up from the level's worst rarity, atLeast is a fixed rarity
  const lo = Math.min(5, Math.max(floorOf(tier) + min, atLeast)), k = luckK(luck), w = DIFFS[tier].odds.map((v, i) => i < lo ? 0 : (v || (i === lo ? 1 : 0)) * k ** i); let t = Math.random() * w.reduce((a, b) => a + b, 0), q = lo; while (q < 6 && t > w[q]) t -= w[q++]; while (!w[q] && q > lo) q--;
  const R = RARITY[q], slot = pick(Object.keys(SLOTS)), h = slot === 'weapon' ? (hero || pick(HERO_IDS)) : null, depth = depthOf({ tier, map, wave, bonus }), base = budget(depth), st = {}, main = pick(SLOTS[slot].main), pool = Object.keys(STATS).filter((k) => k !== main);
  st[main] = Math.max(1, Math.round(base * R.k * 1.5 * (0.88 + Math.random() * 0.24))); for (let i = 1; i < R.n; i++) { const k = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; st[k] = Math.max(1, Math.round(base * R.k * 0.72 * (0.85 + Math.random() * 0.3))); }
  const perks = Object.keys(PERKS), perk = R.perk ? perks.splice(Math.floor(Math.random() * perks.length), 1)[0] : null, perk2 = R.perk > 1 ? pick(perks) : undefined, nm = slot === 'weapon' ? pick(BASES.weapon[h]) : pick(BASES[slot]);
  return { id: uid++, slot, hero: h, q, lvl: Math.round(depth), t: tier, name: (perk ? PERKS[perk].name + ' ' : '') + nm, st, perk, ...(perk2 ? { perk2 } : {}), up: 0, nu: 1 };
}
export const power = (i) => i ? Math.round(Object.values(i.st).reduce((a, b) => a + b, 0) * (1 + i.up * 0.12) * (i.perk2 ? 1.1 : i.perk ? 1.05 : 1) + (i.perk ? 8 : 0)) : 0;
// the spread a player will mostly see, for the harbour: from a plain early find to a good one off the boss
const typical = (q, depth) => { const R = RARITY[q]; return budget(depth) * R.k * (1.5 + 0.72 * (R.n - 1)) * (R.perk ? 1.05 : 1) + (R.perk ? 8 : 0); };
export function lootRange(tier, map = 0) { const O = DIFFS[tier].odds, at = (f) => { let s = 0; for (let q = 0; q < O.length; q++) if ((s += O[q]) >= f) return q; return 6; }; return [Math.round(typical(at(8), depthOf({ tier, map })) * 0.9), Math.round(typical(at(90), depthOf({ tier, map, wave: 6, bonus: 2 })) * 1.05)]; }
export const gearPower = (p, h) => Object.values(p.heroes[h].gear).reduce((a, i) => a + power(i), 0);
// what a Keeper fights with: their own gear, or the crew's kit when that is stronger
export const wornPower = (p, h) => Math.max(gearPower(p, h), Math.round(LEND * Math.max(...HERO_IDS.map((k) => gearPower(p, k)))));
export const dredgePrice = (p) => { const t = deepest(p), v = 50 + 0.9 * typical(floorOf(t) + 1, depthOf({ tier: t, wave: 3 })); return v > 1000 ? Math.round(v / 50) * 50 : Math.round(v / 5) * 5; };
// gear power worth having before sailing
export const advised = (tier, map = 0) => { if (!tier) return [0, 60, 150, 250][map]; const v = DIFFS[tier].need * (1 + 0.05 * map), r = v > 9000 ? 500 : v > 2000 ? 100 : 10; return Math.round(v / r) * r; };
export const sell = (i) => Math.round((6 + power(i) * 0.55) * (1 + i.q * 0.35));
export const upCost = (i) => Math.round((20 + power(i) * 0.9) * (1 + i.up * 0.6));
export const maxUp = (i) => 3 + i.q;
export const statOf = (i, k) => Math.round((i.st[k] || 0) * (1 + i.up * 0.12));

// ---- outfits: bought once, worn by one Keeper; dyes are bought once for the whole crew ----
export const ownsLook = (p, h, set) => !set || p.looks.own.includes(lookKey(h, set));
export const ownsDye = (p, d) => !d || p.looks.dyes.includes(d);
export const lookOf = (p, h) => { const L = p.looks; return lookKey(h, ownsLook(p, h, L.on[h]) ? L.on[h] : '', ownsDye(p, L.dye[h]) ? L.dye[h] : ''); };
export const lookCost = (p, set) => p.looks.free > 0 ? 0 : SETS[set].cost; // the first outfit is on the house
export function wearLook(p, h, set) { if (!ownsLook(p, h, set)) { const c = lookCost(p, set); if (p.pearls < c) return false; if (p.looks.free > 0) p.looks.free--; p.pearls -= c; p.looks.own.push(lookKey(h, set)); } p.looks.on[h] = set || ''; return true; }
export function wearDye(p, h, d) { if (!ownsDye(p, d)) { if (p.pearls < DYES[d].cost) return false; p.pearls -= DYES[d].cost; p.looks.dyes.push(d); } p.looks.dye[h] = d || ''; return true; }

// what it takes to walk away in this outfit and dye, and the price of the rest of a set for the whole crew (the free one counts once)
export const lookDue = (p, h, set, d) => (ownsLook(p, h, set) ? 0 : lookCost(p, set)) + (ownsDye(p, d) ? 0 : DYES[d].cost);
export const setMissing = (p, set) => HERO_IDS.filter((h) => !ownsLook(p, h, set));
export const setDue = (p, set) => Math.max(0, setMissing(p, set).length - p.looks.free) * SETS[set].cost;
export function wearSet(p, set) { if (set && p.pearls < setDue(p, set)) return false; for (const h of HERO_IDS) wearLook(p, h, set); return true; }

// ---- sea-glass ----
export function rollGlass({ tier = 0, luck = 0, atLeast = 0 }) { const lo = Math.min(5, Math.max(floorOf(tier), atLeast)), k = luckK(luck), w = DIFFS[tier].odds.map((v, i) => i < lo ? 0 : (v || (i === lo ? 1 : 0)) * k ** i); let t = Math.random() * w.reduce((a, b) => a + b, 0), q = lo; while (q < 6 && t > w[q]) t -= w[q++]; while (!w[q] && q > lo) q--; const kind = pick(Object.keys(GLASS)), G = GLASS[kind], v = Math.min(G.cap, G.base * (1 + 0.35 * q) * (1 + 0.18 * tier) * (0.88 + Math.random() * 0.24)); return { id: uid++, slot: 'glass', k: kind, q, t: tier, v: +v.toPrecision(3), name: G.name, nu: 1 }; }
export const glassText = (g, tid) => { const p = g.v * 100, T = TOWERS[tid]; return (T && !T.dmg ? GLASS[g.k].desc.replace('damage', 'strength') : GLASS[g.k].desc).replace('#', (p < 10 ? p.toFixed(1).replace(/\.0$/, '') : Math.round(p)) + '%'); };
export const glassPower = (g) => Math.round(g.v / GLASS[g.k].base * 10); // one scale for comparing any two pieces
export const grind = (g) => Math.round((8 + glassPower(g) * 1.2) * (1 + g.q * 0.3) * (1 + g.t * 0.5));
export const socketsOf = (p, h) => SOCKETS.filter((l) => p.heroes[h].lvl >= l).length;
export const fitted = (p, tid) => (p.fit[tid] || []).map((id) => p.glass.find((g) => g.id === id) || null);
export const usedBy = (p, id) => Object.keys(p.fit).find((t) => p.fit[t].includes(id)) || null;
export function setGlass(p, tid, slot, id) { const was = id && usedBy(p, id); if (was) p.fit[was] = p.fit[was].map((q) => q === id ? null : q); const a = p.fit[tid] = p.fit[tid] || [null, null, null]; a[slot] = id; }
// the best three different kinds for a contraption; kinds that do nothing for it are passed over
const DULL = { wall: ['swift', 'twin', 'giant', 'dawn', 'long', 'hungry', 'choir'], aura: ['swift', 'twin', 'giant', 'dawn', 'hungry', 'splinter', 'primer', 'breaker', 'cold', 'lucky', 'cruel', 'leech'], beam: ['twin', 'giant'], trap: ['stout', 'leech'], crew: ['twin', 'giant', 'long'], kite: ['twin', 'giant'] };
export const suits = (tid, k) => !(DULL[TOWERS[tid].kind] || []).includes(k);
export function autoFit(p, tid) { const h = TOWERS[tid].hero, n = socketsOf(p, h), mine = new Set(p.fit[tid] || []), L = p.glass.filter((g) => suits(tid, g.k) && (mine.has(g.id) || !usedBy(p, g.id))).sort((a, b) => glassPower(b) - glassPower(a)), got = [], kinds = new Set(); for (const g of L) { if (got.length >= n) break; if (kinds.has(g.k)) continue; kinds.add(g.k); got.push(g.id); } const old = (p.fit[tid] || []).join(); p.fit[tid] = [0, 1, 2].map((i) => got[i] ?? null); return p.fit[tid].join() !== old; }
// the first empty socket a new piece is any good in: this Keeper's contraptions, then everyone else's
export function homeFor(p, g, h) { for (const k of [h, ...HERO_IDS.filter((q) => q !== h)]) { const n = socketsOf(p, k); for (const t of HEROES[k].towers) { const F = fitted(p, t); if (!suits(t, g.k) || F.some((q) => q && q.k === g.k)) continue; for (let i = 0; i < n; i++) if (!F[i]) return { id: t, slot: i }; } } return null; }
const kit = (p, h) => { let n = 0; for (const it of Object.values(p.heroes[h].gear)) if (it) for (const q in it.st) n += statOf(it, q); return n; };
export const LEND = 0.7; // a Keeper in weaker gear counts as wearing this share of the best-dressed Keeper's
export function heroStats(p, h) {
  const d = HEROES[h], s = p.heroes[h], pt = Object.fromEntries(Object.keys(STATS).map((k) => [k, (s.lvl - 1) * 5])), perks = {};
  for (const k in s.gear) { const it = s.gear[k]; if (!it) continue; for (const q in it.st) pt[q] += statOf(it, q); if (it.perk) perks[it.perk] = 1; if (it.perk2) perks[it.perk2] = 1; }
  const own = kit(p, h), lent = Math.max(0, Math.round((Math.max(...HERO_IDS.map((k) => kit(p, k))) * LEND - own) / 7)); if (lent) for (const k in pt) pt[k] += lent; // the crew shares its kit
  const S = { pt, perks, x: {}, brawnP: 0, hpP: 0, towerDmg: 0, towerRate: 0, nerveRegen: 0, salvage: 0, pet: s.pet, lvl: s.lvl, lent: lent * 7 };
  for (const t of TALENTS[h]) { const r = s.tal[t.id] || 0; if (r) t.fx(S, r); }
  S.hp = Math.round(d.hp * (1 + pt.grit / 100) * (1 + S.hpP)); S.dmg = (1 + pt.brawn / 100) * (1 + S.brawnP); S.abil = (1 + pt.wits / 100); S.tDmg = (1 + pt.craft / 100) * (1 + S.towerDmg); S.tRate = 1 + 2.2 * pt.tempo / (pt.tempo + 560) + S.towerRate; S.tHp = 1 + pt.stout / 100; S.crit = 0.05 + 0.55 * pt.luck / (pt.luck + 480) + 0.03 * (S.x.sharp || 0);
  S.speed = d.speed * (1 + 0.04 * (S.x.tail || 0) + (perks.gull ? 0.08 : 0)); S.dr = 0.04 * (S.x.hull || 0); S.regen = (6 * (1 + S.nerveRegen)) * (s.pet === 'glim' ? 1.25 : 1); S.sal = 1 + S.salvage + (perks.salvor ? 0.12 : 0) + (s.pet === 'puffin' ? 0.08 : 0); S.cost = 1 - 0.05 * (S.x.thrift || 0); S.cheap = perks.calm ? 0.85 : 1; S.luck = pt.luck; S.fit = Object.fromEntries(d.towers.map((t) => [t, fitted(p, t).slice(0, socketsOf(p, h)).filter(Boolean).map((g) => [g.k, g.v])]));
  return S;
}
export const talentPoints = (s) => s.lvl - 1 - Object.values(s.tal).reduce((a, b) => a + b, 0);
export const branchSpent = (s, b) => Object.entries(s.tal).reduce((a, [k, v]) => a + (k.startsWith(b) ? v : 0), 0);
export function gainXp(p, h, n) { const s = p.heroes[h]; let up = 0; s.xp += n; while (s.lvl < MAXLVL && s.xp >= xpNeed(s.lvl)) { s.xp -= xpNeed(s.lvl); s.lvl++; up++; } if (s.lvl >= MAXLVL) s.xp = 0; return up; }
export function count(p, k, n = 1, set = false) { const v = p.counts[k] || 0; p.counts[k] = set ? Math.max(v, n) : v + n; }
export const questState = (p) => QUESTS.map((q) => ({ ...q, have: Math.min(q.n, p.counts[q.k] || 0), done: (p.counts[q.k] || 0) >= q.n, claimed: p.claimed.includes(q.id) }));
export function equip(p, h, it) { const g = p.heroes[h].gear, i = p.bag.indexOf(it); if (i >= 0) p.bag.splice(i, 1); const old = g[it.slot]; g[it.slot] = it; it.nu = 0; if (old) p.bag.push(old); }
export const canWear = (h, it) => !it.hero || it.hero === h;
export function autoEquip(p, h) { let n = 0; for (const s of Object.keys(SLOTS)) { const best = p.bag.filter((i) => i.slot === s && canWear(h, i)).sort((a, b) => power(b) - power(a))[0]; if (best && power(best) > power(p.heroes[h].gear[s])) { equip(p, h, best); n++; } } return n; }
export const openTo = (p, map) => Math.min(DIFFS.length - 1, (p.best[map] ?? -1) + 1); // highest level that may be played on a map
export const deepest = (p) => Math.max(0, ...MAP_IDS.map((m) => p.best[m] ?? 0));
export const unlockAfter = (p, map) => { const i = MAP_IDS.indexOf(map), n = MAP_IDS[i + 1]; if (n && !p.unlocked.includes(n)) { p.unlocked.push(n); return n; } return null; };
export { PETS };
