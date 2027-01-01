// Reads the packed asset blob written by tools/pack.mjs.
export async function inflate(b64) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const ds = new DecompressionStream('gzip');
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer());
}
export class Reader {
  constructor(u8) { const dv = new DataView(u8.buffer, u8.byteOffset); const n = dv.getUint32(0, true); this.man = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n))); this.d = u8.subarray(4 + n); }
  ints(e, Out) {
    const { o, n: N, c, b } = e, n = N / c, out = new Out(N), d = this.d; let w = o;
    for (let k = 0; k < c; k++) {
      let prev = 0;
      if (b === 16) { for (let i = 0; i < n; i++) { const z = d[w + i] | d[w + n + i] << 8; prev = (prev + ((z >>> 1) ^ -(z & 1))) & 0xffff; out[i * c + k] = prev; } w += n * 2; }
      else { for (let i = 0; i < n; i++) { const z = d[w + i]; prev = (prev + ((z >>> 1) ^ -(z & 1))) & 0xff; out[i * c + k] = prev; } w += n; }
    }
    return out;
  }
  indices(e) { if (!e) return null; if (e.lo) { const lo = this.ints(e.lo, Uint16Array), hi = this.ints(e.hi, Uint8Array), r = new Uint32Array(lo.length); for (let i = 0; i < r.length; i++) r[i] = lo[i] | hi[i] << 16; return r; } return this.ints(e, Uint16Array); }
  model(m) {
    return { name: m.name, nv: m.nv, c: m.c, s: m.s, bb: m.bb, x: m.x, pts: m.pts, bones: m.bones.map((b) => ({ name: b[0], parent: b[1], pos: [b[2], b[3], b[4]] })),
      P: this.ints(m.P, Int16Array), N: this.ints(m.N, Int8Array), C: this.ints(m.C, Uint8Array), B: this.ints(m.B, Uint8Array), E: m.E ? this.ints(m.E, Uint8Array) : null, sz: m.sz || 1, I: this.indices(m.I), L: this.indices(m.L) };
  }
}
