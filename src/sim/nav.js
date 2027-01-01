// One-metre walk grid with a breadth-first field, for bot pathing.
export class Nav {
  constructor(w) { const g = w.g; this.w = w; this.x0 = g.x0; this.z0 = g.z0; this.n = Math.floor(g.x1 - g.x0) + 1; this.m = Math.floor(g.z1 - g.z0) + 1; const N = this.n * this.m; this.h = new Float32Array(N); this.b = new Uint8Array(N); this.d = new Int16Array(N); this.q = new Int32Array(N); for (let j = 0; j < this.m; j++) for (let i = 0; i < this.n; i++) { const x = this.x0 + i, z = this.z0 + j, k = i + j * this.n; this.h[k] = g.at(x, z); this.b[k] = w.blocked(x, z, 0.45, this.h[k]) && Math.hypot(x - w.lamp.x, z - w.lamp.z) > w.lamp.r + 0.6 ? 1 : 0; } }
  idx(x, z) { const i = Math.max(0, Math.min(this.n - 1, Math.round(x - this.x0))), j = Math.max(0, Math.min(this.m - 1, Math.round(z - this.z0))); return i + j * this.n; }
  // direction to walk from a to b, or null when straight ahead is fine
  dir(ax, az, bx, bz) {
    const { n, m, h, b, d, q } = this, deep = this.w.water - 2.6, s = this.idx(ax, az), t = this.idx(bx, bz); if (s === t) return null; d.fill(-1); let a = 0, e = 0; q[e++] = t; d[t] = 0;
    while (a < e) { const c = q[a++]; if (c === s) break; const ci = c % n, cj = (c / n) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= n || j >= m) continue; const k = i + j * n; if (d[k] >= 0 || (b[k] && k !== s) || h[k] < deep || h[c] - h[k] > 0.95 * (di && dj ? 1.4 : 1)) continue; if (di && dj && (b[ci + j * n] || b[i + cj * n])) continue; d[k] = d[c] + 1; q[e++] = k; } }
    if (d[s] < 0) return null; let c = s; for (let k = 0; k < 3; k++) { const ci = c % n, cj = (c / n) | 0; let best = c, bd = d[c]; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= n || j >= m) continue; const o = i + j * n; if (d[o] >= 0 && d[o] < bd && h[o] - h[c] <= 0.95 * (di && dj ? 1.4 : 1)) { bd = d[o]; best = o; } } if (best === c) break; c = best; } if (c === s) return null; return Math.atan2(this.x0 + c % n - ax, this.z0 + ((c / n) | 0) - az);
  }
}
