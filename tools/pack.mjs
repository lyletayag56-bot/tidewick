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
  indices(I, nv) { return nv < 65536 ? this.ints(I, 1, 16) : (() => { const lo = [], hi = []; for (const i of I) { lo.push(i & 0xffff); hi.push(i >> 16); } return { lo: this.ints(lo, 1, 16), hi: this.ints(hi, 1, 8), n: I.length }; })(); }
  finish(manifest) {
    const j = Buffer.from(JSON.stringify(manifest)); const head = Buffer.alloc(4); head.writeUInt32LE(j.length);
    return zlib.gzipSync(Buffer.concat([head, j, ...this.chunks]), { level: 9 });
  }
}
export function packModel(pk, m) {
  const nv = m.P.length / 4, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { const v = m.P[i * 4 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const c = lo.map((v, k) => (v + hi[k]) / 2), s = Math.max(...lo.map((v, k) => (hi[k] - v) / 2)) || 1;
  const P = new Int32Array(nv * 4), N = new Int32Array(nv * 4), C = new Int32Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) P[i * 4 + k] = Math.round((m.P[i * 4 + k] - c[k]) / s * 32767);
    P[i * 4 + 3] = Math.round((m.P[i * 4 + 3] || 0) * 32767);
    for (let k = 0; k < 4; k++) { N[i * 4 + k] = Math.round(m.N[i * 4 + k] * 127); C[i * 4 + k] = Math.round(Math.min(1, Math.max(0, m.C[i * 4 + k])) * 255); }
  }
  const r = (v) => +v.toFixed(4);
  return { name: m.name, nv, c: c.map(r), s: +s.toFixed(5), bb: [...lo.map(r), ...hi.map(r)], bones: (m.bones || []).map((b) => [b.name, b.parent, ...b.pos.map(r)]), pts: m.pts || {},
    P: pk.ints(P, 4, 16), N: pk.ints(N, 4, 8), C: pk.ints(C, 4, 8), B: pk.ints(m.B, 4, 8), E: m.E ? pk.ints(m.E, 4, 8) : null, sz: m.size, I: pk.indices(m.I, nv), L: m.L && m.L.length ? pk.indices(m.L, nv) : null, x: m.x };
}
