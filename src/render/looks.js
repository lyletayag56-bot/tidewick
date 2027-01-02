// Puts outfits on Keepers: a look is unpacked the first time somebody wears it, and a dye is a fresh set of colours on the same shape.
import { LOOKS, DYES } from '../sim/looks.js';
const SLOT = [null, 'a', 'b', 'c', 'g'], rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
// every model of the game by name; outfits wait packed until they are asked for
export function modelShelf(rd) {
  const M = {}; Object.defineProperty(M, 'dyes', { value: Object.fromEntries(rd.man.models.filter((m) => m.dye).map((m) => [m.name, m.dye])) }); for (const m of rd.man.models) if (LOOKS[m.name]) Object.defineProperty(M, m.name, { configurable: true, enumerable: true, get() { const v = rd.model(m); Object.defineProperty(M, m.name, { value: v, enumerable: true, configurable: true }); return v; } }); else M[m.name] = rd.model(m); return M;
}
// a dye keeps the light and shade that were painted on and only changes the hue: each vertex is as bright against the new colour as it was against the old
export function dyed(m, d) {
  const C = new Uint8Array(m.C), to = SLOT.map((k) => k && d[k] && m.dye?.[k] ? [rgb(d[k]), lum(rgb(m.dye[k]))] : null);
  for (let i = 0; i < m.nv; i++) { const t = to[m.D[i]]; if (!t) continue; const o = i * 4, k = lum([C[o], C[o + 1], C[o + 2]]) / t[1], w = k > 1 ? Math.min(0.75, (k - 1) * 0.55) : 0; for (let q = 0; q < 3; q++) C[o + q] = Math.min(255, t[0][q] * Math.min(k, 1) * (1 - w) + 255 * w); }
  return { ...m, C, attrs: undefined };
}
// the model to draw for a look; falls back to the Keeper's own kit when a build has no such outfit
export function fetchLook(models, key) {
  if (key in models) return key; const [base, dye] = key.split('#'); if (!(base in models)) return base.split('_')[0]; if (!dye || !DYES[dye] || !models[base].D) return base; models[key] = Object.assign(dyed(models[base], DYES[dye]), { name: key }); return key;
}
export const glowOf = (key) => { const [base, dye] = key.split('#'); return DYES[dye]?.glow || LOOKS[base]?.glow || null; };
export const setOf = (key) => LOOKS[key.split('#')[0]]?.set || null;
