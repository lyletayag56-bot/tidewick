// Height queries shared by the simulation and the renderer.
export class Ground {
  constructor(m, reader) {
    Object.assign(this, { x0: m.rect[0], z0: m.rect[1], x1: m.rect[2], z1: m.rect[3], gw: m.gw, gh: m.gh, gs: m.gs });
    const g = reader.ints(m.G, Int16Array); this.H = new Float32Array(g.length); for (let i = 0; i < g.length; i++) this.H[i] = g[i] / 100;
    this.K = reader.ints(m.K, Uint8Array); this.decks = (m.decks || []).map(([x, z, hx, hz, yaw, y0, y1]) => ({ x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1 })); this.floats = [];
  }
  h(x, z) { let u = (x - this.x0) / this.gs, v = (z - this.z0) / this.gs; const w = this.gw, mu = w - 1.001, mv = this.gh - 1.001; u = u < 0 ? 0 : u > mu ? mu : u; v = v < 0 ? 0 : v > mv ? mv : v; const i = u | 0, j = v | 0, k = i + j * w, H = this.H; u -= i; v -= j; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v; }
  // highest walkable surface at (x, z) that is not above y + step
  at(x, z, y = 1e9, step = 0.7) {
    let h = this.h(x, z); const lim = y + step;
    for (const d of this.decks) { const a = x - d.x, b = z - d.z, u = a * d.c - b * d.s, w = a * d.s + b * d.c; if (u > d.hx || u < -d.hx || w > d.hz || w < -d.hz) continue; const t = d.y0 + (d.y1 - d.y0) * (w / d.hz * 0.5 + 0.5); if (t <= lim && t > h) h = t; }
    for (const f of this.floats) { if (!f.on) continue; const a = x - f.x, b = z - f.z; if (a * a + b * b < f.r * f.r && f.y <= lim && f.y > h) h = f.y; }
    return h;
  }
  kind(x, z) { const i = Math.max(0, Math.min(this.gw - 1, Math.round((x - this.x0) / this.gs))), j = Math.max(0, Math.min(this.gh - 1, Math.round((z - this.z0) / this.gs))); return this.K[i + j * this.gw]; }
  grad(x, z, y, e = 0.35) { return [(this.at(x + e, z, y) - this.at(x - e, z, y)) / (2 * e), (this.at(x, z + e, y) - this.at(x, z - e, y)) / (2 * e)]; }
  flat(x, z, r) { let lo = 1e9, hi = -1e9; for (let i = 0; i < 8; i++) { const h = this.at(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r); if (h < lo) lo = h; if (h > hi) hi = h; } const c = this.at(x, z); return Math.max(hi, c) - Math.min(lo, c); }
}
