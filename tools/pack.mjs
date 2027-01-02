// Binary packing: quantise, delta-code per component, split into byte planes, gzip. See src/render/assets.js for the reader.
import zlib from 'node:zlib';
export class Packer {
  constructor() { this.chunks = []; this.off = 0; }
  _push(u8) { this.chunks.push(u8); const o = this.off; this.off += u8.length; return o; }
  // arr: integer array, comps per item, bits 8 or 16
  ints(arr, comps, bits) {
    const n = arr.length / comps, out = new Uint8Array(arr.length * bits / 8); let w = 0;
    for (let c = 0; c < comps; c++) {
      let prev = 0; const hi = bits === 16 ? w + n : 0;
      for (let i = 0; i < n; i++) {
        const v = Math.round(arr[i * comps + c]); let d = bits === 16 ? ((v - prev) << 16) >> 16 : ((v - prev) << 24) >> 24; prev = v;
        const z = ((d << 1) ^ (d >> 31)) & (bits === 16 ? 0xffff : 0xff);
        if (bits === 16) { out[w + i] = z & 255; out[hi + i] = z >> 8; } else out[w + i] = z;
      }
      w += bits === 16 ? n * 2 : n;
    }
    return { o: this._push(out), n: arr.length, c: comps, b: bits };
  }
  // Triangles. Most share an edge with one of the last fifteen and bring in the next new vertex, so one byte tells it all:
  // high half = which edge (15: none, and a second byte follows), low half = 0 the next new vertex, 1 to 14 one seen lately, 15 spelled out in the second stream.
  tris(I) {
    const E = new Int32Array(32), V = new Int32Array(16).fill(-1), code = [], ex = []; let eh = 0, vh = 0, next = 0, last = 0; E.fill(-1);
    const edge = (a, b) => { E[eh * 2] = a; E[eh * 2 + 1] = b; eh = eh + 1 & 15; }, seen = (v) => { V[vh] = v; vh = vh + 1 & 15; };
    const vert = (v) => { if (v === next) { next++; seen(v); last = v; return 0; } for (let k = 1; k < 15; k++) if (V[vh - k & 15] === v) return k; const d = v - last; let u = (d << 1 ^ d >> 31) >>> 0; last = v; while (u > 127) { ex.push(u & 127 | 128); u >>>= 7; } ex.push(u); seen(v); return 15; };
    for (let t = 0; t < I.length; t += 3) {
      let a = I[t], b = I[t + 1], c = I[t + 2], hit = 15; for (let r = 0; r < 3 && hit === 15; r++) { for (let k = 0; k < 15; k++) { const q = eh - 1 - k & 15; if (E[q * 2] === a && E[q * 2 + 1] === b) { hit = k; break; } } if (hit === 15) [a, b, c] = [b, c, a]; }
      if (hit < 15) code.push(hit << 4 | vert(c)); else { const x = vert(a), y = vert(b), z = vert(c); code.push(240 | x, y << 4 | z); edge(b, a); } edge(c, b); edge(a, c);
    }
    return { n: I.length, o: this._push(Uint8Array.from(code)), m: code.length, x: this._push(Uint8Array.from(ex)), y: ex.length };
  }
  finish(manifest) {
    const j = Buffer.from(JSON.stringify(manifest)); const head = Buffer.alloc(4); head.writeUInt32LE(j.length);
    return zlib.gzipSync(Buffer.concat([head, j, ...this.chunks]), { level: 9 });
  }
}
// Figures and props keep positions to one part in 4096 of their size, normals folded onto a square, colours to 7 bits and shade to 6:
// nothing anyone can see, and a third off the download. `fine` keeps everything (the ground, which feet must meet exactly).
export function packModel(pk, m, fine = false) {
  const nv = m.P.length / 4, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], top = fine ? 65534 : 4095;
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { const v = m.P[i * 4 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const c = lo.map((v, k) => (v + hi[k]) / 2), s = Math.max(...lo.map((v, k) => (hi[k] - v) / 2)) || 1;
  // vertices in the order the triangles first use them; any left over go last
  const at = new Int32Array(nv).fill(-1), from = []; for (const i of m.I) if (at[i] < 0) at[i] = from.push(i) - 1; for (let i = 0; i < nv; i++) if (at[i] < 0) at[i] = from.push(i) - 1;
  const P = new Int32Array(nv * 3), W = new Int32Array(nv), N = new Int32Array(nv * 2), G = new Int32Array(nv), C = new Int32Array(nv * 4), B = new Int32Array(nv * 4), E = m.E ? new Int32Array(nv * 4) : null, D = m.D ? new Int32Array(nv) : null, cl = (v) => Math.min(1, Math.max(0, v));
  from.forEach((j, i) => {
    for (let k = 0; k < 3; k++) P[i * 3 + k] = Math.round(((m.P[j * 4 + k] - c[k]) / s * 0.5 + 0.5) * top); W[i] = Math.round((m.P[j * 4 + 3] || 0) * 32767); G[i] = Math.round(m.N[j * 4 + 3] * 127);
    const n = oct(m.N[j * 4], m.N[j * 4 + 1], m.N[j * 4 + 2]); N[i * 2] = n[0]; N[i * 2 + 1] = n[1];
    for (let k = 0; k < 4; k++) { C[i * 4 + k] = Math.round(cl(m.C[j * 4 + k]) * (fine ? 255 : k < 3 ? 127 : 63)); B[i * 4 + k] = m.B[j * 4 + k]; if (E) E[i * 4 + k] = m.E[j * 4 + k]; } if (D) D[i] = m.D[j];
  });
  const r = (v) => +v.toFixed(4), idx = (I) => I && I.length ? pk.tris(Array.from(I, (i) => at[i])) : null;
  return { name: m.name, nv, c: c.map(r), s: +s.toFixed(5), bb: [...lo.map(r), ...hi.map(r)], bones: (m.bones || []).map((b) => [b.name, b.parent, ...b.pos.map(r)]), pts: m.pts || {}, ...(fine ? { f: 1 } : {}),
    P: pk.ints(P, 3, 16), W: W.some((v) => v) ? pk.ints(W, 1, 16) : undefined, N: pk.ints(N, 2, 8), G: G.some((v) => v) ? pk.ints(G, 1, 8) : undefined, C: pk.ints(C, 4, 8), B: pk.ints(B, 4, 8), E: E ? pk.ints(E, 4, 8) : null, ...(D && m.dye ? { D: pk.ints(D, 1, 8), dye: m.dye } : {}), sz: m.size, I: idx(m.I), L: idx(m.L), x: m.x };
}
// a direction folded onto a square, one byte a side
const oct = (x, y, z) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / l, b = y / l; if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a >= 0 ? 1 : -1), (1 - Math.abs(a)) * (b >= 0 ? 1 : -1)]; return [Math.round((a * 0.5 + 0.5) * 255), Math.round((b * 0.5 + 0.5) * 255)]; };
