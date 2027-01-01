// The save: hero levels, talents, gear, pets, logbook. Plus derived stats and item generation.
import { HEROES, HERO_IDS, STATS, RARITY, SLOTS, BASES, PERKS, TALENTS, PETS, QUESTS, MAP_IDS, xpNeed, MAXLVL } from './data.js';
let uid = 1;
export const newProfile = () => ({ v: 1, pearls: 150, heroes: Object.fromEntries(HERO_IDS.map((h) => [h, { lvl: 1, xp: 0, tal: {}, gear: {}, pet: 'puffin' }])), bag: [], pets: ['puffin'], unlocked: ['quay'], best: {}, counts: {}, claimed: [], tips: {}, last: [...HERO_IDS], set: { music: 0.6, sfx: 0.8, sens: 1, invert: false, shake: 1, quality: 'auto', split: 'auto', numbers: true, auto: true } });
export function load(raw) { const d = newProfile(); try { const p = JSON.parse(raw); if (!p || p.v !== 1) return d; const o = { ...d, ...p, set: { ...d.set, ...p.set }, heroes: { ...d.heroes, ...p.heroes } }; o.bag = (p.bag || []).filter((i) => i && SLOTS[i.slot]); for (const i of o.bag) uid = Math.max(uid, i.id + 1); for (const h of HERO_IDS) for (const s in o.heroes[h].gear) uid = Math.max(uid, (o.heroes[h].gear[s]?.id || 0) + 1); return o; } catch { return d; } }

const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
export function rollItem({ lvl = 1, tier = 0, luck = 0, hero = null, min = 0 }) {
  const w = RARITY.map((r, i) => i < min ? 0 : r.w * Math.pow(1 + tier * 0.55 + luck * 0.004 + min * 0.2, i)); let t = Math.random() * w.reduce((a, b) => a + b, 0), q = 0; while (t > w[q] && q < 5) t -= w[q++];
  const R = RARITY[q], slot = pick(Object.keys(SLOTS)), h = slot === 'weapon' ? (hero || pick(HERO_IDS)) : null, base = 4 + lvl * 1.15 + tier * 7, st = {}, main = pick(SLOTS[slot].main), pool = Object.keys(STATS).filter((k) => k !== main);
  st[main] = Math.round(base * R.k * 1.5 * (0.88 + Math.random() * 0.24)); for (let i = 1; i < R.n; i++) { const k = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; st[k] = Math.max(1, Math.round(base * R.k * 0.72 * (0.85 + Math.random() * 0.3))); }
  const perk = R.perk ? pick(Object.keys(PERKS)) : null, nm = slot === 'weapon' ? pick(BASES.weapon[h]) : pick(BASES[slot]);
  return { id: uid++, slot, hero: h, q, lvl, name: (perk ? PERKS[perk].name + ' ' : '') + nm, st, perk, up: 0, nu: 1 };
}
export const power = (i) => i ? Math.round(Object.values(i.st).reduce((a, b) => a + b, 0) * (1 + i.up * 0.12) + (i.perk ? 14 + i.lvl : 0)) : 0;
export const sell = (i) => Math.round((6 + power(i) * 0.55) * (1 + i.q * 0.35));
export const upCost = (i) => Math.round((20 + power(i) * 0.9) * (1 + i.up * 0.6));
export const maxUp = (i) => 3 + i.q;
export const statOf = (i, k) => Math.round((i.st[k] || 0) * (1 + i.up * 0.12));

export function heroStats(p, h) {
  const d = HEROES[h], s = p.heroes[h], pt = Object.fromEntries(Object.keys(STATS).map((k) => [k, (s.lvl - 1) * 5])), perks = {};
  for (const k in s.gear) { const it = s.gear[k]; if (!it) continue; for (const q in it.st) pt[q] += statOf(it, q); if (it.perk) perks[it.perk] = 1; }
  const S = { pt, perks, x: {}, brawnP: 0, hpP: 0, towerDmg: 0, towerRate: 0, nerveRegen: 0, salvage: 0, pet: s.pet, lvl: s.lvl };
  for (const t of TALENTS[h]) { const r = s.tal[t.id] || 0; if (r) t.fx(S, r); }
  S.hp = Math.round(d.hp * (1 + pt.grit / 100) * (1 + S.hpP)); S.dmg = (1 + pt.brawn / 100) * (1 + S.brawnP); S.abil = (1 + pt.wits / 100); S.tDmg = (1 + pt.craft / 100) * (1 + S.towerDmg); S.tRate = 1 + pt.tempo / 260 + S.towerRate; S.tHp = 1 + pt.stout / 100; S.crit = 0.05 + Math.min(0.5, pt.luck / 900) + 0.03 * (S.x.sharp || 0);
  S.speed = d.speed * (1 + 0.04 * (S.x.tail || 0) + (perks.gull ? 0.08 : 0)); S.dr = 0.04 * (S.x.hull || 0); S.regen = (6 * (1 + S.nerveRegen)) * (s.pet === 'glim' ? 1.25 : 1); S.sal = 1 + S.salvage + (perks.salvor ? 0.12 : 0) + (s.pet === 'puffin' ? 0.08 : 0); S.cost = 1 - 0.05 * (S.x.thrift || 0); S.cheap = perks.calm ? 0.85 : 1; S.luck = pt.luck;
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
export const unlockAfter = (p, map) => { const i = MAP_IDS.indexOf(map), n = MAP_IDS[i + 1]; if (n && !p.unlocked.includes(n)) { p.unlocked.push(n); return n; } return null; };
export { PETS };
